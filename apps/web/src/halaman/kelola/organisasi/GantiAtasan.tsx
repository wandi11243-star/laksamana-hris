import { useEffect, useState } from 'react';
import { pesanError, type KaryawanDetail, type NodeStruktur } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import { alasanTolak } from './bagan';

// Confirming a new superior (mockup 02), reached by a drop on the canvas or
// by "Ganti atasan" in the person panel (the keyboard path, with a picker).
// Nothing changes before Simpan. The save reads the record's version first,
// so a change made elsewhere in between is refused instead of overwritten.
// An empty choice hands the person back to their Divisi's Kepala Divisi.

export type UsulanAtasan = { userId: string; atasanId: string | null; pakaiPemilih: boolean };

function hariIniWib(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

export function GantiAtasan({
  usulan,
  semua,
  tutup,
  tersimpan,
}: {
  usulan: UsulanAtasan | null;
  semua: NodeStruktur[];
  tutup: () => void;
  tersimpan: (pesan: string) => void;
}) {
  const [atasan, setAtasan] = useState('');
  const [berlaku, setBerlaku] = useState(hariIniWib);
  const [catatan, setCatatan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    if (usulan === null) return;
    setAtasan(usulan.atasanId ?? '');
    setBerlaku(hariIniWib());
    setCatatan('');
    setSalah('');
  }, [usulan]);

  const orang = semua.find((n) => n.user_id === usulan?.userId) ?? null;
  const nama = (id: string | null) => (id ? semua.find((n) => n.user_id === id)?.nama ?? id : '');
  const sekarang = orang?.atasan_user_id ?? null;
  const kotor = usulan !== null && (catatan.trim() !== '' || (usulan.pakaiPemilih && atasan !== (usulan.atasanId ?? '')));
  const cegah = useTanyaBuang(usulan !== null, kotor, sibuk, tutup);
  const tolak = orang !== null && atasan !== '' ? alasanTolak(semua, orang.user_id, atasan) : null;

  const simpan = async () => {
    if (!orang || tolak !== null) return;
    setSibuk(true);
    setSalah('');
    try {
      const d = await klien.get<KaryawanDetail>(`/hris/kelola/karyawan/${orang.user_id}`);
      await klien.patch(`/hris/kelola/karyawan/${orang.user_id}`, {
        atasan_user_id: atasan === '' ? null : atasan,
        berubah: d.berubah,
        berlaku_dari: berlaku,
        ...(catatan.trim() !== '' ? { catatan: catatan.trim() } : {}),
      });
      tersimpan(atasan === ''
        ? `${orang.nama} kembali di bawah Kepala Divisi.`
        : `${orang.nama} sekarang di bawah ${nama(atasan)}.`);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan atasan.');
    } finally {
      setSibuk(false);
    }
  };

  const pilihan = semua
    .filter((n) => orang !== null && alasanTolak(semua, orang.user_id, n.user_id) === null)
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  return (
    <LembarBawah
      pusat
      ukuran="ringkas"
      sibuk={sibuk}
      terbuka={usulan !== null}
      tutup={cegah.mintaTutup}
      judul={orang && !usulan?.pakaiPemilih ? `Pindahkan ${orang.nama} ke bawah ${nama(atasan) || 'Kepala Divisi'}?` : 'Ganti atasan'}
    >
      {orang && (
        <div className="flex flex-col gap-3">
          <dl className="grid grid-cols-1 gap-1 text-sm">
            <div className="flex gap-1">
              <dt className="text-slate">Atasan saat ini:</dt>
              <dd className="font-semibold text-ink">
                {sekarang ? nama(sekarang) : 'Tidak ada'}{orang.atasan_otomatis ? ' (otomatis dari kepala divisi)' : ''}
              </dd>
            </div>
            {!usulan?.pakaiPemilih && (
              <div className="flex gap-1">
                <dt className="text-slate">Atasan baru:</dt>
                <dd className="font-semibold text-ink">{nama(atasan)}</dd>
              </div>
            )}
          </dl>
          {usulan?.pakaiPemilih && (
            <Label>
              Atasan baru
              <NativeSelect value={atasan} onChange={(e) => setAtasan(e.target.value)}>
                <option value="">Kepala divisi (otomatis)</option>
                {pilihan.map((n) => (
                  <option key={n.user_id} value={n.user_id}>
                    {n.nama}{n.jabatan ? ` · ${n.jabatan}` : ''}
                  </option>
                ))}
              </NativeSelect>
            </Label>
          )}
          <p className="text-sm text-slate">Divisi dan jabatan tetap sama.</p>
          <Label>
            Tanggal berlaku
            <Input type="date" value={berlaku} max={hariIniWib()} onChange={(e) => setBerlaku(e.target.value)} />
            <span className="text-xs text-steel">Dicatat di riwayat karyawan. Bagan langsung berubah setelah disimpan.</span>
          </Label>
          <Label>
            Catatan (opsional)
            <Textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} placeholder="Alasan perubahan atasan" />
          </Label>
          {tolak !== null && <p role="alert" className="text-sm font-medium text-coral-dark">{tolak}</p>}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>Batal</Button>
            <Button onClick={() => void simpan()} disabled={sibuk || tolak !== null || berlaku === ''}>
              {sibuk && <span aria-hidden className="spinner" />}
              {sibuk ? 'Menyimpan…' : 'Simpan perubahan'}
            </Button>
          </div>
        </div>
      )}
    </LembarBawah>
  );
}
