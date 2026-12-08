import { arahWajah, type ArahPose } from './arah.js';
import { DESCRIPTOR_DIM, assertDescriptor } from './matematika.js';
import { resizeBilinear, toArcfaceNchw, toBgrNchw, type RgbImage } from './piksel.js';
import { YUNET_INPUT, decodeAll, type YunetFace, type YunetOutputs } from './yunet.js';
import { estimateSimilarity, l2Normalize, warpCrop } from './sface.js';
import { LIVENESS_SKALA, masukanLiveness } from './liveness.js';

// Shared face pipeline (web + face service run the same code): YuNet
// detection + 5 landmarks (MIT) + AuraFace v1 (ResNet100 ArcFace,
// Apache-2.0), cosine metric, model id `auraface-v1`. No liveness (A4).
// Single-shot per capture: photo -> 640px -> YuNet on 320x320 ->
// exactly one face -> align 112x112 -> AuraFace 512-dim, L2.
//
// The only runtime-specific part is the session runner, injected by the
// caller: the web passes an onnxruntime-web adaptor, the service an
// onnxruntime-node one. Everything below is runtime-agnostic.

// Detection photo width (aspect kept). YuNet sees faces 10..300px at 320,
// so 640px keeps small faces detectable while staying memory-safe.
export const DETEKSI_LEBAR = 640;

/** Raw YuNet outputs for one run, grouped per stride level. */
export interface KeluaranYunet {
  nama: string[];
  nilai: Float32Array[];
  dims: number[][];
}

/**
 * Session runner injected by the runtime. Each call packs one NCHW float
 * buffer and returns the raw model outputs; decoding stays shared here.
 */
export interface PelariSesi {
  yunet(bgrNchw: Float32Array): Promise<KeluaranYunet>;
  /** Recognizer on one aligned 112x112 crop, RGB NCHW scaled to -1..1. */
  kenali(rgbNchw: Float32Array): Promise<ArrayLike<number>>;
  /**
   * Optional liveness model for one crop scale (2.7 or 4.0), BGR NCHW
   * 80x80, 0..255; returns softmax [fake, real, fake]. Absent = not checked.
   */
  liveness?(skala: number, bgrNchw: Float32Array): Promise<ArrayLike<number>>;
}

/** Group YuNet outputs by stride: names cls/obj/bbox/kps *_8|16|32, else positional. */
export function kelompokYunet(names: readonly string[], values: Float32Array[], _dims: number[][]): YunetOutputs {
  const strides = [8, 16, 32];
  const ambil = (prefix: string): Float32Array[] | null => {
    const rows = strides.map((s) => {
      const i = names.findIndex((n) => n.startsWith(prefix) && (n.endsWith(`_${s}`) || n.includes(`_${s}_`) || n === `${prefix}_${s}`));
      return i;
    });
    if (rows.some((i) => i < 0)) return null;
    const out: Float32Array[] = [];
    for (const i of rows) {
      const v = values[i];
      if (!v) return null;
      out.push(v);
    }
    return out;
  };
  const cls = ambil('cls');
  const obj = ambil('obj');
  const bbox = ambil('bbox');
  const kps = ambil('kps');
  if (cls && obj && bbox && kps) {
    // Grid side from the cell count (the 2026may model reports 3D
    // [1,cells,1] dims, so rows/cols come from sqrt(cells): 40/20/10).
    const sisi = (v: Float32Array): number => Math.round(Math.sqrt(v.length));
    return {
      cls,
      obj,
      bbox,
      kps,
      cols: cls.map(sisi),
      rows: cls.map(sisi),
    };
  }
  // Positional fallback: [cls8,cls16,cls32,obj8,...,bbox8,...,kps8,...].
  if (values.length < 12) throw new Error('Output YuNet tidak dikenal.');
  const at = (k: number): Float32Array[] => {
    const a = values[k];
    const b = values[k + 1];
    const c = values[k + 2];
    if (!a || !b || !c) throw new Error('Output YuNet tidak dikenal.');
    return [a, b, c];
  };
  const kelompok = at(0);
  const sisi = (v: Float32Array): number => Math.round(Math.sqrt(v.length));
  return {
    cls: at(0),
    obj: at(3),
    bbox: at(6),
    kps: at(9),
    cols: kelompok.map(sisi),
    rows: kelompok.map(sisi),
  };
}

/** Run YuNet on a 320x320 RGB image; coordinates come back in 320-space. */
export async function deteksiWajah(foto320: RgbImage, pelari: PelariSesi): Promise<YunetFace[]> {
  const { nama, nilai, dims } = await pelari.yunet(toBgrNchw(foto320));
  return decodeAll(kelompokYunet(nama, nilai, dims));
}

/** Align one face (320-space landmarks) from the detection photo to 112x112. */
export function selaraskan(foto: RgbImage, wajah: YunetFace): RgbImage {
  const sx = foto.width / YUNET_INPUT;
  const sy = foto.height / YUNET_INPUT;
  const l = wajah.landmarks;
  const src: [number, number][] = [
    [l[0] * sx, l[1] * sy],
    [l[2] * sx, l[3] * sy],
    [l[4] * sx, l[5] * sy],
    [l[6] * sx, l[7] * sy],
    [l[8] * sx, l[9] * sy],
  ];
  return warpCrop(foto, estimateSimilarity(src));
}

/** Run the recognizer on an aligned 112x112 RGB crop. */
export async function vektorWajah(crop112: RgbImage, pelari: PelariSesi): Promise<number[]> {
  const data = await pelari.kenali(toArcfaceNchw(crop112));
  return l2Normalize(Array.from(data));
}

