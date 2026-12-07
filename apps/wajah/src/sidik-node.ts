import { resolve } from 'node:path';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import {
  FACE_MODEL,
  SFACE_SIZE,
  YUNET_INPUT,
  decodeJpeg,
  sidikDariPiksel,
  type HasilSidik,
  type PelariSesi,
} from '@laksamana/wajah';
import { GalatFoto } from './kesalahan.js';

// onnxruntime-node adaptor for the shared pipeline (640px, YuNet 320,
// exactly one face, align 112, AuraFace, L2). Sessions are created once
// per process (or per worker thread) with a single intra-op thread.

export const BERKAS_YUNET = 'face_detection_yunet_2026may.onnx';
export const BERKAS_PENGENAL = 'auraface_v1_glintr100.onnx';

export interface SesiNode {
  pelari: PelariSesi;
  modelId: string;
}

export async function muatSesi(modelDir: string, thread = 1): Promise<SesiNode> {
  const yunet = await InferenceSession.create(resolve(modelDir, BERKAS_YUNET), {
    intraOpNumThreads: thread,
  });
  const pengenal = await InferenceSession.create(resolve(modelDir, BERKAS_PENGENAL), {
    intraOpNumThreads: thread,
  });
  const pelari: PelariSesi = {
    yunet: async (bgrNchw) => {
      const inY = yunet.inputNames[0];
      if (!inY) throw new Error('Input YuNet tidak dikenal.');
      const keluar = await yunet.run({ [inY]: new Tensor('float32', bgrNchw, [1, 3, YUNET_INPUT, YUNET_INPUT]) });
      const nama = [...yunet.outputNames];
      const nilai: Float32Array[] = [];
      const dims: number[][] = [];
      for (const n of nama) {
        const t = keluar[n];
        if (!t) throw new Error(`Output ${n} hilang.`);
        nilai.push(Float32Array.from(t.data as Float32Array));
        dims.push([...(t.dims as number[])]);
      }
      return { nama, nilai, dims };
    },
    kenali: async (rgbNchw) => {
      const inS = pengenal.inputNames[0];
      const outS = pengenal.outputNames[0];
      if (!inS || !outS) throw new Error('Output pengenal wajah tidak dikenal.');
      const keluar = await pengenal.run({ [inS]: new Tensor('float32', rgbNchw, [1, 3, SFACE_SIZE, SFACE_SIZE]) });
      const t = keluar[outS];
      if (!t) throw new Error('Output pengenal wajah hilang.');
      return Array.from(t.data as Float32Array);
    },
  };
  return { pelari, modelId: FACE_MODEL };
}

/** Decode one JPEG (base64) and run the shared single-shot pipeline. */
export async function sidikJpeg(base64: string, sesi: SesiNode): Promise<HasilSidik> {
  let piksel;
  try {
    piksel = decodeJpeg(base64);
  } catch (e) {
    const pesan = e instanceof Error ? e.message : '';
    if (pesan.includes('maxResolutionInMP')) {
      throw new GalatFoto('terlalu_besar', 'Foto terlalu besar. Maksimal 16 megapiksel.');
    }
    throw new GalatFoto('foto_tidak_valid', 'Foto tidak bisa dibaca. Ambil ulang dengan kamera.');
  }
  return sidikDariPiksel(piksel, sesi.pelari);
}

/** Single-process runner (tests, small deploys): sessions once, then direct. */
export function buatSidikNode(modelDir: string): Promise<(jpeg: Buffer) => Promise<HasilSidik>> {
  return muatSesi(modelDir).then((sesi) => (jpeg: Buffer) => sidikJpeg(jpeg.toString('base64'), sesi));
}
