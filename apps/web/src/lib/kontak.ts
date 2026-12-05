// Contact links for a phone number as stored in HRIS (usually 08…, sometimes
// +62… or 62…). Returns null when there are not enough digits to dial.

function digit(hp: string): string {
  return hp.replace(/\D/g, '');
}

/** International digits for wa.me: 0812… and 62812… both become 62812…. */
export function nomorInternasional(hp: string): string | null {
  const d = digit(hp);
  if (d.length < 8) return null;
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return `62${d.slice(1)}`;
  return d;
}

export function tautanTelepon(hp: string): string | null {
  const n = nomorInternasional(hp);
  return n ? `tel:+${n}` : null;
}

export function tautanWhatsApp(hp: string): string | null {
  const n = nomorInternasional(hp);
  return n ? `https://wa.me/${n}` : null;
}
