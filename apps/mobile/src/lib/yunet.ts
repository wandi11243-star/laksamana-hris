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
export const YUNET_CONF_THRESHOLD = 0.9;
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
      const score = Math.sqrt(clamp01(cls[idx]) * clamp01(obj[idx]));
      if (score < confThreshold) continue;
      const cx = (c + bbox[idx * 4]) * stride;
      const cy = (r + bbox[idx * 4 + 1]) * stride;
      const w = Math.exp(bbox[idx * 4 + 2]) * stride;
      const h = Math.exp(bbox[idx * 4 + 3]) * stride;
      const landmarks = [
        (kps[idx * 10] + c) * stride,
        (kps[idx * 10 + 1] + r) * stride,
        (kps[idx * 10 + 2] + c) * stride,
        (kps[idx * 10 + 3] + r) * stride,
        (kps[idx * 10 + 4] + c) * stride,
        (kps[idx * 10 + 5] + r) * stride,
        (kps[idx * 10 + 6] + c) * stride,
        (kps[idx * 10 + 7] + r) * stride,
        (kps[idx * 10 + 8] + c) * stride,
        (kps[idx * 10 + 9] + r) * stride,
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
    if (suppressed[i]) continue;
    keep.push(sorted[i]);
    for (let j = i + 1; j < sorted.length; j++) {
      if (!suppressed[j] && iou(sorted[i], sorted[j]) > nmsThreshold) suppressed[j] = true;
    }
  }
  return keep;
}

/** Decode all three stride levels and run NMS. */
export function decodeAll(o: YunetOutputs, confThreshold = YUNET_CONF_THRESHOLD): YunetFace[] {
  const semua: YunetFace[] = [];
  for (let s = 0; s < 3; s++) {
    semua.push(...decodeLevel(o.cls[s], o.obj[s], o.bbox[s], o.kps[s], o.cols[s], o.rows[s], YUNET_STRIDES[s], confThreshold));
  }
  return nms(semua, YUNET_NMS_THRESHOLD, YUNET_TOP_K);
}
