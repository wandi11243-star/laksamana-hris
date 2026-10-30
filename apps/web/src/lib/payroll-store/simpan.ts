// Local payroll store: sync localStorage access behind KUNCI_PAYROLL, ready
// for useQueryAman (callers wrap these sync getters in a resolved promise).
// No network here; payroll-api.ts owns the transport switch. Dummy salaries
// only (POKOK_DUMMY) — never persist a real figure in tests or previews.

import {
  KUNCI_PAYROLL,
  POKOK_DUMMY,
  type AntreanItem,
  type BungkusPayroll,
  type JejakAuditPayroll,
  type PayrollRun,
  type Rapel,
  type SlipHitung,
  type SnapshotTerkunci,
  type StrukturGaji,
} from './tipe';

const VERSI = 1;
const KUNCI_NAMA = 'hris_nama';

/** Batas riwayat audit: hanya 100 entri terakhir yang disimpan. */
export const BATAS_AUDIT = 100;

/** Pesan quota ramah-UI: setiap tulis() localStorage melempar ini. */
export const PESAN_QUOTA = 'Penyimpanan lokal penuh — perubahan tidak tersimpan. Hapus data lama atau pakai peramban lain lalu coba lagi.';

const BULAN_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// ULID (Crockford base32, time-ordered): no dependency, good enough for a
// local store where ids only need uniqueness + rough ordering.
const ULID_ABJAD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function ulidBaru(): string {
  let waktu = Date.now();
  let acak = '';
  const kripto =
    typeof crypto !== 'undefined' && 'getRandomValues' in crypto ? crypto.getRandomValues(new Uint8Array(16)) : null;
  if (waktu <= 0) waktu = 1;
  let sisa = waktu;
  let prefix = '';
  for (let i = 0; i < 10; i++) {
    prefix = ULID_ABJAD[sisa % 32] + prefix;
    sisa = Math.floor(sisa / 32);
  }
  if (kripto) {
    for (const b of kripto) acak += ULID_ABJAD[b % 32];
  } else {
    for (let i = 0; i < 16; i++) acak += ULID_ABJAD[Math.floor(Math.random() * 32)];
  }
  // Fixed 10 time + 16 random chars = 26: time-ordering stays in the prefix,
  // padStart is only a safety net that never fires on either path.
  return (prefix + acak).padStart(26, '0');
}

