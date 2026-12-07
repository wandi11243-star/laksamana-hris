import { useState } from 'react';
import { Pencil, Plus, Trash } from '@phosphor-icons/react';
import { pesanError } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien } from '../../lib/api';
import { hrdDw, useDw } from '../../lib/dw';
import { useQueryAman } from '../../lib/query-aman';
import {
  bacaShiftParttime, galatShiftParttime, jamShiftParttime, MAKS_SHIFT_PARTTIME, type ShiftParttime,
} from './shift-parttime';

// Shifts of the Jadwal Parttime (Pekerja Harian). Pekerja Harian have no roster
// shifts: the DW setting keeps named hour presets (`jam`), and every add-shift
// form offers them as quick picks. The page hides itself for anyone without the
// DW module; only HRD may change the list (the server checks it too).

type Blob = Record<string, unknown>;
const KUNCI = ['dw-pengaturan'];
const KOSONG: ShiftParttime = { n: '', m: '', s: '' };

async function ambilPengaturan(): Promise<{ blob: Blob; versi: string } | null> {
  try {
    const h = await klien.halaman<Blob, { version?: string | number }>('/dw/settings');
    return { blob: h.data ?? {}, versi: String(h.meta?.version ?? '') };
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) return null;
    throw e;
  }
}

export function ShiftParttimeBagian() {
  const dw = useDw();
  const q = useQueryAman(KUNCI, ambilPengaturan, { enabled: dw.data != null });
  const [lembar, setLembar] = useState<{ indeks: number } | null>(null);
  const [draf, setDraf] = useState<ShiftParttime>(KOSONG);
  const [hapusIndeks, setHapusIndeks] = useState<number | null>(null);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  if (dw.data == null || q.data == null) return null;
  const bolehTulis = hrdDw(dw.data.peran);
  const daftar = bacaShiftParttime(q.data.blob.jam);

  const simpanDaftar = async (baru: ShiftParttime[], pesanOk: string): Promise<boolean> => {
    if (!q.data) return false;
    setSibuk(true);
    setSalah('');
    try {
      await klien.put(`/dw/settings?version=${encodeURIComponent(q.data.versi)}`, { ...q.data.blob, jam: baru });
      setOk(pesanOk);
      await q.refetch();
      void dw.refetch();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'version_conflict') {
        setSalah('Daftar shift baru saja diubah orang lain. Data sudah dimuat ulang, coba lagi.');
        void q.refetch();
      } else {
        setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan shift.');
      }
      return false;
    } finally {
      setSibuk(false);
    }
  };

  const buka = (indeks: number) => {
    setOk('');
    setSalah('');
    setHapusIndeks(null);
    setDraf(indeks >= 0 ? (daftar[indeks] ?? KOSONG) : KOSONG);
    setLembar({ indeks });
  };

  const simpan = async () => {
    if (!lembar) return;
    const rapi = { n: draf.n.trim(), m: draf.m, s: draf.s };
    const galat = galatShiftParttime(daftar, rapi, lembar.indeks);
    if (galat !== '') return setSalah(galat);
    const baru = lembar.indeks >= 0 ? daftar.map((x, i) => (i === lembar.indeks ? rapi : x)) : [...daftar, rapi];
    if (await simpanDaftar(baru, lembar.indeks >= 0 ? `Shift ${rapi.n} diperbarui.` : `Shift ${rapi.n} ditambahkan.`)) setLembar(null);
  };

  const hapus = async (indeks: number) => {
    const nama = daftar[indeks]?.n ?? '';
    setHapusIndeks(null);
    await simpanDaftar(daftar.filter((_, i) => i !== indeks), `Shift ${nama} dihapus. Jadwal yang sudah dibuat tidak berubah.`);
  };

  return (
    <section aria-label="Shift Jadwal Parttime" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Shift Jadwal Parttime</h2>
          <p className="mt-1 max-w-prose text-sm text-steel">
            Shift untuk pekerja harian. Tersedia sebagai tombol cepat saat menambah shift di menu Jadwal Parttime.
          </p>
        </div>
        {bolehTulis && daftar.length < MAKS_SHIFT_PARTTIME && (
          <Button variant="outline" onClick={() => buka(-1)}><Plus size={18} weight="bold" aria-hidden />Tambah shift parttime</Button>
        )}
      </div>

      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {salah !== '' && lembar === null && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      {daftar.length === 0 ? (
        <p role="status" className={`${cardVariants()} text-sm text-steel`}>
          Belum ada shift untuk pekerja harian.{bolehTulis ? ' Tambah dulu, lalu pakai saat menjadwalkan orang.' : ''}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {daftar.map((s, i) => (
            <li key={`${s.n}-${i}`} className={`${cardVariants()} flex flex-wrap items-center gap-2`}>
              <p className="text-sm font-semibold text-ink">{s.n}</p>
              <p className="text-sm text-steel">{jamShiftParttime(s)}</p>
              {bolehTulis && (
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  {hapusIndeks === i ? (
                    <>
                      <span className="text-sm text-ink">Hapus {s.n}?</span>
                      <Button size="sm" variant="bahaya" disabled={sibuk} onClick={() => void hapus(i)}>Ya, hapus</Button>
                      <Button size="sm" variant="outline" onClick={() => setHapusIndeks(null)}>Batal</Button>
                    </>
                  ) : (
                    <>
                      <Button size="sm" variant="outline" aria-label={`Ubah ${s.n}`} onClick={() => buka(i)}><Pencil size={16} aria-hidden />Ubah</Button>
                      <Button size="sm" variant="outline" aria-label={`Hapus ${s.n}`} onClick={() => setHapusIndeks(i)}><Trash size={16} aria-hidden />Hapus</Button>
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <LembarBawah
        pusat
        terbuka={lembar !== null}
        tutup={() => setLembar(null)}
        sibuk={sibuk}
        judul={lembar && lembar.indeks >= 0 ? 'Ubah shift parttime' : 'Tambah shift parttime'}
        kaki={
          <>
            <Button variant="outline" onClick={() => setLembar(null)} disabled={sibuk}>Batal</Button>
            <Button onClick={() => void simpan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan shift'}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Label>
            Nama shift
            <Input value={draf.n} maxLength={20} placeholder="Mis. Pagi, Sore, Event" onChange={(e) => setDraf((d) => ({ ...d, n: e.target.value }))} />
          </Label>
          <div className="grid grid-cols-2 gap-3">
            <Label>
              Jam mulai
              <Input type="time" value={draf.m} onChange={(e) => setDraf((d) => ({ ...d, m: e.target.value }))} />
            </Label>
            <Label>
              Jam selesai
              <Input type="time" value={draf.s} onChange={(e) => setDraf((d) => ({ ...d, s: e.target.value }))} />
            </Label>
          </div>
          <p className="text-xs text-steel">Jam selesai lebih awal dari jam mulai berarti shift lewat tengah malam.</p>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        </div>
      </LembarBawah>
    </section>
  );
}
