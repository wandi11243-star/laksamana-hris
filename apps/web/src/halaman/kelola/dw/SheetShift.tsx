import { useEffect, useState } from 'react';
import { pesanError, type DwAjuan, type DwPekerja } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import { HADIR_DW, kandidatDw } from '../../../lib/dw';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';

// Two actions on an approved shift, both gated server-side to HRD or the
// head of the row's division: who really came, and who came instead.
export function SheetShift({
  mode, ajuan, pekerja, awalHadir, tutup, selesai,
}: {
  mode: 'hadir' | 'ganti';
  /** Attendance value to start from (the quick Hadir/Telat/Alfa buttons); defaults to the stored one. */
  awalHadir?: string;
  ajuan: DwAjuan | null;
  pekerja: DwPekerja[];
  tutup: () => void;
  selesai: (pesan: string) => void;
}) {
  const [hadir, setHadir] = useState('');
  const [pengganti, setPengganti] = useState('');
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  useEffect(() => {
    if (ajuan) {
      setHadir(awalHadir ?? ajuan.hadir);
      setPengganti('');
      setNota('');
      setSalah('');
    }
  }, [ajuan, awalHadir]);

  const nama = pekerja.find((p) => p.id === ajuan?.dwId)?.nama ?? '(DW dihapus)';
  const calon = ajuan ? kandidatDw(pekerja, ajuan.divisi, ajuan.posisi).filter((p) => p.id !== ajuan.dwId) : [];

  const kirim = async () => {
    if (!ajuan) return;
    if (mode === 'ganti' && pengganti === '') return setSalah('Pilih dulu penggantinya.');
    setSibuk(true);
    setSalah('');
    try {
      if (mode === 'hadir') {
        await klien.post(`/dw/assignments/${encodeURIComponent(ajuan.id)}/attendance`, { hadir, nota });
        selesai(`Kehadiran ${nama} dicatat.`);
      } else {
        await klien.post(`/dw/assignments/${encodeURIComponent(ajuan.id)}/replace`, { dwBaru: pengganti, nota });
        selesai(`Pengganti dicatat. ${pekerja.find((p) => p.id === pengganti)?.nama ?? 'Pengganti'} yang dibayar.`);
      }
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      pusat
      terbuka={ajuan !== null}
      tutup={tutup}
      sibuk={sibuk}
      judul={mode === 'hadir' ? 'Kehadiran di lokasi' : 'Ganti orang'}
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void kirim()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : mode === 'hadir' ? 'Simpan kehadiran' : 'Ganti orang'}</Button>
        </>
      }
    >
      {ajuan && (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink">
            <span className="font-semibold">{nama}</span> · {labelTanggalPanjang(ajuan.tgl)} · {ajuan.m}–{ajuan.s} · {ajuan.posisi || ajuan.divisi}
          </p>
          {mode === 'hadir' ? (
            <Label>
              Kehadiran
              <NativeSelect value={hadir} onChange={(e) => setHadir(e.target.value)}>
                <option value="">Belum dikonfirmasi</option>
                {Object.entries(HADIR_DW).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
              <span className="text-xs text-steel">Tidak hadir tidak dibayar. Belum dikonfirmasi, Hadir, dan Telat tetap dibayar.</span>
            </Label>
          ) : (
            <>
              <Label>
                Pengganti
                <NativeSelect value={pengganti} onChange={(e) => setPengganti(e.target.value)}>
                  <option value="">Pilih pengganti</option>
                  {calon.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
                </NativeSelect>
              </Label>
              {calon.length === 0 && <p className="text-sm text-steel">Tidak ada DW aktif lain di divisi dan posisi ini.</p>}
              <p className="text-sm text-slate">{nama} ditandai tidak hadir dan tidak dibayar. Pengganti langsung tercatat hadir dan dibayar.</p>
            </>
          )}
          <Label>
            Catatan (opsional)
            <Textarea value={nota} maxLength={255} onChange={(e) => setNota(e.target.value)} rows={2} />
          </Label>
          {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        </div>
      )}
    </LembarBawah>
  );
}
