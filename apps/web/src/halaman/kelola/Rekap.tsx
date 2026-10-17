import { useState } from 'react';
import { humanCuriga, type HrisSettings, type PunchesResponse } from '@laksamana/api';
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
  pulangAwal: number;
  menunggu: number;
  ditolak: number;
  curiga: Set<string>;
}

// Attendance recap: client aggregation over the month's punches. Only
// VALID counts as hadir; lateness prefers the server's telat_menit and
// falls back to shift start + toleransi on old servers.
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
          b = { user_id: k.user_id, nama: k.nama, hadir: 0, telat: 0, pulangAwal: 0, menunggu: 0, ditolak: 0, curiga: new Set() };
          peta.set(k.user_id, b);
        }
        for (const c of k.curiga ?? []) b.curiga.add(c);
        if (k.status === 'MENUNGGU') {
          b.menunggu++;
          continue;
        }
        if (k.status === 'DITOLAK') {
          b.ditolak++;
          continue;
        }
        if (k.arah !== 'MASUK') {
          if (k.pulang_awal === true) b.pulangAwal++;
          continue;
        }
        b.hadir++;
        if (k.telat_menit !== undefined && k.telat_menit !== null) {
          if (k.telat_menit > 0) b.telat++;
          continue;
        }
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
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Rekap kehadiran</h1>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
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
            className="input-teks"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          ID user (opsional)
          <input value={user} onChange={(e) => setUser(e.target.value)} className="input-teks" />
        </label>
      </div>
      <button type="button" onClick={() => void tarik()} disabled={jalan} className="btn btn-primer max-w-md disabled:opacity-60">
        {jalan ? 'Menarik…' : 'Tarik rekap'}
      </button>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {baris === null ? (
        <p role="status" className="kartu text-sm text-steel">
          Pilih bulan lalu tarik rekap. Hanya absen VALID yang dihitung hadir.
        </p>
      ) : baris.length === 0 ? (
        <p role="status" className="kartu text-sm text-steel">Tidak ada ketukan pada rentang ini.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-hairline bg-canvas">
          <table className="w-full border-collapse text-sm text-ink">
            <thead>
              <tr className="border-b border-hairline-soft text-left">
                <th className="px-3 py-2 font-semibold text-steel">Nama</th>
                <th className="px-3 py-2 font-semibold text-steel">Hadir</th>
                <th className="px-3 py-2 font-semibold text-steel">Telat</th>
                <th className="px-3 py-2 font-semibold text-steel">Pulang awal</th>
                <th className="px-3 py-2 font-semibold text-steel">Menunggu</th>
                <th className="px-3 py-2 font-semibold text-steel">Ditolak</th>
                <th className="px-3 py-2 font-semibold text-steel">Tanda curiga</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((b) => (
                <tr key={b.user_id} className="border-b border-hairline-soft">
                  <td className="px-3 py-2">{b.nama}</td>
                  <td className="px-3 py-2">{b.hadir}</td>
                  <td className="px-3 py-2">{b.telat}</td>
                  <td className="px-3 py-2">{b.pulangAwal}</td>
                  <td className="px-3 py-2">{b.menunggu}</td>
                  <td className="px-3 py-2">{b.ditolak}</td>
                  <td className="px-3 py-2">{humanCuriga([...b.curiga]) || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!navigator.onLine && (
        <p role="status" className="kartu text-sm text-ink">
          Tidak ada koneksi internet. Rekap ditarik saat online.
        </p>
      )}
    </div>
  );
}
