import { createHmac, timingSafeEqual } from 'node:crypto';

// Signed proof (S3): buktiWajah = base64url(payload JSON) + "." +
// base64url(HMAC-SHA256(secret, payload JSON bytes)). The API verifies the
// signature over the raw payload bytes and reads the descriptor from the
// payload, never from the client's plain field.

export interface PayloadBukti {
  v: 1;
  kid: string;
  model: string;
  descriptor: number[];
  fotoSha256: string;
  /** Unix seconds. */
  iat: number;
}

export class GalatBukti extends Error {
  constructor(pesan = 'Bukti wajah tidak valid.') {
    super(pesan);
    this.name = 'GalatBukti';
  }
}

// Float formatting must match the shared test vector byte-for-byte: whole
// floats keep one decimal ("0.0", like Python json.dumps), real integers
// (v, iat) stay bare. Integers inside the descriptor are still floats, so
// format them with ".0".
function formatDesimal(x: number): string {
  if (!Number.isFinite(x)) throw new GalatBukti('Descriptor mengandung nilai tak hingga.');
  return Number.isInteger(x) ? `${x}.0` : String(x);
}

/** Canonical payload JSON: no spaces, exact key order v,kid,model,descriptor,fotoSha256,iat. */
export function serialPayload(p: PayloadBukti): string {
  if (p.v !== 1) throw new GalatBukti('Versi bukti tidak dikenal.');
  const des = p.descriptor.map(formatDesimal).join(',');
  return (
    `{"v":1,"kid":${JSON.stringify(p.kid)},"model":${JSON.stringify(p.model)},` +
    `"descriptor":[${des}],"fotoSha256":${JSON.stringify(p.fotoSha256)},"iat":${p.iat}}`
  );
}

function b64u(data: string | Buffer): string {
  return typeof data === 'string' ? Buffer.from(data, 'utf8').toString('base64url') : data.toString('base64url');
}

/** Sign a payload into a buktiWajah token. */
export function tandaTangani(payload: PayloadBukti, secret: string): string {
  const json = serialPayload(payload);
  const sig = createHmac('sha256', secret).update(json, 'utf8').digest('base64url');
  return `${b64u(json)}.${sig}`;
}

export interface OpsiVerifikasi {
  sekarangDetik: number;
  /** Max token age in seconds (S4: 120). */
  umurMaks?: number;
  /** Future tolerance in seconds (S4: 30). */
  toleransiMundur?: number;
}

/**
 * Verify a token against the secret: shape, signature (constant-time),
 * and age. Returns the payload. Throws GalatBukti on anything wrong.
 */
export function verifikasiBukti(token: string, secret: string, opsi: OpsiVerifikasi): PayloadBukti {
  const umurMaks = opsi.umurMaks ?? 120;
  const toleransi = opsi.toleransiMundur ?? 30;
  const titik = token.indexOf('.');
  if (titik < 1 || titik === token.length - 1 || token.indexOf('.', titik + 1) >= 0) {
    throw new GalatBukti('Format bukti tidak dikenal.');
  }
  let badan: Buffer;
  try {
    badan = Buffer.from(token.slice(0, titik), 'base64url');
  } catch {
    throw new GalatBukti('Bukti tidak bisa dibaca.');
  }
  const diharap = createHmac('sha256', secret).update(badan).digest();
  let diterima: Buffer;
  try {
    diterima = Buffer.from(token.slice(titik + 1), 'base64url');
  } catch {
    throw new GalatBukti('Tanda tangan tidak bisa dibaca.');
  }
  if (diterima.length !== diharap.length || !timingSafeEqual(diterima, diharap)) {
    throw new GalatBukti('Tanda tangan tidak cocok.');
  }
  let payload: PayloadBukti;
  try {
    payload = JSON.parse(badan.toString('utf8')) as PayloadBukti;
  } catch {
    throw new GalatBukti('Isi bukti tidak bisa dibaca.');
  }
  if (payload.v !== 1 || typeof payload.kid !== 'string' || typeof payload.model !== 'string') {
    throw new GalatBukti('Isi bukti tidak lengkap.');
  }
  const umur = opsi.sekarangDetik - payload.iat;
  if (!Number.isFinite(umur) || umur > umurMaks || umur < -toleransi) {
    throw new GalatBukti('Bukti sudah kedaluwarsa.');
  }
  return payload;
}
