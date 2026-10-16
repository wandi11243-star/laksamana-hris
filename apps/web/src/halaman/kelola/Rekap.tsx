import { useState } from 'react';
import { type HrisSettings, type PunchesResponse } from '@laksamana/api';
import { klien } from '../../lib/api';

function keMenit(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return (h as number) * 60 + (m as number);
}

function bulanBerjalan(): { bulan: string; dari: string; sampai: string } {
  const k = new Date();
  const bulan = `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}`;
  const akhir = new Date(k.getFullYear(), k.getMonth() + 1, 0).getDate();
  return { bulan, dari: `${bulan}-01`, sampai: `${bulan}-${String(akhir).padStart(2, '0')}` };
}

interface BarisRekap {
  user_id: string;
  nama: string;
  hadir: number;
  telat: number;
  menunggu: number;
  ditolak: number;
}

// Attendance recap: client aggregation over the month's punches. Only
// VALID counts as hadir; lateness uses shift start + toleransi setting.
export function Rekap() {
  const { bulan: bulanAwal, dari: dariAwal, sampai: sampaiAwal } = bulanBerjalan();
  const [bulan, setBulan] = useState(bulanAwal);
  const [dari, setDari] = useState(dariAwal);
  const [sampai, setSampai] = useState(sampaiAwal);
  const [user, setUser] = useState('');
  const [jalan, setJalan] = useState(false);
  const [baris, setBaris] = useState<BarisRekap[] | null>(null);
  const [salah, setSalah] = useState('');

  const tarik = async () => {
    setJalan(true);
    setSalah('');
    try {
      const q = user.trim() === '' ? '' : `&user=${encodeURIComponent(user.trim())}`;
      const d = await klien.get<PunchesResponse>(`/hris/punches?from=${dari}&to=${sampai}${q}`);
      const s = await klien.get<HrisSettings>('/hris/settings');
      const toleransi = typeof s.toleransiTelat === 'number' ? s.toleransiTelat : 5;
      const peta = new Map<string, BarisRekap>();
      for (const k of d.ketukan) {
        let b = peta.get(k.user_id);
        if (!b) {
          b = { user_id: k.user_id, nama: k.nama, hadir: 0, telat: 0, menunggu: 0, ditolak: 0 };
          peta.set(k.user_id, b);
        }
        if (k.status === 'MENUNGGU') {
          b.menunggu++;
          continue;
        }
        if (k.status === 'DITOLAK') {
          b.ditolak++;
          continue;
        }
        if (k.arah !== 'MASUK') continue;
        b.hadir++;
        const mulai = keMenit(k.shift_mulai);
        if (mulai >= 0 && keMenit(k.jam) > mulai + toleransi) b.telat++;
      }
      setBaris([...peta.values()]);
    } catch {
      setSalah('Gagal menarik rekap. Periksa rentang tanggal.');
      setBaris(null);
    } finally {
      setJalan(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Rekap kehadiran</h1>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Bulan
          <input
            type="month"
            value={bulan}
            onChange={(e) => {
              const b = e.target.value;
              setBulan(b);
              if (/^\d{4}-\d{2}$/.test(b)) {
                const [th, bl] = b.split('-').map(Number);
                const akhir = new Date(th as number, bl as number, 0).getDate();
                setDari(`${b}-01`);
                setSampai(`${b}-${String(akhir).padStart(2, '0')}`);
              }
            }}
            className="min-h-11 rounded border border-garis bg-white px-2 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          ID user (opsional)
          <input value={user} onChange={(e) => setUser(e.target.value)} className="min-h-11 rounded border border-garis bg-white px-3 font-normal" />
        </label>
      </div>
      <button type="button" onClick={() => void tarik()} disabled={jalan} className="min-h-11 max-w-md rounded bg-emas px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {jalan ? 'Menarik…' : 'Tarik rekap'}
      </button>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      {baris === null ? (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">
          Pilih bulan lalu tarik rekap. Hanya absen VALID yang dihitung hadir.
        </p>
      ) : baris.length === 0 ? (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">Tidak ada ketukan pada rentang ini.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-garis text-left">
                <th className="px-2 py-2 font-semibold">Nama</th>
                <th className="px-2 py-2 font-semibold">Hadir</th>
                <th className="px-2 py-2 font-semibold">Telat</th>
                <th className="px-2 py-2 font-semibold">Menunggu</th>
                <th className="px-2 py-2 font-semibold">Ditolak</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b) => (
                <tr key={b.user_id} className="border-b border-garis">
                  <td className="px-2 py-2">{b.nama}</td>
                  <td className="px-2 py-2">{b.hadir}</td>
                  <td className="px-2 py-2">{b.telat}</td>
                  <td className="px-2 py-2">{b.menunggu}</td>
                  <td className="px-2 py-2">{b.ditolak}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!navigator.onLine && (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm">
          Tidak ada koneksi internet. Rekap ditarik saat online.
        </p>
      )}
    </div>
  );
}
