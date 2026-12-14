import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { BookOpenText, CaretRight, ClipboardText, PencilSimple, SignOut } from '@phosphor-icons/react';
import {
  pesanError,
  type BedaanProfil,
  type FieldProfil,
  type KontakProfil,
  type PengajuanProfil,
  type PengajuanProfilBody,
  type ProfilResponse,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../lib/api';
import { useAuth } from '../lib/auth';
import { queryClient } from '../lib/query';
import { useQueryAman } from '../lib/query-aman';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { LembarBawah } from '../komponen/LembarBawah';
import { StatusAsync } from '../komponen/StatusAsync';
import { KontrakSaya } from './KontrakSaya';

// Profil kru: nilai berlaku dari API, kelompok kontak dengan alur
// Ubah -> Periksa perubahan -> Kirim ke HR, plus kartu pengajuan aktif
// dan riwayat milik sendiri. Submit tidak mengubah data resmi: semua
// berlaku setelah persetujuan HR.

type FieldMeta = { label: string; hint: string; tipe?: 'email' | 'tel'; baris?: boolean };

const META: Record<FieldProfil, FieldMeta> = {
  email: { label: 'Email', hint: 'Untuk kabar HR dan pemulihan akun.', tipe: 'email' },
  no_hp: { label: 'No. HP', hint: 'Diawali + atau 0, contoh +62812XXXXXXX.', tipe: 'tel' },
  alamat: { label: 'Alamat tinggal', hint: 'Jalan, nomor rumah, dan patokan.', baris: true },
  kontak_darurat_nama: { label: 'Nama kontak darurat', hint: 'Keluarga terdekat yang bisa dihubungi.' },
  kontak_darurat_hp: { label: 'No. HP kontak darurat', hint: 'Diawali + atau 0.', tipe: 'tel' },
};

const KELOMPOK: { id: string; judul: string; field: FieldProfil[] }[] = [
  { id: 'kontak', judul: 'Kontak pribadi', field: ['email', 'no_hp'] },
  { id: 'alamat', judul: 'Alamat', field: ['alamat'] },
  { id: 'darurat', judul: 'Kontak darurat', field: ['kontak_darurat_nama', 'kontak_darurat_hp'] },
];

const BATAS: Record<FieldProfil, number> = {
  email: 190,
  no_hp: 32,
  alamat: 500,
  kontak_darurat_nama: 120,
  kontak_darurat_hp: 32,
};

function nilaiTampil(v: string | null): string {
  return (v ?? '').trim() === '' ? 'Belum diisi' : String(v);
}

function kosong(v: string | null | undefined): boolean {
  return (v ?? '').trim() === '';
}

function normalisasiDraft(f: FieldProfil, v: string): string | null {
  const t = v.trim();
  if (f === 'email') return t.toLowerCase();
  if (f === 'alamat' || f === 'kontak_darurat_nama' || f === 'kontak_darurat_hp') return t === '' ? null : t;
  return t;
}

function validasi(f: FieldProfil, v: string): string {
  const t = v.trim();
  if (t.length > BATAS[f]) return `Maksimal ${BATAS[f]} karakter.`;
  if (f === 'email' && t !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return 'Format email tidak valid.';
  return '';
}

function tanggal(ms: number | null): string {
  if (ms == null || ms <= 0) return '';
  return new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function kunciBaru(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function segarkanProfil() {
  void queryClient.invalidateQueries({ queryKey: ['profil'] });
  void queryClient.invalidateQueries({ queryKey: ['profil-riwayat'] });
}

export function Profil() {
  const { keluar } = useAuth();
  const profil = useQueryAman(['profil'], () => klien.get<ProfilResponse>('/hris/me/profile'));
  const riwayat = useQueryAman(['profil-riwayat'], () =>
    klien.get<PengajuanProfil[]>('/hris/me/profile-change-requests?per_page=20'),
  );
  const [kelompok, setKelompok] = useState<(typeof KELOMPOK)[number] | null>(null);
  const [detail, setDetail] = useState<PengajuanProfil | null>(null);
  const [terkirim, setTerkirim] = useState(false);
  const data = profil.data;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="judul-halaman text-ink">Profil</h1>

      <StatusAsync
        status={profil.isPending ? 'memuat' : profil.isError ? 'gagal' : 'siap'}
        kosong={false}
        salah={profil.error ? pesanError((profil.error as { code?: string }).code ?? '', 'Gagal memuat profil.') : ''}
        cobaLagi={() => void profil.refetch()}
        offline={!navigator.onLine}
      >
        {() => {
          if (!data) return null;
          const aktif = data.pengajuan_aktif;
          return (
            <>
              {terkirim && (
                <Card role="status" variant="kuning">
                  <p className="font-medium text-ink">Pengajuan terkirim. Data profilmu belum berubah.</p>
                  <p className="mt-1 text-sm text-steel">Perubahan akan berlaku setelah disetujui HR.</p>
                  <Button variant="outline" size="sm" onClick={() => setTerkirim(false)} className="mt-2">
                    Tutup
                  </Button>
                </Card>
              )}

              <Card>
                <p className="font-semibold text-ink">{data.nama}</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex gap-2">
                    <dt className="w-28 shrink-0 text-steel">Tim</dt>
                    <dd className="text-ink">{data.tim || 'Belum diisi'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-28 shrink-0 text-steel">Divisi</dt>
                    <dd className="text-ink">{data.divisi?.nama ?? 'Belum diisi'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-28 shrink-0 text-steel">Jabatan</dt>
                    <dd className="text-ink">{data.jabatan?.nama ?? 'Belum diisi'}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-28 shrink-0 text-steel">Status kerja</dt>
                    <dd className="text-ink">{data.status_kerja ?? 'Belum diisi'}</dd>
                  </div>
                </dl>
              </Card>

              <KontrakSaya />

              {aktif && <KartuAktif ringkas={aktif} buka={() => void bukaDetail(aktif.id)} />}

              {KELOMPOK.map((k) => (
                <section key={k.id} aria-label={k.judul} className={cardVariants()}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-ink text-lg font-bold lg:text-xl">{k.judul}</h2>
                    <Button variant="outline" size="sm" onClick={() => setKelompok(k)} disabled={profil.isPending}>
                      <PencilSimple size={18} aria-hidden />
                      Ajukan perubahan
                    </Button>
                  </div>
                  <dl className="mt-2 divide-y divide-hairline-soft">
                    {k.field.map((f) => (
                      <div key={f} className="flex gap-2 py-2 text-sm">
                        <dt className="w-32 shrink-0 text-steel">{META[f].label}</dt>
                        <dd className={kosong(data.kontak[f]) ? 'text-steel' : 'text-ink'}>{nilaiTampil(data.kontak[f])}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}

              <Riwayat daftar={riwayat} buka={(p) => void bukaDetail(p.id)} />

              <Link
                to="/panduan"
                className={`${cardVariants()} baris-tekan flex items-center justify-between gap-3 text-ink no-underline hover:border-gold`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-yellow-light text-ink">
                    <BookOpenText size={20} weight="duotone" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">Panduan penggunaan HRIS</span>
                    <span className="block text-xs text-steel">Tutorial lengkap fitur, alur, &amp; FAQ</span>
                  </span>
                </span>
                <CaretRight size={18} className="shrink-0 text-steel" aria-hidden />
              </Link>

              <p className="text-sm text-steel">Sesi tersimpan di perangkat ini. Jangan bagikan PIN ke siapa pun.</p>
              <Button asChild variant="outline">
                <Link to="/ganti-pin">Ganti PIN</Link>
              </Button>
              <Button variant="bahaya" onClick={() => void keluar()}>
                <SignOut size={18} aria-hidden />
                Keluar
              </Button>
            </>
          );
        }}
      </StatusAsync>

      <LembarUbah
        kelompok={kelompok}
        kontak={data?.kontak ?? null}
        revisi={data?.revisi_profil ?? ''}
        tutup={() => setKelompok(null)}
        terkirim={() => {
          setKelompok(null);
          setTerkirim(true);
          segarkanProfil();
        }}
      />
      <LembarDetail item={detail} tutup={() => setDetail(null)} ajukanUlang={(p) => { setDetail(null); salinKeDraf(p); }} />
    </div>
  );

  async function bukaDetail(id: string) {
    try {
      const p = await klien.get<PengajuanProfil>(`/hris/me/profile-change-requests/${id}`);
      setDetail(p);
    } catch {
      setDetail(null);
      void riwayat.refetch();
    }
  }

  function salinKeDraf(p: PengajuanProfil) {
    const isi: Partial<Record<FieldProfil, string>> = {};
    for (const b of p.beda) isi[b.field as FieldProfil] = b.baru ?? '';
    const k = KELOMPOK.find((g) => g.field.some((f) => f in isi)) ?? KELOMPOK[0]!;
    setDrafAwal({ kelompok: k, isi });
    setKelompok(k);
  }
}

// Prefill for "rejected -> file again": the edit sheet reads and clears it.
let drafAwal: { kelompok: (typeof KELOMPOK)[number]; isi: Partial<Record<FieldProfil, string>> } | null = null;
function setDrafAwal(v: typeof drafAwal) {
  drafAwal = v;
}

function KartuAktif({ ringkas, buka }: { ringkas: NonNullable<ProfilResponse['pengajuan_aktif']>; buka: () => void }) {
  return (
    <Card variant="kuning" role="status">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-ink">Pengajuan menunggu persetujuan HR</p>
        <LencanaStatus status={ringkas.status} />
      </div>
      <p className="mt-1 text-sm text-steel">
        Diajukan {tanggal(ringkas.diajukan_at)} · {ringkas.field.map((f) => META[f as FieldProfil]?.label ?? f).join(', ')}
      </p>
      <p className="mt-1 text-sm text-steel">Untuk perubahan baru, batalkan pengajuan ini dulu lalu ajukan ulang.</p>
      <Button variant="outline" size="sm" onClick={buka} className="mt-2">
        <ClipboardText size={18} aria-hidden />
        Lihat pengajuan
      </Button>
    </Card>
  );
}

function Riwayat({
  daftar,
  buka,
}: {
  daftar: {
    data: PengajuanProfil[] | undefined;
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => void;
  };
  buka: (p: PengajuanProfil) => void;
}) {
  const data = daftar.data ?? [];
  return (
    <section aria-label="Riwayat pengajuan" className="flex flex-col gap-2">
      <h2 className="text-ink text-lg font-bold lg:text-xl">Riwayat pengajuan</h2>
      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : ''}
          cobaLagi={() => void daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : data.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada pengajuan.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => buka(p)}
                className={`${cardVariants()} flex min-h-11 w-full items-center justify-between gap-2 text-left`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink">
                    {p.field.map((f) => META[f as FieldProfil]?.label ?? f).join(', ')}
                  </span>
                  <span className="block text-xs text-steel">{tanggal(p.diajukan_at)}</span>
                </span>
                <LencanaStatus status={p.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LembarUbah({
  kelompok,
  kontak,
  revisi,
  tutup,
  terkirim,
}: {
  kelompok: (typeof KELOMPOK)[number] | null;
  kontak: KontakProfil | null;
  revisi: string;
  tutup: () => void;
  terkirim: () => void;
}) {
  const kunci = useRef(kunciBaru());
  const [nilai, setNilai] = useState<Partial<Record<FieldProfil, string>>>({});
  const [tahap, setTahap] = useState<'ubah' | 'periksa'>('ubah');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [mintaTutup, setMintaTutup] = useState(false);
  const galatRef = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});

  const field = kelompok?.field ?? [];
  const awal = useMemo(() => {
    const o: Partial<Record<FieldProfil, string>> = {};
    if (kelompok && kontak) for (const f of kelompok.field) o[f] = kontak[f] ?? '';
    if (drafAwal && kelompok && drafAwal.kelompok.id === kelompok.id) Object.assign(o, drafAwal.isi);
    return o;
  }, [kelompok, kontak]);

  const isi = { ...awal, ...nilai };
  const salah = useMemo(() => {
    const o: Partial<Record<FieldProfil, string>> = {};
    for (const f of field) {
      const e = validasi(f, isi[f] ?? '');
      if (e !== '') o[f] = e;
    }
    return o;
  }, [field.join(','), JSON.stringify(isi)]);

  const beda = useMemo(
    () =>
      field
        .filter((f) => {
          const v = normalisasiDraft(f, isi[f] ?? '');
          const l = (kontak?.[f] ?? null) as string | null;
          return v !== l && !(v === null && l === null);
        })
        .map((f) => ({ field: f, lama: kontak?.[f] ?? null, baru: normalisasiDraft(f, isi[f] ?? '') })),
    [field.join(','), JSON.stringify(isi), kontak],
  );

  const kotor = beda.length > 0;
  const bolehPeriksa = kotor && Object.keys(salah).length === 0 && !sibuk;

  function lanjutPeriksa() {
    if (!bolehPeriksa) {
      const pertama = field.find((f) => salah[f]);
      if (pertama) galatRef.current[pertama]?.focus();
      return;
    }
    setTahap('periksa');
  }

  function bukaUlang() {
    kunci.current = kunciBaru();
    setNilai({});
    setTahap('ubah');
    setGalat('');
    setMintaTutup(false);
    drafAwal = null;
  }

  function mintaTutupLembar() {
    if (kotor && !sibuk) setMintaTutup(true);
    else {
      bukaUlang();
      tutup();
    }
  }

  async function kirim() {
    if (!kelompok || !bolehPeriksa || !navigator.onLine) return;
    setSibuk(true);
    setGalat('');
    try {
      const perubahan: PengajuanProfilBody['perubahan'] = {};
      for (const b of beda) (perubahan as Record<string, string | null>)[b.field] = b.baru;
      await klien.post('/hris/me/profile-change-requests', {
        perubahan,
        revisi_profil: revisi,
        idempotency_key: kunci.current,
      });
      bukaUlang();
      terkirim();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'profil_berubah' || e.code === 'tidak_ada_perubahan')) {
        segarkanProfil();
      }
      setGalat(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim pengajuan.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <>
      <LembarBawah
        terbuka={kelompok !== null}
        tutup={mintaTutupLembar}
        judul={kelompok ? `Ubah ${kelompok.judul.toLowerCase()}` : ''}
        tutupLuar={false}
      >
        {kelompok && kontak && tahap === 'ubah' && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              lanjutPeriksa();
            }}
          >
            {field.map((f) => {
              const meta = META[f];
              return (
                <Label key={f}>
                  {meta.label}
                  <span className="text-xs font-normal text-steel">{meta.hint}</span>
                  {meta.baris ? (
                    <Textarea
                      ref={(el) => { galatRef.current[f] = el; }}
                      value={isi[f] ?? ''}
                      onChange={(e) => setNilai((v) => ({ ...v, [f]: e.target.value }))}
                      rows={3}
                      aria-invalid={salah[f] ? true : undefined}
                    />
                  ) : (
                    <Input
                      ref={(el) => { galatRef.current[f] = el; }}
                      type={meta.tipe ?? 'text'}
                      value={isi[f] ?? ''}
                      onChange={(e) => setNilai((v) => ({ ...v, [f]: e.target.value }))}
                      maxLength={BATAS[f] + 8}
                      autoComplete={f === 'email' ? 'email' : f.includes('hp') ? 'tel' : undefined}
                      aria-invalid={salah[f] ? true : undefined}
                    />
                  )}
                  {salah[f] && (
                    <span role="alert" className="text-sm font-medium text-coral-dark">{salah[f]}</span>
                  )}
                </Label>
              );
            })}
            <p className="text-sm text-steel">Perubahan akan berlaku setelah disetujui HR.</p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={mintaTutupLembar} className="flex-1" disabled={sibuk}>
                Batal
              </Button>
              <Button onClick={lanjutPeriksa} disabled={!bolehPeriksa} className="flex-1">
                Periksa perubahan
              </Button>
            </div>
          </form>
        )}
        {kelompok && kontak && tahap === 'periksa' && (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-steel">Hanya field yang berubah yang dikirim ke HR.</p>
            <dl className="divide-y divide-hairline-soft rounded-lg border border-hairline-soft">
              {beda.map((b) => (
                <div key={b.field} className="px-3 py-2 text-sm">
                  <dt className="font-medium text-ink">{META[b.field as FieldProfil].label}</dt>
                  <dd className="mt-0.5 text-steel">Saat ini: {nilaiTampil(b.lama)}</dd>
                  <dd className="text-ink">Usulan: {b.baru == null || b.baru === '' ? 'Dikosongkan' : String(b.baru)}</dd>
                </div>
              ))}
            </dl>
            {galat !== '' && (
              <p role="alert" className="text-sm font-medium text-coral-dark">{galat}</p>
            )}
            {!navigator.onLine && (
              <p role="status" className="text-sm font-medium text-steel">Tidak ada koneksi internet. Pengajuan memerlukan koneksi.</p>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setTahap('ubah')} disabled={sibuk} className="flex-1">
                Kembali ubah
              </Button>
              <Button onClick={() => void kirim()} disabled={!bolehPeriksa || !navigator.onLine} className="flex-1">
                {sibuk ? 'Mengirim…' : 'Kirim ke HR'}
              </Button>
            </div>
          </div>
        )}
      </LembarBawah>

      <LembarBawah terbuka={mintaTutup} tutup={() => setMintaTutup(false)} judul="Buang draf?">
        <p className="text-sm text-steel">Draf yang belum dikirim akan hilang.</p>
        <div className="mt-3 flex gap-2">
          <Button variant="outline" onClick={() => setMintaTutup(false)} className="flex-1">
            Kembali mengedit
          </Button>
          <Button
            variant="bahaya"
            onClick={() => {
              bukaUlang();
              tutup();
            }}
            className="flex-1"
          >
            Buang draf
          </Button>
        </div>
      </LembarBawah>
    </>
  );
}

function LembarDetail({
  item,
  tutup,
  ajukanUlang,
}: {
  item: PengajuanProfil | null;
  tutup: () => void;
  ajukanUlang: (p: PengajuanProfil) => void;
}) {
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [konfirmasi, setKonfirmasi] = useState(false);

  async function batalkan() {
    if (!item || sibuk) return;
    setSibuk(true);
    setGalat('');
    try {
      await klien.post(`/hris/me/profile-change-requests/${item.id}/cancel`, { berubah: item.berubah });
      segarkanProfil();
      tutup();
    } catch (e) {
      setGalat(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <LembarBawah terbuka={item !== null} tutup={tutup} judul="Detail pengajuan">
      {item && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <LencanaStatus status={item.status} />
            <span className="text-xs text-steel">{tanggal(item.diajukan_at)}</span>
          </div>
          <dl className="divide-y divide-hairline-soft rounded-lg border border-hairline-soft">
            {item.beda.map((b: BedaanProfil) => (
              <div key={b.field} className="px-3 py-2 text-sm">
                <dt className="font-medium text-ink">{META[b.field as FieldProfil]?.label ?? b.field}</dt>
                <dd className="mt-0.5 text-steel">Saat diajukan: {nilaiTampil(b.lama)}</dd>
                <dd className="text-ink">Usulan: {nilaiTampil(b.baru)}</dd>
                {b.konflik && (
                  <dd className="font-medium text-coral-dark">Nilai terkini: {nilaiTampil(b.terkini)} (berubah)</dd>
                )}
              </div>
            ))}
          </dl>
          {item.diputus_oleh && (
            <p className="text-sm text-steel">
              Diputus {item.diputus_oleh} · {tanggal(item.diputus_at)}
              {item.catatan ? ` · “${item.catatan}”` : ''}
            </p>
          )}
          {galat !== '' && (
            <p role="alert" className="text-sm font-medium text-coral-dark">{galat}</p>
          )}
          {item.status === 'MENUNGGU' &&
            (konfirmasi ? (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setKonfirmasi(false)} disabled={sibuk} className="flex-1">
                  Kembali
                </Button>
                <Button variant="bahaya" onClick={() => void batalkan()} disabled={sibuk} className="flex-1">
                  {sibuk ? 'Membatalkan…' : 'Ya, batalkan'}
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setKonfirmasi(true)} className="w-full">
                Batalkan pengajuan
              </Button>
            ))}
          {item.status === 'DITOLAK' && (
            <Button onClick={() => ajukanUlang(item)} className="w-full">
              Salin ke draf baru
            </Button>
          )}
        </div>
      )}
    </LembarBawah>
  );
}
