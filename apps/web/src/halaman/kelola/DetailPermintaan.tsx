import { InputUang } from '@/komponen/ui/isian-uang';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  Buildings,
  Check,
} from '@phosphor-icons/react';
import type { LamaranBaris, LevelPermintaan, PermintaanTenaga, Lowongan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { Badge } from '@/komponen/ui/badge';
import { Checkbox } from '@/komponen/ui/checkbox';
import { NativeSelect } from '@/komponen/ui/native-select';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { labelStatusRekrutmen, TINT_STATUS_REKRUTMEN } from './rekrutmen-status';
import { StatusPengajuan } from './pengajuan';
import {
  labelLevel,
  LencanaMendesak,
  LEVEL_REKRUTMEN,
} from './level-rekrutmen';
import { RincianLama, ringkasLama } from './waktu-rekrutmen';
import { PosisiStruktur } from './PosisiStruktur';

function rupiah(nilai: number | null | undefined): string {
  return nilai == null
    ? 'Belum diisi'
    : new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(nilai);
}

function tanggalPanjang(ms: number | string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(
    new Date(typeof ms === 'string' ? `${ms.slice(0, 10)}T00:00:00+07:00` : ms),
  );
}

function butirTeks(teks?: string | null): string[] {
  return (teks ?? '').split(/\r?\n/).map((b) => b.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
}

function Kartu({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section aria-label={judul} className={`${cardVariants()} flex flex-col gap-2 p-4`}>
      <h3 className="text-base font-bold text-ink">{judul}</h3>
      {children}
    </section>
  );
}

function DaftarButir({ isi, kosong }: { isi: string[]; kosong: string }) {
  if (isi.length === 0) return <p className="text-sm text-steel">{kosong}</p>;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
      {isi.map((b, i) => (
        <li key={i}>{b}</li>
      ))}
    </ul>
  );
}

function keteranganLama(m: PermintaanTenaga): string {
  if (m.ditunda) return `Sedang ditunda: ${m.ditunda_alasan || 'tanpa alasan'}. Hari tunda tidak dihitung.`;
  if (m.status !== 'DISETUJUI' || !m.lama) return 'Hitungan proses HR dimulai setelah disetujui.';
  return `Proses HR: ${ringkasLama(m.lama).toLowerCase()}.`;
}

/** Read-only summary of a request: time spent, candidates, who asked, what for, and where it sits. */
function RingkasanPermintaan({ m, lowongan, biaya }: { m: PermintaanTenaga; lowongan?: Lowongan; biaya: string | null }) {
  const kandidat = useQueryAman(
    ['kelola-lamaran', lowongan?.id ?? '', '', '1'],
    () => klien.halaman<LamaranBaris[], { total: number }>(`/hris/lamaran?lowongan=${lowongan?.id}&halaman=1`),
    { enabled: Boolean(lowongan?.id) },
  );
  const orang = Array.isArray(kandidat.data?.data) ? kandidat.data.data : [];
  const total = kandidat.data?.meta?.total ?? orang.length;
  const disetujui = m.status === 'DISETUJUI' ? m.penyetuju_at || m.hr_at : 0;
  const butir: Array<[string, string]> = [
    ['Diajukan oleh', m.pemohon_nama || '–'],
    ['Tanggal pengajuan', m.dibuat ? tanggalPanjang(m.dibuat) : '–'],
    ['Disetujui', disetujui ? tanggalPanjang(disetujui) : '–'],
    ['Dibutuhkan mulai', m.dibutuhkan_tgl ? tanggalPanjang(m.dibutuhkan_tgl) : '–'],
    ['Alasan', m.alasan || (m.jenis === 'PENGGANTI' ? 'Pengganti' : 'Tambahan orang')],
    ['Status kerja', [m.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan', labelLevel(m.level)].filter(Boolean).join(' · ')],
    ['Diperiksa HR', m.hr_oleh || '–'],
    ...(biaya ? ([['Biaya per orang', biaya]] as Array<[string, string]>) : []),
  ];
  const keahlian = (lowongan?.kriteria ?? '').split(/[\n,;]+/).map((b) => b.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  return (
    <>
      {m.lama && (
        <Kartu judul={m.lama.selesai ? `Selesai dalam ${m.lama.total} hari` : `Sudah berjalan ${m.lama.total} hari`}>
          <p className={`-mt-1 text-sm ${m.lama.lewat && !m.lama.selesai && !m.ditunda ? 'font-medium text-coral-dark' : 'text-steel'}`}>
            {keteranganLama(m)}
          </p>
          <RincianLama lama={m.lama} />
        </Kartu>
      )}
      <Kartu judul={`Kandidat (${total})`}>
        {lowongan && kandidat.isPending ? (
          <p role="status" className="text-sm text-steel">Memuat kandidat…</p>
        ) : kandidat.isError ? (
          <p role="alert" className="text-sm text-coral-dark">Daftar kandidat belum bisa dimuat.</p>
        ) : orang.length === 0 ? (
          <p className="text-sm text-steel">
            {lowongan?.status === 'BUKA'
              ? 'Belum ada kandidat. Lamaran dari form akan masuk otomatis ke sini.'
              : 'Belum ada kandidat. Lamaran masuk ke sini setelah lowongannya diterbitkan.'}
          </p>
        ) : (
          <>
            <ul className="divide-y divide-hairline-soft">
              {orang.slice(0, 8).map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <Link className="font-semibold text-ink underline-offset-2 hover:underline" to={`/kelola/rekrutmen/lamaran?buka=${encodeURIComponent(k.id)}`}>
                    {k.nama}
                  </Link>
                  <Badge variant="netral" className={TINT_STATUS_REKRUTMEN[k.tahap]}>{labelStatusRekrutmen(k.tahap)}</Badge>
                </li>
              ))}
            </ul>
            {total > 8 && lowongan && (
              <Link className="text-sm font-semibold text-gold-deep hover:underline" to={`/kelola/rekrutmen/lamaran?lowongan=${encodeURIComponent(lowongan.id)}`}>
                Lihat semua di Pipeline
              </Link>
            )}
          </>
        )}
      </Kartu>
      <dl aria-label="Info pengajuan" className={`${cardVariants()} grid grid-cols-2 gap-x-3 gap-y-4 p-4 text-sm md:grid-cols-4`}>
        {butir.map(([label, nilai]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-steel">{label}</dt>
            <dd className="font-semibold break-words text-ink">{nilai}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        <Kartu judul="Job desc">
          <DaftarButir isi={butirTeks(lowongan?.tanggung_jawab || lowongan?.deskripsi)} kosong="Belum diisi. HR mengisinya di lowongan." />
        </Kartu>
        <Kartu judul="Kualifikasi">
          <DaftarButir isi={butirTeks(m.kualifikasi)} kosong="Belum diisi pemohon." />
          {keahlian.length > 0 && (
            <ul aria-label="Kriteria" className="flex flex-wrap gap-1.5">
              {keahlian.map((k) => (
                <li key={k}><Badge variant="netral" className="whitespace-normal">{k}</Badge></li>
              ))}
            </ul>
          )}
        </Kartu>
      </div>
      <PosisiStruktur
        divisi={m.divisi_nama ?? m.divisi}
        posisi={m.posisi}
        jumlah={m.jumlah_final ?? m.jumlah}
        terisi={m.pemenuhan?.label === 'TERPENUHI' || m.status === 'DITOLAK' || m.status === 'DIBATALKAN'}
      />
    </>
  );
}

/** One request in full: the decision first, then its progress, its text and the HR settings. */
export function DetailPermintaan({ awal, lowongan, tutup, kabari, lengkapi, ubah }: {
  awal: PermintaanTenaga;
  lowongan?: Lowongan;
  tutup: () => void;
  /** Something was saved: the page reloads its list and shows the message. */
  kabari: (pesan: string) => void;
  lengkapi: (l: Lowongan) => void;
  ubah: (l: Lowongan) => void;
}) {
  const settings = useQueryAman(['hris-settings'], () =>
    klien.get<Record<string, unknown>>('/hris/settings'),
  );
  const today = useToday();
  const [fokus, setFokus] = useState(awal);
  const [jumlahFinal, setJumlahFinal] = useState(String(awal.jumlah_final ?? awal.jumlah));
  const [biaya, setBiaya] = useState(awal.biaya_per_orang == null ? '' : String(awal.biaya_per_orang));
  const [alasanUbah, setAlasanUbah] = useState(awal.alasan_ubah ?? '');
  const [nota, setNota] = useState('');
  const [langkah, setLangkah] = useState<'' | 'DISETUJUI' | 'DIKEMBALIKAN' | 'DITOLAK'>('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [alasanTunda, setAlasanTunda] = useState('');
  const [levelIsi, setLevelIsi] = useState<LevelPermintaan | ''>(awal.level ?? '');
  const [mendesakIsi, setMendesakIsi] = useState(awal.mendesak ?? false);
  const penyetuju = Array.isArray(settings.data?.rekrutmenPenyetuju)
    ? (settings.data.rekrutmenPenyetuju as string[])
    : [];

  const kirimUlang = async () => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/permintaan/${fokus.id}/kirim-ulang`, {
        berubah: fokus.berubah,
      });
      kabari('Permintaan dikirim ulang untuk diperiksa.');
      tutup();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Permintaan belum bisa dikirim ulang.',
      );
    } finally {
      setSibuk(false);
    }
  };

  // Pause or resume the HR clock. The sheet shows the server's row, never a guess.
  const ubahTunda = async (aksi: 'tunda' | 'lanjut') => {
    if (aksi === 'tunda' && alasanTunda.trim() === '') {
      setSalah('Tulis alasan menunda agar tercatat.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const baru = await klien.post<PermintaanTenaga>(
        `/hris/permintaan/${fokus.id}/${aksi}`,
        {
          berubah: fokus.berubah,
          ...(aksi === 'tunda' ? { alasan: alasanTunda.trim() } : {}),
        },
      );
      setFokus(baru);
      setAlasanTunda('');
      kabari(
        aksi === 'tunda'
          ? 'Permintaan ditunda. Jam proses HR berhenti.'
          : 'Permintaan dilanjutkan. Jam proses HR berjalan lagi.',
      );
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Permintaan belum bisa diubah. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  // Level and the urgent flag can change until the request is closed, even after approval.
  const simpanLevel = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const baru = await klien.patch<PermintaanTenaga>(
        `/hris/permintaan/${fokus.id}`,
        { level: levelIsi || null, mendesak: mendesakIsi, berubah: fokus.berubah },
      );
      setFokus(baru);
      kabari('Level dan penanda mendesak tersimpan.');
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Level belum tersimpan. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const putuskan = async (status: 'DISETUJUI' | 'DIKEMBALIKAN' | 'DITOLAK') => {
    if (status !== 'DISETUJUI' && nota.trim() === '') {
      setSalah('Tulis catatan agar pemohon tahu tindak lanjutnya.');
      return;
    }
    const final = Number(jumlahFinal);
    if (
      status === 'DISETUJUI' &&
      (!Number.isInteger(final) || final < 1 || final > 100)
    ) {
      setSalah('Jumlah akhir harus antara 1 dan 100 orang.');
      return;
    }
    if (
      status === 'DISETUJUI' &&
      final !== fokus.jumlah &&
      alasanUbah.trim() === ''
    ) {
      setSalah('Jelaskan alasan perubahan jumlah.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/permintaan/${fokus.id}/decision`, {
        status,
        nota: nota.trim(),
        berubah: fokus.berubah,
        ...(status === 'DISETUJUI' && fokus.status === 'MENUNGGU_HR'
          ? {
              jumlah_final: final,
              alasan_ubah: alasanUbah.trim(),
              biaya_per_orang: biaya === '' ? null : Number(biaya),
            }
          : {}),
      });
      kabari(
        status === 'DISETUJUI'
          ? penyetuju.length
            ? 'Permintaan diteruskan ke penyetuju.'
            : 'Draf lowongan dibuat. Lengkapi lalu terbitkan saat siap.'
          : status === 'DIKEMBALIKAN'
            ? 'Permintaan dikembalikan ke pemohon.'
            : 'Permintaan ditolak.',
      );
      tutup();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Keputusan belum tersimpan. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  const bisaPutus =
    fokus.status === 'MENUNGGU_HR' ||
    (fokus.status === 'MENUNGGU_SETUJU' && Boolean(today.data?.bolehSetujuRekrutmen));

  return (
      <LembarBawah
        pusat
        ukuran="detail"
        terbuka
        tutup={tutup}
        tutupLuar
        judul={`${fokus.posisi}${(fokus.jumlah_final ?? fokus.jumlah) > 1 ? ` × ${fokus.jumlah_final ?? fokus.jumlah}` : ''}`}
        subjudul={
          <>
              <StatusPengajuan p={{ id: fokus.id, m: fokus, l: lowongan }} />
              {fokus.ditunda && <Badge variant="tunggu">Ditunda</Badge>}
              <Badge variant="netral" className="bg-canvas">
                <Buildings aria-hidden size={14} />
                {fokus.divisi_nama ?? fokus.divisi}
              </Badge>
              <Badge variant="netral" className="bg-canvas">
                {fokus.jenis_kerja === 'PEKERJA_HARIAN' ? 'Pekerja Harian' : 'Karyawan'}
              </Badge>
              <LencanaMendesak mendesak={fokus.mendesak} />
          </>
        }
        sibuk={sibuk}
      >
          <div className="flex flex-col gap-4">
            <section aria-label="Keputusan" className="flex flex-col gap-3 rounded-panel bg-gold-soft p-4 empty:hidden">
              {bisaPutus && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="mr-auto text-sm text-ink">
                      {fokus.status === 'MENUNGGU_HR'
                        ? 'Pengajuan ini menunggu diperiksa HR.'
                        : 'Pengajuan ini menunggu persetujuan kamu.'}
                    </p>
                    {langkah === '' && (
                      <>
                        <Button size="sm" variant="bahaya" onClick={() => setLangkah('DITOLAK')}>Tolak</Button>
                        <Button size="sm" variant="outline" onClick={() => setLangkah('DIKEMBALIKAN')}>Kembalikan</Button>
                        <Button size="sm" onClick={() => setLangkah('DISETUJUI')}>
                          <Check aria-hidden />
                          Setujui
                        </Button>
                      </>
                    )}
                  </div>
                  {langkah === 'DISETUJUI' && fokus.status === 'MENUNGGU_HR' && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Label>
                          Jumlah akhir (diminta {fokus.jumlah})
                          <Input
                            type="number"
                            min={1}
                            max={100}
                            value={jumlahFinal}
                            onChange={(e) => setJumlahFinal(e.target.value)}
                          />
                        </Label>
                        <Label>
                          Biaya per orang {fokus.jenis_kerja === 'PEKERJA_HARIAN' ? 'per shift' : 'per bulan'}
                          <InputUang
                            value={biaya}
                            onValueChange={(n) => setBiaya(n === null ? '' : String(n))}
                            placeholder="Boleh dikosongkan"
                          />
                        </Label>
                      </div>
                      {Number(jumlahFinal) !== fokus.jumlah && (
                        <Label>
                          Kenapa jumlahnya diubah?
                          <Textarea
                            value={alasanUbah}
                            onChange={(e) => setAlasanUbah(e.target.value)}
                            rows={2}
                            placeholder="Pemohon akan melihat alasan ini"
                          />
                        </Label>
                      )}
                      <p className="text-sm text-steel">
                        {biaya !== '' && `Perkiraan total ${rupiah(Number(jumlahFinal) * Number(biaya))}. `}
                        {penyetuju.length
                          ? 'Setelah ini pengajuan diteruskan ke penyetuju.'
                          : 'Setelah ini draf lowongan dibuat, lalu HR melengkapi dan menerbitkannya.'}
                      </p>
                    </>
                  )}
                  {langkah !== '' && (
                    <>
                      <Label>
                        {langkah === 'DISETUJUI' ? 'Catatan (boleh kosong)' : 'Catatan untuk pemohon'}
                        <Textarea
                          value={nota}
                          onChange={(e) => setNota(e.target.value)}
                          rows={2}
                          placeholder={langkah === 'DISETUJUI' ? '' : 'Jelaskan alasannya'}
                        />
                      </Label>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={sibuk}
                          onClick={() => {
                            setLangkah('');
                            setSalah('');
                          }}
                        >
                          Batal
                        </Button>
                        <Button
                          size="sm"
                          variant={langkah === 'DITOLAK' ? 'bahaya' : 'default'}
                          memproses={sibuk}
                          onClick={() => void putuskan(langkah)}
                        >
                          {langkah === 'DITOLAK'
                            ? 'Tolak pengajuan'
                            : langkah === 'DIKEMBALIKAN'
                              ? 'Kembalikan ke pemohon'
                              : fokus.status === 'MENUNGGU_SETUJU'
                                ? `Setujui ${jumlahFinal} orang`
                                : penyetuju.length
                                  ? 'Setujui dan teruskan'
                                  : 'Setujui dan buat draf'}
                        </Button>
                      </div>
                    </>
                  )}
                </>
              )}
              {fokus.status === 'MENUNGGU_SETUJU' && !bisaPutus && (
                <p className="text-sm text-ink">
                  Pengajuan ini menunggu salah satu penyetuju yang ditunjuk atau superadmin.
                </p>
              )}
              {fokus.status === 'DIKEMBALIKAN' && (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-sm text-ink">Pengajuan ini dikembalikan ke pemohon.</p>
                  <Button size="sm" memproses={sibuk} onClick={() => void kirimUlang()}>
                    Kirim ulang untuk diperiksa
                  </Button>
                </div>
              )}
              {fokus.status === 'DISETUJUI' && (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="mr-auto text-sm text-ink">
                    {fokus.lowongan_status === 'DRAF'
                      ? 'Disetujui. Lowongannya masih draf dan belum diterbitkan.'
                      : `Terisi ${fokus.pemenuhan?.terisi ?? 0} dari ${fokus.pemenuhan?.jumlah ?? fokus.jumlah_final ?? fokus.jumlah} orang.`}
                  </p>
                  {lowongan?.status === 'DRAF' && <Button size="sm" onClick={() => lengkapi(lowongan)}>Lengkapi lowongan</Button>}
                  {lowongan?.status === 'BUKA' && <Button size="sm" variant="outline" onClick={() => ubah(lowongan)}>Ubah lowongan</Button>}
                </div>
              )}
              {salah && (
                <p role="alert" className="text-sm font-medium text-coral-dark">
                  {salah}
                </p>
              )}
            </section>
            <RingkasanPermintaan
              m={fokus}
              lowongan={lowongan}
              biaya={fokus.biaya_per_orang == null ? null : rupiah(fokus.biaya_per_orang)}
            />
            {(fokus.hr_nota || fokus.penyetuju_nota || fokus.alasan_ubah) && (
              <Kartu judul="Catatan">
                {fokus.alasan_ubah && (
                  <p className="text-sm">
                    <span className="text-steel">Jumlah diubah dari {fokus.jumlah}:</span> {fokus.alasan_ubah}
                  </p>
                )}
                {fokus.hr_nota && (
                  <p className="text-sm">
                    <span className="text-steel">HR:</span> {fokus.hr_nota}
                  </p>
                )}
                {fokus.penyetuju_nota && (
                  <p className="text-sm">
                    <span className="text-steel">Penyetuju:</span> {fokus.penyetuju_nota}
                  </p>
                )}
              </Kartu>
            )}
            {['MENUNGGU_HR', 'MENUNGGU_SETUJU', 'DISETUJUI'].includes(fokus.status) && (
              <Kartu judul="Atur pengajuan">
                <div className="flex flex-wrap items-end gap-3">
                  <Label className="min-w-48 flex-1">
                    Level jabatan
                    <NativeSelect value={levelIsi} onChange={(e) => setLevelIsi(e.target.value as LevelPermintaan | '')}>
                      <option value="">Belum ditentukan</option>
                      {LEVEL_REKRUTMEN.map((l) => (
                        <option key={l.kode} value={l.kode}>
                          {l.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Label>
                  <Checkbox isSelected={mendesakIsi} onChange={setMendesakIsi}>
                    Mendesak
                  </Checkbox>
                  <Button
                    variant="outline"
                    memproses={sibuk}
                    disabled={levelIsi === (fokus.level ?? '') && mendesakIsi === (fokus.mendesak ?? false)}
                    onClick={() => void simpanLevel()}
                  >
                    Simpan level
                  </Button>
                </div>
                {fokus.lama && fokus.status === 'DISETUJUI' && fokus.pemenuhan?.label !== 'TERPENUHI' && (
                  <div className="flex flex-wrap items-end gap-3 border-t border-hairline-soft pt-3">
                    {fokus.ditunda ? (
                      <Button variant="outline" memproses={sibuk} onClick={() => void ubahTunda('lanjut')}>
                        Lanjutkan proses
                      </Button>
                    ) : (
                      <>
                        <Label className="min-w-48 flex-1">
                          Alasan menunda
                          <Input
                            value={alasanTunda}
                            maxLength={255}
                            onChange={(e) => setAlasanTunda(e.target.value)}
                            placeholder="Misalnya anggaran belum turun"
                          />
                        </Label>
                        <Button variant="outline" memproses={sibuk} onClick={() => void ubahTunda('tunda')}>
                          Tunda proses
                        </Button>
                      </>
                    )}
                    {(fokus.jeda_hari ?? 0) > 0 && (
                      <p className="w-full text-xs text-steel">Sudah ditunda {fokus.jeda_hari} hari sebelumnya, tidak dihitung.</p>
                    )}
                  </div>
                )}
              </Kartu>
            )}
          </div>
      </LembarBawah>
  );
}
