import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { pesanError, type KaryawanDetail } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { useAdminHris } from '../../../lib/akses';
import { ApiError, klien } from '../../../lib/api';
import { KUNCI } from '../organisasi/kontrak';
import { KUNCI_KARYAWAN } from './kontrak';

// Permanent delete of a former (inactive) employee and their login, which is
// the same account the team app uses. The server keeps pay slips, attendance
// and requests under the archived name. Only Admin Modul HRIS sees it; the
// server enforces the same rule.

// Same name, ignoring capitals and extra spaces: the point is that HR read
// whose record this is, not that they typed it perfectly.
const rapikan = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');

export function TombolHapusKaryawan({ karyawan }: { karyawan: Pick<KaryawanDetail, 'user_id' | 'nama' | 'aktif'> }) {
  const qc = useQueryClient();
  const pindah = useNavigate();
  const admin = useAdminHris(!karyawan.aktif);
  const [buka, setBuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [ketikan, setKetikan] = useState('');
  const cocok = rapikan(ketikan) !== '' && rapikan(ketikan) === rapikan(karyawan.nama);

  if (karyawan.aktif || !admin) return null;

  const tutup = () => {
    setBuka(false);
    setSalah('');
    setKetikan('');
  };

  const hapus = async () => {
    if (!cocok || sibuk) return;
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/hris/kelola/karyawan/${karyawan.user_id}`);
      await Promise.all([KUNCI_KARYAWAN.daftar, KUNCI.struktur].map((k) => qc.invalidateQueries({ queryKey: [...k] })));
      // Leave the profile: the record it showed no longer exists.
      pindah('/kelola/karyawan', { replace: true });
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus karyawan.');
      setSibuk(false);
    }
  };

  return (
    <>
      <Button variant="bahaya" onClick={() => setBuka(true)}>Hapus karyawan</Button>
      <LembarBawah
        pusat
        sibuk={sibuk}
        terbuka={buka}
        tutup={tutup}
        judul="Hapus karyawan"
        kaki={(
          <>
            <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
            <Button variant="bahaya" memproses={sibuk} disabled={!cocok} onClick={() => void hapus()}>Hapus permanen</Button>
          </>
        )}
      >
        <div className="flex flex-col gap-3 text-sm text-ink">
          <p>Hapus <strong>{karyawan.nama}</strong>? Tindakan ini tidak bisa dibatalkan.</p>
          <p>Yang dihapus: akun login (juga akun di aplikasi Teams), data pribadi, struktur gaji, wajah terdaftar, dan dokumen beserta filenya (KTP, KK, dan lainnya).</p>
          <p>Yang tetap tersimpan: slip gaji, riwayat perubahan gaji, absensi, pengajuan, dan laporan, dengan nama {karyawan.nama}.</p>
          <Label>
            Ketik nama karyawan untuk melanjutkan: {karyawan.nama}
            <Input value={ketikan} onChange={(e) => setKetikan(e.target.value)} autoComplete="off" disabled={sibuk} />
          </Label>
          {salah !== '' && <p role="alert" className="font-medium text-coral-dark">{salah}</p>}
        </div>
      </LembarBawah>
    </>
  );
}
