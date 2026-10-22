import { useState } from 'react';
import { pesanError, type Divisi, type MetaHalaman, type RiwayatRosterResponse, type RosterEventItem, type UbahShiftRingkas } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Badge } from '@/komponen/ui/badge';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { Pilih } from '../../komponen/Pilih';
import { PilihPengguna } from '../../komponen/PilihPengguna';
import { LembarPutusanUbah } from '../../komponen/PutuskanUbahShift';
import { StatusAsync } from '../../komponen/StatusAsync';

// Kelola roster history tab (issue #346): append-only cell events with
// filters, plus the shift changes waiting for the HR fallback decider.
// Admin Modul HRIS only; the server enforces it on every request.
const SUMBER_LABEL: Record<string, string> = {
  UBAH_SHIFT: 'Ubah shift',
  PENGAJUAN: 'Pengajuan',
  EDIT_MANUAL: 'Edit manual',
  SISTEM: 'Sistem',
};

function selTeks(s: RosterEventItem['sel_lama']): string {
  if (!s) return 'Kosong';
  const mulai = s.mulai || s.m || '';
  const selesai = s.selesai || s.s || '';
  const jam = `${mulai}–${selesai}`;
  return `${s.nama || s.kode} (${s.kode})${jam !== '–' ? ` · ${jam}` : ''}`;
}

