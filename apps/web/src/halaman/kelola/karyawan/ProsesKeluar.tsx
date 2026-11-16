import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarX, Info, LockSimple, Users } from '@phosphor-icons/react';
import { pesanError, type NodeStruktur } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { GantiAtasan, type UsulanAtasan } from '../organisasi/GantiAtasan';
import { KUNCI } from '../organisasi/kontrak';
import { inisial, tintDivisi } from '../organisasi/warna';
import { hariIniWib, KUNCI_KARYAWAN, type PropsProsesKeluar } from './kontrak';

// Exit flow (mockup 05): the impact is shown before anything is saved.
// Direct reports set explicitly to this person block the save (the server
// refuses with masih_punya_bawahan); each one moves from right here with
// the Organisasi superior dialog. Reports that only follow the Divisi head
// automatically never block. Roster cells after the exit date are removed
// by the server; the profile and its history stay.

const ALASAN = [
  { nilai: 'RESIGN', label: 'Resign' },
  { nilai: 'KONTRAK_HABIS', label: 'Kontrak habis' },
  { nilai: 'PHK', label: 'PHK' },
  { nilai: 'LAINNYA', label: 'Lainnya' },
];

function tglPanjang(tgl: string): string {
  const t = Date.parse(`${tgl}T00:00:00+07:00`);
  if (!Number.isFinite(t)) return tgl;
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(t);
}

