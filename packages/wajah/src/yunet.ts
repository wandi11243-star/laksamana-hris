// YuNet face detection on ONNX Runtime (opencv_zoo, MIT).
//
// Faithful port of modules/objdetect/src/face_detect.cpp (OpenCV 4.x):
// strides [8, 16, 32] over the padded input, per-cell outputs
// cls/obj/bbox/kps, score = sqrt(clamp(cls) * clamp(obj)), box decode
// cx=(c+dx)*s / w=exp(dw)*s, landmarks (k+c)*s, greedy IoU NMS.
// Input: BGR float NCHW, 0..255, no mean (blobFromImage defaults);
// the photo is stretched to INPUT x INPUT first, exactly like
// FaceDetectorYN with a fixed input size.

export const YUNET_INPUT = 320;
export const YUNET_STRIDES = [8, 16, 32];
// Detection bar: 0.6 (YuNet samples default to 0.5-0.6). 0.9 made enrolment
// vs punch a lottery under slightly different light; the exactly-one-face
// gate plus the embedding match stay the real security.
export const YUNET_CONF_THRESHOLD = 0.6;
export const YUNET_NMS_THRESHOLD = 0.3;
export const YUNET_TOP_K = 5000;

export type Landmark5 = [number, number, number, number, number, number, number, number, number, number];

export interface YunetFace {
  x: number;
  y: number;
  w: number;
  h: number;
  landmarks: Landmark5;
  score: number;
}

export interface YunetOutputs {
  cls: Float32Array[];
  obj: Float32Array[];
  bbox: Float32Array[];
  kps: Float32Array[];
  cols: number[];
  rows: number[];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Decode one stride level. Arrays are channel-first: cls/obj [rows*cols], bbox [4*...], kps [10*...]. */
export function decodeLevel(
  cls: Float32Array,
  obj: Float32Array,
  bbox: Float32Array,
  kps: Float32Array,
  cols: number,
  rows: number,
  stride: number,
  confThreshold: number,
): YunetFace[] {
  const out: YunetFace[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const score = Math.sqrt(clamp01(cls[idx] ?? 0) * clamp01(obj[idx] ?? 0));
      if (score < confThreshold) continue;
      const cx = (c + (bbox[idx * 4] ?? 0)) * stride;
      const cy = (r + (bbox[idx * 4 + 1] ?? 0)) * stride;
      const w = Math.exp(bbox[idx * 4 + 2] ?? 0) * stride;
      const h = Math.exp(bbox[idx * 4 + 3] ?? 0) * stride;
      const k = (o: number): number => (kps[idx * 10 + o] ?? 0);
      const landmarks = [
        (k(0) + c) * stride,
        (k(1) + r) * stride,
        (k(2) + c) * stride,
        (k(3) + r) * stride,
        (k(4) + c) * stride,
        (k(5) + r) * stride,
        (k(6) + c) * stride,
        (k(7) + r) * stride,
        (k(8) + c) * stride,
        (k(9) + r) * stride,
      ] as Landmark5;
      out.push({ x: cx - w / 2, y: cy - h / 2, w, h, landmarks, score });
    }
  }
  return out;
}

function iou(a: YunetFace, b: YunetFace): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  return inter / (a.w * a.h + b.w * b.h - inter);
}

/** Greedy IoU NMS over score-descending boxes (dnn::NMSBoxes defaults). */
export function nms(faces: YunetFace[], nmsThreshold: number, topK: number): YunetFace[] {
  const sorted = [...faces].sort((a, b) => b.score - a.score);
  const keep: YunetFace[] = [];
  const suppressed = new Array<boolean>(sorted.length).fill(false);
  for (let i = 0; i < sorted.length && keep.length < topK; i++) {
    const cur = sorted[i];
    if (!cur || suppressed[i]) continue;
    keep.push(cur);
    for (let j = i + 1; j < sorted.length; j++) {
      const other = sorted[j];
      if (other && !suppressed[j] && iou(cur, other) > nmsThreshold) suppressed[j] = true;
    }
  }
  return keep;
}

/** Decode all three stride levels and run NMS. */
export function decodeAll(o: YunetOutputs, confThreshold = YUNET_CONF_THRESHOLD): YunetFace[] {
  const semua: YunetFace[] = [];
  for (let s = 0; s < 3; s++) {
    const cls = o.cls[s];
    const obj = o.obj[s];
    const bbox = o.bbox[s];
    const kps = o.kps[s];
    const cols = o.cols[s];
    const rows = o.rows[s];
    const stride = YUNET_STRIDES[s];
    if (!cls || !obj || !bbox || !kps || cols === undefined || rows === undefined || stride === undefined) {
      throw new Error('Output YuNet tidak lengkap.');
    }
    semua.push(...decodeLevel(cls, obj, bbox, kps, cols, rows, stride, confThreshold));
  }
  return nms(semua, YUNET_NMS_THRESHOLD, YUNET_TOP_K);
}