// Per-submit idempotency key (approval-form pattern): generated fresh for
// every submit, retried submits reuse it so the ledger dedupes them.
export function kunciIdempotenBaru(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `idem-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function salin<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function bungkusKosong(): BungkusPayroll {
  return { versi: VERSI, struktur: {}, runs: {}, antrean: [], rapel: [], audit: [], kunci: {} };
}

function baca(): BungkusPayroll {
  try {
    const mentah = localStorage.getItem(KUNCI_PAYROLL);
    if (!mentah) return bungkusKosong();
    const o = JSON.parse(mentah) as Partial<BungkusPayroll>;
    if (o.versi !== VERSI) return bungkusKosong();
    const b = bungkusKosong();
    return {
      ...b,
      struktur: typeof o.struktur === 'object' && o.struktur !== null ? (o.struktur as BungkusPayroll['struktur']) : {},
      runs: typeof o.runs === 'object' && o.runs !== null ? (o.runs as BungkusPayroll['runs']) : {},
      antrean: Array.isArray(o.antrean) ? o.antrean : [],
      rapel: Array.isArray(o.rapel) ? o.rapel : [],
      audit: Array.isArray(o.audit) ? o.audit : [],
      kunci: typeof o.kunci === 'object' && o.kunci !== null ? (o.kunci as BungkusPayroll['kunci']) : {},
    };
  } catch {
    return bungkusKosong();
  }
}

function tulis(b: BungkusPayroll): void {
  try {
    localStorage.setItem(KUNCI_PAYROLL, JSON.stringify(b));
  } catch {
    throw new Error(PESAN_QUOTA);
  }
}

function namaPenyimpan(): string {
  try {
    return localStorage.getItem(KUNCI_NAMA) || 'HR';
  } catch {
    return 'HR';
  }
}

function catat(b: BungkusPayroll, aksi: string, ubah: string[]): void {
  const jejak: JejakAuditPayroll = { oleh: namaPenyimpan(), kapan: new Date().toISOString(), aksi, ubah };
  // Audit tanpa nominal gaji (hanya aksi + diff struktur non-gaji) dan
  // dibatasi 100 entri terakhir agar localStorage tidak membengkak.
  b.audit = [...b.audit, jejak].slice(-BATAS_AUDIT);
}

function nilaiTampil(v: unknown): string {
  return typeof v === 'string' ? (v === '' ? '∅' : v) : JSON.stringify(v);
}

function wajibBulan(bulan: string): void {
  if (!BULAN_RE.test(bulan)) throw new Error(`Bulan "${bulan}" tidak valid. Gunakan format YYYY-MM.`);
}

// Dummy-only structure (Rp 3.000.000 basic pay, zero allowances): the shape
// real input takes, without any real figure.
export function strukturDummy(): StrukturGaji {
  const nol = { nilai: 0, kenaPajak: true, kenaBpjs: true };
  return {
    pokok: POKOK_DUMMY,
    tunjanganJabatan: { ...nol },
    tunjanganTransport: { ...nol },
    tunjanganMakan: { ...nol },
    tunjanganKehadiran: { ...nol },
    kategoriTer: 'A',
  };
}

function bedaStruktur(lama: StrukturGaji, baru: StrukturGaji): string[] {
  const ubah: string[] = [];
  const banding = (nama: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) ubah.push(`${nama}: ${nilaiTampil(a)} → ${nilaiTampil(b)}`);
  };
  banding('pokok', lama.pokok, baru.pokok);
  banding('tunjanganJabatan', lama.tunjanganJabatan, baru.tunjanganJabatan);
  banding('tunjanganTransport', lama.tunjanganTransport, baru.tunjanganTransport);
  banding('tunjanganMakan', lama.tunjanganMakan, baru.tunjanganMakan);
  banding('tunjanganKehadiran', lama.tunjanganKehadiran, baru.tunjanganKehadiran);
  banding('kategoriTer', lama.kategoriTer, baru.kategoriTer);
  return ubah.slice(0, 20);
}

function sanitasiStruktur(s: StrukturGaji): StrukturGaji {
  const komponen = (k: unknown, d: { nilai: number; kenaPajak: boolean; kenaBpjs: boolean }) => {
    if (typeof k !== 'object' || k === null) return { ...d };
    const r = k as Partial<{ nilai: number; kenaPajak: boolean; kenaBpjs: boolean }>;
    return {
      nilai: typeof r.nilai === 'number' && Number.isFinite(r.nilai) ? Math.max(0, Math.round(r.nilai)) : d.nilai,
      kenaPajak: typeof r.kenaPajak === 'boolean' ? r.kenaPajak : d.kenaPajak,
      kenaBpjs: typeof r.kenaBpjs === 'boolean' ? r.kenaBpjs : d.kenaBpjs,
    };
  };
  const d = strukturDummy();
  const m = (typeof s === 'object' && s !== null ? s : {}) as Partial<StrukturGaji>;
  return {
    pokok: typeof m.pokok === 'number' && Number.isFinite(m.pokok) ? Math.max(0, Math.round(m.pokok)) : d.pokok,
    tunjanganJabatan: komponen(m.tunjanganJabatan, d.tunjanganJabatan),
    tunjanganTransport: komponen(m.tunjanganTransport, d.tunjanganTransport),
    tunjanganMakan: komponen(m.tunjanganMakan, d.tunjanganMakan),
    tunjanganKehadiran: komponen(m.tunjanganKehadiran, d.tunjanganKehadiran),
    kategoriTer: m.kategoriTer === 'B' || m.kategoriTer === 'C' ? m.kategoriTer : 'A',
  };
}

// Itemized base salary (A1 shape from the engine). Sanitized on the way in;
// every change is recorded in the audit trail with a field diff.
export function simpanStruktur(userId: string, s: StrukturGaji, opsi?: { idempotencyKey?: string }): void {
  if (userId.trim() === '') throw new Error('userId tidak boleh kosong.');
  const kunci = opsi?.idempotencyKey;
  const b = baca();
  if (kunci && kunci in b.kunci) return;
  const baru = sanitasiStruktur(s);
  const lama = b.struktur[userId] ?? strukturDummy();
  b.struktur[userId] = baru;
  catat(b, `simpan struktur ${userId}`, bedaStruktur(lama, baru));
  if (kunci) b.kunci[kunci] = { simpan: userId };
  tulis(b);
}

export function ambilStruktur(userId: string): StrukturGaji {
  const b = baca();
  return salin(b.struktur[userId] ?? strukturDummy());
}

export function ambilRun(bulan: string): PayrollRun | null {
  wajibBulan(bulan);
  const run = baca().runs[bulan];
  return run ? salin(run) : null;
}

export function daftarRun(): PayrollRun[] {
  return salin(Object.values(baca().runs).sort((a, b) => (a.bulan < b.bulan ? -1 : 1)));
}

// Draft run for a month; creating twice returns the same draft (idempotent).
export function buatRun(bulan: string, opsi?: { idempotencyKey?: string }): PayrollRun {
  wajibBulan(bulan);
  const kunci = opsi?.idempotencyKey;
  const b = baca();
  if (kunci && kunci in b.kunci) {
    const tersimpan = b.kunci[kunci] as { run?: string };
    const run = tersimpan.run ? b.runs[tersimpan.run] : undefined;
    if (run) return salin(run);
  }
  const ada = b.runs[bulan];
  if (ada) return salin(ada);
  const run: PayrollRun = {
    id: ulidBaru(),
    bulan,
    status: 'draft',
    terkunci: false,
    dibuat: new Date().toISOString(),
    idempotencyKey: kunci ?? kunciIdempotenBaru(),
    slips: [],
  };
  b.runs[bulan] = run;
  catat(b, `buat run ${bulan}`, []);
  if (kunci) b.kunci[kunci] = { run: bulan };
  tulis(b);
  return salin(run);
}

// Crew ids with a saved salary structure: the draft crew list for a run.
export function daftarStrukturId(): string[] {
  return salin(Object.keys(baca().struktur).sort());
}

// Replace a draft run's slips with freshly computed preview numbers.
// Refused once locked, so the kunciRun snapshot stays the single source
// of truth afterwards. Get-or-create: a missing month becomes a draft
// inline instead of routing through buatRun (no duplicate run, no
// audit spam on every preview save).
export function simpanSlip(bulan: string, slips: SlipHitung[]): void {
  wajibBulan(bulan);
  const b = baca();
  let target = b.runs[bulan];
  if (!target) {
    target = {
      id: ulidBaru(),
      bulan,
      status: 'draft',
      terkunci: false,
      dibuat: new Date().toISOString(),
      idempotencyKey: kunciIdempotenBaru(),
      slips: [],
    };
    b.runs[bulan] = target;
    catat(b, `buat run ${bulan}`, []);
  }
  if (target.terkunci || target.status === 'terkunci') {
    throw new Error(`Run ${bulan} sudah terkunci dan tidak bisa diubah.`);
  }
  target.slips = salin(slips);
  tulis(b);
}

// Append a UI-level audit entry (Finance approval, auto-invalidation) so
// maker-checker steps show in the trail without touching any run.
export function tambahAuditPayroll(aksi: string, ubah: string[] = []): void {
  const b = baca();
  catat(b, aksi, ubah.slice(0, 20));
  tulis(b);
}

// Lock a run: snapshot the slips, record the audit, freeze the month.
// Refused while the month still has a pending approval item (queue
// non-empty), and refused twice — a locked run can never change.
export function kunciRun(bulan: string, disetujuiOleh: string, opsi?: { idempotencyKey?: string }): SnapshotTerkunci {
  wajibBulan(bulan);
  if (disetujuiOleh.trim() === '') throw new Error('Pengesah tidak boleh kosong.');
  const kunci = opsi?.idempotencyKey;
  const b = baca();
  if (kunci && kunci in b.kunci) {
    const tersimpan = b.kunci[kunci] as { snapshot?: SnapshotTerkunci };
    if (tersimpan.snapshot) return salin(tersimpan.snapshot);
  }
  const run = b.runs[bulan];
  if (!run) throw new Error(`Run ${bulan} belum dibuat.`);
  if (run.terkunci || run.status === 'terkunci') throw new Error(`Run ${bulan} sudah terkunci dan tidak bisa diubah.`);
  const antre = b.antrean.filter((a) => a.bulan === bulan);
  if (antre.length > 0) {
    throw new Error(`Run ${bulan} tidak bisa dikunci: antrean masih ada ${antre.length} item.`);
  }
  run.status = 'terkunci';
  run.terkunci = true;
  run.dikunciOleh = disetujuiOleh;
  run.dikunciPada = new Date().toISOString();
  run.snapshot = salin(run.slips);
  catat(b, `kunci run ${bulan} oleh ${disetujuiOleh}`, [
    `status: draft → terkunci`,
    `slips: ${run.snapshot.length} baris disnapshot`,
  ]);
  const hasil: SnapshotTerkunci = {
    runId: run.id,
    bulan,
    terkunci: true,
    slips: salin(run.snapshot),
    dikunciOleh: disetujuiOleh,
    dikunciPada: run.dikunciPada,
  };
  if (kunci) b.kunci[kunci] = { snapshot: hasil };
  tulis(b);
  return hasil;
}

// Queue a pending approval item for a month (blocks kunciRun until cleared).
export function tambahAntrean(bulan: string, jenis: string, opsi?: { idempotencyKey?: string }): AntreanItem {
  wajibBulan(bulan);
  if (jenis.trim() === '') throw new Error('Jenis antrean tidak boleh kosong.');
  const kunci = opsi?.idempotencyKey ?? kunciIdempotenBaru();
  const b = baca();
  if (kunci in b.kunci) {
    const tersimpan = b.kunci[kunci] as { antrean?: string };
    const item = tersimpan.antrean ? b.antrean.find((a) => a.id === tersimpan.antrean) : undefined;
    if (item) return salin(item);
  }
  const item: AntreanItem = { id: ulidBaru(), bulan, jenis, dibuat: new Date().toISOString(), idempotencyKey: kunci };
  b.antrean = [...b.antrean, item];
  catat(b, `tambah antrean ${bulan} (${jenis})`, []);
  b.kunci[kunci] = { antrean: item.id };
  tulis(b);
  return salin(item);
}

export function hapusAntrean(id: string): void {
  const b = baca();
  const item = b.antrean.find((a) => a.id === id);
  if (!item) throw new Error('Item antrean tidak ditemukan.');
  b.antrean = b.antrean.filter((a) => a.id !== id);
  catat(b, `selesai antrean ${item.bulan} (${item.jenis})`, []);
  tulis(b);
}

export function daftarAntrean(bulan?: string): AntreanItem[] {
  const semua = baca().antrean;
  return salin(bulan ? semua.filter((a) => a.bulan === bulan) : semua);
}

// Correction from a locked prior run, carried into the next month's draft.
// The locked month is never edited; the difference lands on bulanBerikut.
// Refused when the target month is already locked.
export function tambahRapel(bulanBerikut: string, selisih: number, opsi?: { idempotencyKey?: string }): Rapel {
  wajibBulan(bulanBerikut);
  if (typeof selisih !== 'number' || !Number.isFinite(selisih)) {
    throw new Error('Selisih rapel harus angka.');
  }
  const kunci = opsi?.idempotencyKey ?? kunciIdempotenBaru();
  const b = baca();
  if (kunci in b.kunci) {
    const tersimpan = b.kunci[kunci] as { rapel?: string };
    const item = tersimpan.rapel ? b.rapel.find((r) => r.id === tersimpan.rapel) : undefined;
    if (item) return salin(item);
  }
  const target = b.runs[bulanBerikut];
  if (target?.terkunci) throw new Error(`Run ${bulanBerikut} sudah terkunci: rapel tidak bisa ditambahkan.`);
  const item: Rapel = {
    id: ulidBaru(),
    bulanBerikut,
    selisih: Math.round(selisih),
    dibuat: new Date().toISOString(),
    idempotencyKey: kunci,
  };
  b.rapel = [...b.rapel, item];
  catat(b, `tambah rapel ${bulanBerikut}`, [`selisih: ${item.selisih}`]);
  b.kunci[kunci] = { rapel: item.id };
  tulis(b);
  return salin(item);
}

export function totalRapel(bulan: string): number {
  wajibBulan(bulan);
  return baca().rapel.filter((r) => r.bulanBerikut === bulan).reduce((a, r) => a + r.selisih, 0);
}

export function daftarRapel(bulan?: string): Rapel[] {
  const semua = baca().rapel;
  return salin(bulan ? semua.filter((r) => r.bulanBerikut === bulan) : semua);
}

export function ambilAuditPayroll(): JejakAuditPayroll[] {
  return salin(baca().audit);
}