export function ProsesKeluar({ karyawan, terbuka, tutup, tersimpan, awalan }: PropsProsesKeluar) {
  const qc = useQueryClient();
  const struktur = useQueryAman([...KUNCI.struktur], () => klien.get<NodeStruktur[]>('/hris/kelola/struktur'), { enabled: terbuka });
  const tanggalAwal = awalan?.tanggal ?? hariIniWib();
  const alasanAwal = awalan?.alasan ?? 'RESIGN';
  const [tanggal, setTanggal] = useState(tanggalAwal);
  const [alasan, setAlasan] = useState(alasanAwal);
  const [catatan, setCatatan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [usulan, setUsulan] = useState<UsulanAtasan | null>(null);

  useEffect(() => {
    if (!terbuka) return;
    setTanggal(tanggalAwal);
    setAlasan(alasanAwal);
    setCatatan('');
    setSalah('');
  }, [terbuka, tanggalAwal, alasanAwal]);

  const semua = useMemo(() => struktur.data ?? [], [struktur.data]);
  const bawahan = semua.filter((n) => n.atasan_user_id === karyawan.user_id && !n.atasan_otomatis);
  const kotor = tanggal !== tanggalAwal || alasan !== alasanAwal || catatan.trim() !== '';
  const cegah = useTanyaBuang(terbuka, kotor, sibuk, tutup);
  const siap = !struktur.isPending && !struktur.isError && bawahan.length === 0 && tanggal !== '';

  const simpan = async () => {
    if (!siap) return;
    setSibuk(true);
    setSalah('');
    try {
      const d = await klien.get<{ berubah: number }>(`/hris/kelola/karyawan/${karyawan.user_id}`);
      await klien.post(`/hris/kelola/karyawan/${karyawan.user_id}/keluar`, {
        tanggal,
        alasan,
        ...(catatan.trim() !== '' ? { catatan: catatan.trim() } : {}),
        berubah: d.berubah,
      });
      for (const k of [KUNCI_KARYAWAN.daftar, KUNCI.struktur]) void qc.invalidateQueries({ queryKey: [...k] });
      tersimpan();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'masih_punya_bawahan') {
        // Someone was assigned in between: reload the impact list.
        void struktur.refetch();
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mencatat keluar.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <>
      {/* The superior picker replaces this dialog while open (no stacked
          dialogs); the form state lives here, so nothing typed is lost. */}
      <LembarBawah
        pusat
        ukuran="lebar"
        sibuk={sibuk}
        terbuka={terbuka && usulan === null}
        tutup={cegah.mintaTutup}
        judul="Proses keluar"
        kaki={cegah.tanya ? undefined : (
          <>
            {bawahan.length > 0 && (
              <p className="mr-auto self-center text-sm font-medium text-coral-dark">Pindahkan {bawahan.length} bawahan untuk melanjutkan.</p>
            )}
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>Batal</Button>
            <Button onClick={() => void simpan()} disabled={sibuk || !siap}>
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Menyimpan…' : 'Simpan proses keluar'}
            </Button>
          </>
        )}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-slate">
            {karyawan.nama}
            {karyawan.jabatan ? ` · ${karyawan.jabatan.nama}` : ''}
            {karyawan.divisi ? ` · ${karyawan.divisi.nama}` : ''}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Label>
              Tanggal keluar
              <Input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
            </Label>
            <Label>
              Alasan
              <NativeSelect value={alasan} onChange={(e) => setAlasan(e.target.value)}>
                {ALASAN.map((a) => (
                  <option key={a.nilai} value={a.nilai}>{a.label}</option>
                ))}
              </NativeSelect>
            </Label>
          </div>
          <Label>
            Catatan (opsional)
            <Textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={3} maxLength={500} />
          </Label>

          <section aria-labelledby="judul-dampak" className="flex flex-col gap-2 border-t border-hairline pt-4">
            <h3 id="judul-dampak" className="text-base font-semibold text-ink">Dampak sebelum disimpan</h3>

            {struktur.isPending ? (
              <p role="status" className="text-sm text-steel">Memeriksa bawahan…</p>
            ) : struktur.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-coral-light p-3 text-sm text-coral-dark">
                <span>Bawahan belum bisa diperiksa.</span>
                <Button variant="outline" size="sm" onClick={() => void struktur.refetch()}>Coba lagi</Button>
              </div>
            ) : bawahan.length > 0 ? (
              <div className="rounded-xl bg-coral-light p-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-coral-dark">
                  <Users size={18} aria-hidden />
                  {bawahan.length} bawahan perlu dipindah
                </p>
                <p className="mt-0.5 text-sm text-ink">Pindahkan seluruh bawahan ke atasan lain sebelum menyimpan.</p>
                <ul className="mt-2 flex flex-col divide-y divide-hairline-soft rounded-lg bg-canvas">
                  {bawahan.map((b) => (
                    <li key={b.user_id} className="flex items-center gap-3 px-3 py-2">
                      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-ink ${tintDivisi(b.divisi, b.divisi_id)}`}>
                        {inisial(b.nama)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{b.nama}</span>
                        <span className="block truncate text-xs text-steel">{b.divisi ?? 'Tanpa divisi'}</span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setUsulan({ userId: b.user_id, atasanId: null, pakaiPemilih: true })}
                      >
                        Pindahkan
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="flex items-center gap-2 rounded-xl bg-teal-light p-3 text-sm text-ink">
                <Users size={18} aria-hidden />
                Tidak ada bawahan yang perlu dipindah.
              </p>
            )}

            <p className="flex items-start gap-2 rounded-xl bg-yellow-light p-3 text-sm text-ink">
              <CalendarX size={18} aria-hidden className="mt-0.5 shrink-0" />
              <span>Jadwal roster setelah {tglPanjang(tanggal)} akan dihapus.</span>
            </p>
            <p className="flex items-start gap-2 rounded-xl bg-rose-light p-3 text-sm text-ink">
              <LockSimple size={18} aria-hidden className="mt-0.5 shrink-0" />
              <span>Setelah tanggal keluar, {karyawan.nama} tidak bisa lagi masuk HRIS.</span>
            </p>
            <p className="flex items-center gap-2 text-xs text-steel">
              <Info size={14} aria-hidden />
              Data karyawan dan riwayatnya tetap tersimpan.
            </p>
          </section>

          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
        </div>
      </LembarBawah>

      <GantiAtasan
        usulan={usulan}
        semua={semua}
        tutup={() => setUsulan(null)}
        tersimpan={() => {
          setUsulan(null);
          void qc.invalidateQueries({ queryKey: [...KUNCI.struktur] });
        }}
      />
    </>
  );
}

/** For an employee with an exit date: undo the exit. */
export function TombolBatalKeluar({ karyawan, tersimpan }: { karyawan: PropsProsesKeluar['karyawan']; tersimpan: () => void }) {
  const qc = useQueryClient();
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const batal = async () => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/kelola/karyawan/${karyawan.user_id}/batal-keluar`, {});
      for (const k of [KUNCI_KARYAWAN.daftar, KUNCI.struktur]) void qc.invalidateQueries({ queryKey: [...k] });
      tersimpan();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan keluar.');
    } finally {
      setSibuk(false);
    }
  };
  return (
    <span className="flex flex-col items-end gap-1">
      <Button variant="outline" onClick={() => void batal()} disabled={sibuk}>
        {sibuk ? 'Membatalkan…' : 'Batalkan keluar'}
      </Button>
      {salah !== '' && <span role="alert" className="text-xs font-medium text-coral-dark">{salah}</span>}
    </span>
  );
}