interface KecilDanWajah {
  kecil: RgbImage;
  wajah: YunetFace;
}

/** Downscale to 640px wide, detect, and gate on exactly one face. */
async function kecilDanSatuWajah(foto: RgbImage, pelari: PelariSesi): Promise<KecilDanWajah> {
  const lebar = Math.min(DETEKSI_LEBAR, foto.width);
  const tinggi = Math.max(1, Math.round((foto.height * lebar) / foto.width));
  const kecil = resizeBilinear(foto, lebar, tinggi);
  const kecil320 = resizeBilinear(kecil, YUNET_INPUT, YUNET_INPUT);
  const daftar = await deteksiWajah(kecil320, pelari);
  if (daftar.length === 0) throw new Error('Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.');
  if (daftar.length > 1) throw new Error('Pastikan hanya satu wajah terlihat.');
  const top = [...daftar].sort((a, b) => b.score - a.score)[0];
  if (!top) throw new Error('Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.');
  return { kecil, wajah: top };
}

/**
 * Full single-shot pipeline from decoded RGB pixels: downscale to 640px
 * wide, YuNet detect, exactly-one-face gate, align, embed.
 */
export async function embedDariPiksel(foto: RgbImage, pelari: PelariSesi): Promise<number[]> {
  const { kecil, wajah } = await kecilDanSatuWajah(foto, pelari);
  // Landmarks come back in stretched 320-space; scale each axis back onto
  // the aspect-kept detection photo before aligning.
  const l = wajah.landmarks;
  const src: [number, number][] = [
    [(l[0] * kecil.width) / YUNET_INPUT, (l[1] * kecil.height) / YUNET_INPUT],
    [(l[2] * kecil.width) / YUNET_INPUT, (l[3] * kecil.height) / YUNET_INPUT],
    [(l[4] * kecil.width) / YUNET_INPUT, (l[5] * kecil.height) / YUNET_INPUT],
    [(l[6] * kecil.width) / YUNET_INPUT, (l[7] * kecil.height) / YUNET_INPUT],
    [(l[8] * kecil.width) / YUNET_INPUT, (l[9] * kecil.height) / YUNET_INPUT],
  ];
  const crop = warpCrop(kecil, estimateSimilarity(src));
  const descriptor = await vektorWajah(crop, pelari);
  assertDescriptor(descriptor);
  if (descriptor.length !== DESCRIPTOR_DIM) {
    throw new Error(`Model mengeluarkan ${descriptor.length} dimensi, harus ${DESCRIPTOR_DIM}.`);
  }
  return descriptor;
}

export interface HasilSidik {
  descriptor: number[];
  arah: ArahPose;
  /** Mean real-face probability 0..1; null when the runner has no liveness. */
  asli: number | null;
}

/** Mean real probability over the liveness scales, on the detection photo. */
export async function skorAsli(kecil: RgbImage, wajah: YunetFace, pelari: PelariSesi): Promise<number | null> {
  if (!pelari.liveness) return null;
  const sx = kecil.width / YUNET_INPUT;
  const sy = kecil.height / YUNET_INPUT;
  const kotak = { x: wajah.x * sx, y: wajah.y * sy, w: wajah.w * sx, h: wajah.h * sy };
  let jumlah = 0;
  for (const skala of LIVENESS_SKALA) {
    const p = await pelari.liveness(skala, masukanLiveness(kecil, kotak, skala));
    jumlah += p[1] ?? 0;
  }
  return jumlah / LIVENESS_SKALA.length;
}

/**
 * One detection pass returning both the embedding and the pose, so the
 * face service answers descriptor + arah from a single YuNet run.
 */
export async function sidikDariPiksel(foto: RgbImage, pelari: PelariSesi): Promise<HasilSidik> {
  const { kecil, wajah } = await kecilDanSatuWajah(foto, pelari);
  const arah = arahWajah(wajah.landmarks);
  const l = wajah.landmarks;
  const src: [number, number][] = [
    [(l[0] * kecil.width) / YUNET_INPUT, (l[1] * kecil.height) / YUNET_INPUT],
    [(l[2] * kecil.width) / YUNET_INPUT, (l[3] * kecil.height) / YUNET_INPUT],
    [(l[4] * kecil.width) / YUNET_INPUT, (l[5] * kecil.height) / YUNET_INPUT],
    [(l[6] * kecil.width) / YUNET_INPUT, (l[7] * kecil.height) / YUNET_INPUT],
    [(l[8] * kecil.width) / YUNET_INPUT, (l[9] * kecil.height) / YUNET_INPUT],
  ];
  const crop = warpCrop(kecil, estimateSimilarity(src));
  const descriptor = await vektorWajah(crop, pelari);
  assertDescriptor(descriptor);
  if (descriptor.length !== DESCRIPTOR_DIM) {
    throw new Error(`Model mengeluarkan ${descriptor.length} dimensi, harus ${DESCRIPTOR_DIM}.`);
  }
  return { descriptor, arah, asli: await skorAsli(kecil, wajah, pelari) };
}

/** Detect exactly one face in the pixels and read its pose. */
export async function arahDariPiksel(foto: RgbImage, pelari: PelariSesi): Promise<ArahPose> {
  const kecil = resizeBilinear(foto, YUNET_INPUT, YUNET_INPUT);
  const daftar = await deteksiWajah(kecil, pelari);
  if (daftar.length === 0) throw new Error('Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.');
  if (daftar.length > 1) throw new Error('Pastikan hanya satu wajah terlihat.');
  const satu = daftar[0];
  if (!satu) throw new Error('Tidak ada wajah terdeteksi. Hadap kamera di tempat terang.');
  return arahWajah(satu.landmarks);
}
