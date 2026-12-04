import { useState } from 'react';
import { Plus } from '@phosphor-icons/react';
import { pesanError, type Divisi } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien } from '../../../lib/api';
import { hitungDwPerDivisi, useDw } from '../../../lib/dw';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { StatusAsync } from '../../../komponen/StatusAsync';
import type { PropsDaftarDivisi } from './kontrak';
import { tintDivisi } from './warna';


export function DaftarDivisi({ terpilih, pilih, berubah }: PropsDaftarDivisi) {
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-divisi-ringkas'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  // DW are not part of the chart; they only add a count beside the members.
  // No DW access (or a failed DW read) leaves the list exactly as before.
  const dw = useDw();
  const dwPerDivisi = hitungDwPerDivisi(dw.data?.pekerja ?? [], daftar.data ?? []);
  const [nonaktifTerbuka, setNonaktifTerbuka] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('kantor');
  const [urutan, setUrutan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const kotor = nama.trim() !== '' || jenis !== 'kantor' || urutan.trim() !== '';
  const tutupAsli = () => {
    setTerbuka(false);
    setSalah('');
  };
  const cegah = useTanyaBuang(terbuka, kotor, sibuk, tutupAsli);
  const mulai = () => {
    setNama('');
    setJenis('kantor');
    setUrutan('');
    setSalah('');
    setTerbuka(true);
  };
  const simpan = async () => {
    if (!nama.trim()) {
      setSalah('Isi nama divisi.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/hris/kelola/divisi', {
        nama: nama.trim(),
        jenis,
        ...(urutan.trim() ? { urutan: Number(urutan) } : {}),
      });
      tutupAsli();
      void daftar.refetch();
      berubah();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menambah divisi.');
    } finally {
      setSibuk(false);
    }
  };
  const baris = daftar.data ?? [];
  const aktif = baris.filter((d) => d.aktif && d.anggota > 0);
  const kosong = baris.filter((d) => d.aktif && d.anggota === 0);
  const inisialDivisi = (teks: string) => {
    const bagian = teks.trim().split(/\s+/);
    return (bagian.length > 1 ? bagian.map((x) => x[0]).join('') : bagian[0]?.slice(0, 2) ?? '').slice(0, 2).toUpperCase();
  };
  const nonaktif = baris.filter((d) => !d.aktif);
  return (
    <section aria-labelledby="judul-daftar-divisi" className="border-b border-hairline pb-3">
      <div className="flex min-h-11 items-center justify-between gap-2 px-3">
        <h2 id="judul-daftar-divisi" className="text-ink text-lg font-bold lg:text-xl">
          Divisi
        </h2>
        {bolehTulis && (
          <Button variant="ghost" size="icon" aria-label="Tambah divisi" onClick={mulai}>
            <Plus size={20} weight="bold" />
          </Button>
        )}
      </div>
      {daftar.isPending || daftar.isError || today.isError ? (
        <StatusAsync
          status={daftar.isPending || today.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={pesanError((daftar.error as { code?: string } | null)?.code ?? '', 'Gagal memuat divisi.')}
          cobaLagi={() => {
            void daftar.refetch();
          }}
          offline={!navigator.onLine}
        >
          {() => null}
        </StatusAsync>
      ) : baris.length === 0 ? (
        <p role="status" className="px-3 py-3 text-sm text-steel">
          Belum ada divisi.
        </p>
      ) : (
        <>
          <ul className="space-y-1">
            {aktif.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  aria-pressed={terpilih === d.id}
                  onClick={() => pilih(terpilih === d.id ? null : d.id)}
                  className={
                    'flex min-h-[52px] w-full items-center gap-3 rounded-lg px-3 text-left ' +
                    'transition-colors focus-visible:outline focus-visible:outline-2 ' +
                    'focus-visible:outline-gold-deep ' +
                    (terpilih === d.id ? 'bg-yellow-light ring-1 ring-yellow-deep' : 'hover:bg-surface')
                  }
                >
                  <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xs font-semibold text-ink ${tintDivisi(d.nama, d.id)}`}>{inisialDivisi(d.nama)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{d.nama}</span>
                    <span className="block truncate text-xs text-steel">
                      {d.kepala.length > 1 ? `${d.kepala[0]?.nama} +${d.kepala.length - 1}` : d.kepala[0]?.nama || 'Belum ada kepala'}
                    </span>
                  </span>
                  <span className="text-sm font-semibold text-ink">
                    {d.anggota}
                    {dwPerDivisi.has(d.id) && <span className="font-normal text-steel"> + {dwPerDivisi.get(d.id)} DW</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {kosong.length > 0 && (
            <div className="mt-3 border-t border-hairline pt-2">
              <h3 className="px-3 pb-1 text-xs font-medium text-steel">Belum ada anggota</h3>
              <ul className="space-y-1">
                {kosong.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      aria-pressed={terpilih === d.id}
                      onClick={() => pilih(terpilih === d.id ? null : d.id)}
                      className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm text-steel hover:bg-surface"
                    >
                      <span>{d.nama}</span>
                      <span>0{dwPerDivisi.has(d.id) && ` + ${dwPerDivisi.get(d.id)} DW`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {nonaktif.length > 0 && (
            <div className="mt-2 px-3">
              <button
                type="button"
                aria-expanded={nonaktifTerbuka}
                onClick={() => setNonaktifTerbuka(!nonaktifTerbuka)}
                className={
                  'flex min-h-11 w-full items-center justify-between text-sm font-medium ' +
                  'text-steel focus-visible:outline focus-visible:outline-2 ' +
                  'focus-visible:outline-gold-deep'
                }
              >
                {'Nonaktif '}
                <span>{nonaktifTerbuka ? '−' : '+'}</span>
              </button>
              {nonaktifTerbuka && (
                <ul className="space-y-1">
                  {nonaktif.map((d) => (
                    <li key={d.id}>
                      <button
                        type="button"
                        aria-pressed={terpilih === d.id}
                        onClick={() => pilih(terpilih === d.id ? null : d.id)}
                        className={
                          'flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left ' +
                          'text-sm text-steel hover:bg-surface focus-visible:outline ' +
                          'focus-visible:outline-2 focus-visible:outline-gold-deep'
                        }
                      >
                        <span>{d.nama}</span>
                        <span>{d.anggota}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={terbuka}
        tutup={cegah.mintaTutup}
        judul="Tambah divisi"
      >
        <div className="flex flex-col gap-3">
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} />
          </Label>
          <Label>
            Jenis
            <NativeSelect value={jenis} onChange={(e) => setJenis(e.target.value)}>
              <option value="kantor">Kantor</option>
              <option value="shift">Shift</option>
            </NativeSelect>
          </Label>
          <Label>
            Urutan (angka, opsional)
            <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
          </Label>
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpan()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : 'Simpan divisi'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>
    </section>
  );
}
