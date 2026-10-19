import type { Landmark5 } from './yunet.js';

// Guided-pose enrolment (W2): lurus, then slightly left, then slightly
// right. The direction comes from the 5 YuNet landmarks: where the nose
// sits across the eye span. Facing the camera the nose sits midway; a head
// turned to its own left pushes the nose toward the left eye (image right),
// and vice versa. The ±0.10 band is deliberately loose: glad eyes and
// cheap cameras move landmarks around, and a wrong verdict only costs one
// retake while a wrong pass costs the whole enrolment.

export type ArahPose = 'lurus' | 'kiri' | 'kanan';

const BATAS_KANAN = 0.4;
const BATAS_KIRI = 0.6;

/** Pure pose read from one face's landmarks (image coordinates). */
export function arahWajah(l: Landmark5): ArahPose {
  const kananX = l[0];
  const kiriX = l[2];
  const hidungX = l[4];
  const bentang = kiriX - kananX;
  if (!(bentang > 0)) return 'lurus';
  const t = (hidungX - kananX) / bentang;
  if (t < BATAS_KANAN) return 'kanan';
  if (t > BATAS_KIRI) return 'kiri';
  return 'lurus';
}