export function RiwayatRoster() {
  const [tglDari, setTglDari] = useState('');
  const [tglSampai, setTglSampai] = useState('');
  const [diubahPada, setDiubahPada] = useState('');
  const [divisi, setDivisi] = useState('');
  const [user, setUser] = useState('');
  const [cari, setCari] = useState('');
  const [sumber, setSumber] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [idPutus, setIdPutus] = useState<string | null>(null);

  const kunci = ['kelola-roster-riwayat', tglDari, tglSampai, diubahPada, divisi, user, cari, sumber, String(halaman)];
  const daftar = useQueryAman(kunci, () => {
    const q = new URLSearchParams({ page: String(halaman), per_page: '20' });
    if (tglDari !== '') q.set('tanggal_dari', tglDari);
    if (tglSampai !== '') q.set('tanggal_sampai', tglSampai);
    if (diubahPada !== '') {
      q.set('waktu_dari', String(new Date(`${diubahPada}T00:00:00+07:00`).getTime()));
      q.set('waktu_sampai', String(new Date(`${diubahPada}T23:59:59+07:00`).getTime()));
    }
    if (divisi !== '') q.set('divisi', divisi);
    if (user !== '') q.set('user', user);
    if (cari.trim() !== '') q.set('q', cari.trim());
    if (sumber !== '') q.set('sumber', sumber);
    return klien.halaman<RiwayatRosterResponse['data'], MetaHalaman>(`/hris/kelola/roster/riwayat?${q}`);
  });
  const divisiDaftar = useQueryAman(['kelola-divisi-ringkas'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));

  const atur = (f: (v: string) => void) => (v: string) => { f(v); setHalaman(1); };
  const data = daftar.data?.data.event ?? [];
  const menunggu: UbahShiftRingkas[] = daftar.data?.data.menunggu_hr ?? [];
  const meta = daftar.data?.meta;

  return (
    <div className="flex flex-col gap-4">
      {menunggu.length > 0 && (
        <section aria-label="Menunggu pemutus HR" className={cardVariants({ variant: 'kuning' })}>
          <h2 className="text-base font-medium text-ink">Menunggu pemutus HR ({menunggu.length})</h2>
          <p className="mt-0.5 text-sm text-steel">Divisi tanpa kepala, atau pengaju adalah kepala.</p>
          <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
            {menunggu.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
                  <p className="text-xs text-steel">{p.tanggal_kerja} · {p.shift_lama_kode} → {p.shift_baru_kode}</p>
                </div>
                <Button size="sm" onClick={() => setIdPutus(p.id)}>
                  Periksa
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:items-end">
        <Label>
          Tgl kerja dari
          <Input type="date" value={tglDari} onChange={(e) => atur(setTglDari)(e.target.value)} />
        </Label>
        <Label>
          Tgl kerja sampai
          <Input type="date" value={tglSampai} onChange={(e) => atur(setTglSampai)(e.target.value)} />
        </Label>
        <Label>
          Diubah pada
          <Input type="date" value={diubahPada} onChange={(e) => atur(setDiubahPada)(e.target.value)} />
        </Label>
        <Pilih
          label="Sumber"
          nilai={sumber}
          ubah={atur(setSumber)}
          opsi={[
            { kunci: '', label: 'Semua sumber' },
            { kunci: 'UBAH_SHIFT', label: 'Ubah shift' },
            { kunci: 'PENGAJUAN', label: 'Pengajuan' },
            { kunci: 'EDIT_MANUAL', label: 'Edit manual' },
            { kunci: 'SISTEM', label: 'Sistem' },
          ]}
        />
        <Label className="max-md:col-span-2">
          Divisi
          <NativeSelect value={divisi} onChange={(e) => atur(setDivisi)(e.target.value)}>
            <option value="">Semua divisi</option>
            {(Array.isArray(divisiDaftar.data) ? divisiDaftar.data : []).map((d) => (
              <option key={d.kode} value={d.kode}>{d.nama}</option>
            ))}
          </NativeSelect>
        </Label>
        <div className="max-md:col-span-2">
          <PilihPengguna label="Kru" nilai={user} ubah={(v) => { setUser(v); setHalaman(1); }} semuaLabel="Semua kru" />
        </div>
        <Label className="max-md:col-span-2">
          Cari nama atau aktor
          <Input value={cari} onChange={(e) => atur(setCari)(e.target.value)} placeholder="Ketik nama" type="search" />
        </Label>
      </div>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat riwayat.') : ''}
          cobaLagi={() => void daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : data.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada perubahan roster yang tercatat.</p>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {data.map((e) => (
              <li key={e.id} className={cardVariants()}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{e.nama}</p>
                    <p className="mt-0.5 text-xs text-steel">{e.tanggal_kerja}{e.divisi_nama ? ` · ${e.divisi_nama}` : ''}</p>
                  </div>
                  <Badge variant={e.sumber === 'EDIT_MANUAL' ? 'info' : e.sumber === 'PENGAJUAN' ? 'tunggu' : 'netral'}>
                    {SUMBER_LABEL[e.sumber] ?? e.sumber}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-steel">{selTeks(e.sel_lama)} → {selTeks(e.sel_baru)}</p>
                <p className="mt-1 text-xs text-steel">{e.aktor} · {new Date(e.waktu).toLocaleString('id-ID')}</p>
                <p className="mt-1 text-xs text-steel">
                  {e.diputus_oleh ? `Diputus ${e.diputus_oleh} · ` : ''}
                  {e.ref_pengajuan_id ? `Ref ${e.ref_pengajuan_id.slice(-6)} · ` : ''}
                  {e.catatan ?? ''}
                </p>
              </li>
            ))}
          </ul>
          <ul className="hidden flex-col gap-2 md:flex">
            {data.map((e) => (
              <li key={e.id} className={cardVariants()}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {e.nama} <span className="font-normal text-steel">· {e.tanggal_kerja}{e.divisi_nama ? ` · ${e.divisi_nama}` : ''}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-steel">
                      {selTeks(e.sel_lama)} → {selTeks(e.sel_baru)}
                    </p>
                  </div>
                  <Badge variant={e.sumber === 'EDIT_MANUAL' ? 'info' : e.sumber === 'PENGAJUAN' ? 'tunggu' : 'netral'}>
                    {SUMBER_LABEL[e.sumber] ?? e.sumber}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-steel">
                  {e.aktor} · {new Date(e.waktu).toLocaleString('id-ID')}
                  {e.diputus_oleh ? ` · diputus ${e.diputus_oleh}` : ''}
                  {e.ref_pengajuan_id ? ` · ref ${e.ref_pengajuan_id.slice(-6)}` : ''}
                  {e.catatan ? ` · ${e.catatan}` : ''}
                </p>
              </li>
            ))}
          </ul>
          <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm text-steel">
            <p role="status">Total {meta?.total ?? 0} event</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setHalaman((h) => Math.max(1, h - 1))} disabled={halaman <= 1}>
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHalaman((h) => h + 1)}
                disabled={meta != null && halaman * meta.per_page >= meta.total}
              >
                Berikutnya
              </Button>
            </div>
          </nav>
        </>
      )}

      <LembarPutusanUbah id={idPutus} pemeriksa="kelola" tutup={() => setIdPutus(null)} segarkan={() => void daftar.refetch()} />
    </div>
  );
}
