import { useState } from 'react';
import { humanCuriga, type HrisSettings, type PunchesResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/komponen/ui/table';
import { klien } from '../../lib/api';
import { PilihPengguna } from '../../komponen/PilihPengguna';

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
        <Label>
          Bulan
          <Input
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
          />
        </Label>
        <PilihPengguna nilai={user} ubah={setUser} label="Orang" semuaLabel="Semua kru" />
      </div>
      <Button onClick={() => void tarik()} disabled={jalan} className="max-w-md">
        {jalan ? 'Menarik…' : 'Tarik rekap'}
      </Button>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {baris === null ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Pilih bulan lalu tarik rekap. Hanya absen VALID yang dihitung hadir.
          </p>
        </Card>
      ) : baris.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Tidak ada ketukan pada rentang ini.</p>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Hadir</TableHead>
              <TableHead>Telat</TableHead>
              <TableHead>Pulang awal</TableHead>
              <TableHead>Menunggu</TableHead>
              <TableHead>Ditolak</TableHead>
              <TableHead>Tanda curiga</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {baris.map((b) => (
              <TableRow key={b.user_id}>
                <TableCell>{b.nama}</TableCell>
                <TableCell>{b.hadir}</TableCell>
                <TableCell>{b.telat}</TableCell>
                <TableCell>{b.pulangAwal}</TableCell>
                <TableCell>{b.menunggu}</TableCell>
                <TableCell>{b.ditolak}</TableCell>
                <TableCell>{humanCuriga([...b.curiga]) || '–'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {!navigator.onLine && (
        <Card asChild>
          <p role="status" className="text-sm text-ink">
            Tidak ada koneksi internet. Rekap ditarik saat online.
          </p>
        </Card>
      )}
    </div>
  );
}
