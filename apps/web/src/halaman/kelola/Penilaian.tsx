import { useState } from 'react';
import { pesanError } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { Pilih } from '../../komponen/Pilih';

const ASPEK_AWAL = ['Kerja sama', 'Inisiatif', 'Disiplin', 'Kualitas'];

// Kepala Divisi / HR rates each member monthly on 1–5 aspects. Never self
// (the server refuses it with 403).
export function Penilaian() {
  const kini = new Date();
  const [user, setUser] = useState('');
  const [bulan, setBulan] = useState(`${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}`);
  const [namaAspek, setNamaAspek] = useState<string[]>([...ASPEK_AWAL]);
  const [nilai, setNilai] = useState<Record<string, string>>({});
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kirim = async () => {
    if (user.trim() === '') {
      setSalah('Isi id user yang dinilai.');
      return;
    }
    const aspek: Record<string, number> = {};
    for (const nama of namaAspek) {
      const n = nama.trim();
      if (n === '') continue;
      const v = Number(nilai[nama] ?? 0);
      if (!(v >= 1 && v <= 5)) {
        setSalah(`Aspek ${n} wajib skala 1–5.`);
        return;
      }
      aspek[n] = v;
    }
    if (Object.keys(aspek).length === 0) {
      setSalah('Isi minimal satu aspek.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/penilaian', { user: user.trim(), bulan, aspek });
      setOk('Penilaian tersimpan.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan penilaian.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Penilaian atasan</h1>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          ID user
          <input value={user} onChange={(e) => setUser(e.target.value)} className="min-h-11 rounded border border-garis bg-white px-3 font-normal" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Bulan
          <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} className="min-h-11 rounded border border-garis bg-white px-2 font-normal" />
        </label>
      </div>
      <div className="flex flex-col gap-2">
        {namaAspek.map((nama, i) => (
          <div key={i} className="grid grid-cols-[1fr_130px] items-end gap-2">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Aspek {i + 1}
              <input
                value={nama}
                onChange={(e) => setNamaAspek((semua) => semua.map((a, j) => (j === i ? e.target.value : a)))}
                className="min-h-11 rounded border border-garis bg-white px-3 font-normal"
              />
            </label>
            <Pilih
              label="Nilai"
              nilai={nilai[nama] ?? ''}
              ubah={(k) => setNilai((semua) => ({ ...semua, [nama]: k }))}
              opsi={[
                { kunci: '', label: '–' },
                { kunci: '1', label: '1' },
                { kunci: '2', label: '2' },
                { kunci: '3', label: '3' },
                { kunci: '4', label: '4' },
                { kunci: '5', label: '5' },
              ]}
            />
          </div>
        ))}
      </div>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-valid">{ok}</p>}
      <button type="button" onClick={() => void kirim()} disabled={sibuk} className="min-h-11 rounded bg-emas px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {sibuk ? 'Menyimpan…' : 'Simpan penilaian'}
      </button>
    </div>
  );
}
