import { useMemo, useState } from 'react';
import { pesanError, type DirektoriKaryawanItem } from '@laksamana/api';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { StatusAsync, useDaring } from '../komponen/StatusAsync';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { saringTeks } from '../lib/saring';

// Crew employee directory (F17): read-only list of active employees showing
// only name, position, and division. Missing position or division renders
// without a dangling separator or placeholder text.
export function Direktori() {
  const daring = useDaring();
  const [cari, setCari] = useState('');
  const [divisi, setDivisi] = useState('');
  const q = useQueryAman(['direktori'], () =>
    klien.get<DirektoriKaryawanItem[]>('/hris/direktori'),
  );

  const semua = useMemo(() => q.data ?? [], [q.data]);
  const daftarDivisi = useMemo(() => {
    const unik = new Set<string>();
    for (const k of semua) {
      const namaDiv = (k.divisi ?? '').trim();
      if (namaDiv !== '') unik.add(namaDiv);
    }
    return Array.from(unik).sort((a, b) => a.localeCompare(b, 'id'));
  }, [semua]);

  const baris = useMemo(() => {
    const perDivisi = divisi === '' ? semua : semua.filter((k) => (k.divisi ?? '').trim() === divisi);
    return saringTeks(perDivisi, cari, (k) => k.nama);
  }, [semua, divisi, cari]);

  if (!daring || q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Direktori karyawan</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat direktori karyawan.') : ''}
          cobaLagi={() => void q.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  if (semua.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Direktori karyawan</h1>
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Belum ada karyawan.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Direktori karyawan</h1>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Label>
          Cari nama
          <Input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama karyawan"
          />
        </Label>
        <Label>
          Divisi
          <NativeSelect value={divisi} onChange={(e) => setDivisi(e.target.value)}>
            <option value="">Semua divisi</option>
            {daftarDivisi.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </NativeSelect>
        </Label>
      </div>

      {baris.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Tidak ada yang cocok.
          </p>
        </Card>
      ) : (
        <ul
          aria-label="Daftar karyawan"
          className="flex flex-col divide-y divide-hairline-soft rounded-2xl border border-hairline-soft bg-canvas px-4 py-1"
        >
          {baris.map((k) => {
            const info = [k.jabatan, k.divisi]
              .map((v) => (v ?? '').trim())
              .filter((v) => v !== '')
              .join(' · ');
            return (
              <li key={k.id} className="min-w-0 py-3 first:pt-2 last:pb-2">
                <p className="break-words text-sm font-semibold text-ink [overflow-wrap:anywhere]">{k.nama}</p>
                {info !== '' && (
                  <p className="mt-0.5 break-words text-xs text-steel [overflow-wrap:anywhere]">{info}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
