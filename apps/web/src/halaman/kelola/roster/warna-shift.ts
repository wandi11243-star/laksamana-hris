export interface TintShift {
  latar: string;
  teks: string;
}

const TINT: Record<string, TintShift> = {
  pagi: { latar: 'bg-coral-light', teks: 'text-ink' },
  siang: { latar: 'bg-teal-light', teks: 'text-ink' },
  malam: { latar: 'bg-lilac-light', teks: 'text-ink' },
  split: { latar: 'bg-rose-light', teks: 'text-ink' },
  libur: { latar: 'bg-surface', teks: 'text-steel' },
};

const CADANGAN = [
  { latar: 'bg-brand-orange-light', teks: 'text-ink' },
  { latar: 'bg-sky-light', teks: 'text-ink' },
  { latar: 'bg-mint-light', teks: 'text-ink' },
  { latar: 'bg-sand-light', teks: 'text-ink' },
];

export function warnaShift(kode: string, libur = false): TintShift {
  if (libur || /^(off|libur)$/i.test(kode)) return TINT.libur!;
  const k = kode.toLowerCase();
  if (/pagi|^p(?:\d|$)/.test(k)) return TINT.pagi!;
  if (/siang|^s(?:\d|$)/.test(k)) return TINT.siang!;
  if (/malam|^m(?:\d|$)/.test(k)) return TINT.malam!;
  if (/split|^sp/.test(k)) return TINT.split!;
  let hash = 0;
  for (const char of k) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return CADANGAN[hash % CADANGAN.length]!;
}
