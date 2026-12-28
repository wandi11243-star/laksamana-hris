import { useState } from 'react';
import { Link } from 'react-router';
import { SlidersHorizontal } from '@phosphor-icons/react';
import type { BufferRekrutmen } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { cardVariants, CardTitle } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { InputUang } from '@/komponen/ui/isian-uang';
import { cn } from '@/lib/utils';
import { HpKandidat } from '../../komponen/HpKandidat';
import { LembarBawah } from '../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { inisial } from './PapanLamaran';

type Kelompok = BufferRekrutmen['kelompok'][number];
type Kandidat = Kelompok['kandidat'][number];
type Stok = NonNullable<BufferRekrutmen['stok']>[number];

function tanggal(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(`${iso}T00:00:00`),
  );
}

function BatangStok({ siap, target }: { siap: number; target: number }) {
  const penuh = target > 0 && siap >= target;
  return (
    <div
      role="progressbar"
      aria-label="Stok terhadap target"
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={Math.min(siap, target)}
      className="h-2 w-full overflow-hidden rounded-full bg-surface"
    >
      <div
        className={cn('h-full rounded-full', penuh ? 'bg-moss-dark' : 'bg-gold-bright')}
        style={{ width: `${target > 0 ? Math.min(100, (siap / target) * 100) : 0}%` }}
      />
    </div>
  );
}

function BarisKandidat({ k, posisi }: { k: Kandidat; posisi: string }) {
  return (
    <li className="flex items-start gap-3 border-t border-hairline-soft py-3 first:border-t-0">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-gold-soft text-xs font-bold text-gold-deep"
      >
        {inisial(k.nama)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
          {k.nama}
          {k.kesimpulan === 'LANJUT' && <Badge variant="sukses">Disarankan pewawancara</Badge>}
          {k.kesimpulan === 'PERTIMBANGKAN' && <Badge variant="tunggu">Perlu dipertimbangkan</Badge>}
          <Badge variant="netral">{k.alasan === 'MUNDUR' ? 'Mundur sendiri' : k.alasan === 'DISIMPAN' ? 'Disimpan HR' : 'Kuota penuh'}</Badge>
        </p>
        <p className="mt-0.5 text-xs text-steel">
          {[posisi, k.domisili].filter(Boolean).join(' · ')}{' '}
          <HpKandidat id={k.id} nama={k.nama} samar={k.hp_samar} />
        </p>
        {k.tag.length > 0 && (
          <ul className="mt-1.5 flex flex-wrap gap-1">
            {k.tag.map((t) => (
              <li key={t}>
                <Badge variant="netral">{t}</Badge>
              </li>
            ))}
          </ul>
        )}
        {k.hapus_setelah && (
          <p className="mt-1 text-xs text-steel">Datanya disimpan sampai {tanggal(k.hapus_setelah)}.</p>
        )}
      </div>
      <Button asChild variant="outline" size="sm">
        <Link
          aria-label={`Tarik ${k.nama} ke lowongan`}
          to={`/kelola/rekrutmen/arsip?tampil=semua&kandidat=${k.id}`}
        >
          Tarik
        </Link>
      </Button>
    </li>
  );
}

/** One editable row of the target sheet; a blank name row adds a position. */
interface BarisTarget {
  posisi: string;
  target: number | null;
  baru?: boolean;
}

function LembarTarget({
  stok,
  tutup,
  tersimpan,
}: {
  stok: Stok[];
  tutup: () => void;
  tersimpan: () => Promise<unknown>;
}) {
  const [baris, setBaris] = useState<BarisTarget[]>(() => stok.map((s) => ({ posisi: s.posisi, target: s.target })));
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');

  const ubah = (i: number, bagian: Partial<BarisTarget>) =>
    setBaris((lama) => lama.map((b, j) => (j === i ? { ...b, ...bagian } : b)));

  const simpan = async () => {
    setSibuk(true);
    setSalah('');
    try {
      const target: Record<string, number> = {};
      for (const b of baris) {
        const nama = b.posisi.trim();
        if (nama !== '' && (b.target ?? 0) > 0) target[nama] = b.target ?? 0;
      }
      await klien.put('/hris/settings', { data: { rekrutmenTargetBuffer: target } });
      await tersimpan();
      tutup();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Target belum tersimpan. Muat ulang lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-steel">
        Berapa kandidat siap dipanggil yang ingin disimpan untuk tiap jabatan. Kosongkan atau isi 0 untuk
        tidak memakai target. Hanya Admin Modul HRIS yang bisa menyimpan.
      </p>
      <ul className="flex flex-col gap-2">
        {baris.map((b, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-3">
            {b.baru ? (
              <Input
                aria-label={`Nama jabatan baru ${i + 1}`}
                placeholder="Nama jabatan"
                value={b.posisi}
                onChange={(e) => ubah(i, { posisi: e.target.value })}
              />
            ) : (
              <span className="truncate text-sm font-medium text-ink">{b.posisi}</span>
            )}
            <InputUang
              aria-label={`Target ${b.posisi || `jabatan baru ${i + 1}`}`}
              className="text-right"
              placeholder="0"
              value={b.target}
              onValueChange={(n) => ubah(i, { target: n })}
            />
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        onClick={() => setBaris((lama) => [...lama, { posisi: '', target: null, baru: true }])}
      >
        Tambah jabatan
      </Button>
      {salah && (
        <p role="alert" className="text-sm text-coral-dark">
          {salah}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={tutup} disabled={sibuk}>
          Batal
        </Button>
        <Button onClick={() => void simpan()} memproses={sibuk}>
          Simpan target
        </Button>
      </div>
    </div>
  );
}

/** Candidates worth calling again, with ready stock against a target per position. */
export function BufferKaryawan() {
  const data = useQueryAman(['kelola-rekrutmen-buffer'], () =>
    klien.get<BufferRekrutmen>('/hris/rekrutmen/buffer'),
  );
  const [posisi, setPosisi] = useState('');
  const [atur, setAtur] = useState(false);

  if (data.isPending)
    return (
      <p role="status" className="text-sm text-steel">
        Memuat buffer karyawan…
      </p>
    );
  if (data.isError || !data.data)
    return (
      <p role="alert" className="text-sm text-coral-dark">
        Buffer karyawan belum bisa dimuat. Muat ulang halaman ini.
      </p>
    );

  const { kelompok, total } = data.data;
  const stok = data.data.stok ?? [];
  const berTarget = stok.filter((s) => s.target > 0);
  const kurang = data.data.di_bawah_target ?? berTarget.filter((s) => s.siap < s.target).length;
  const tampil = posisi ? kelompok.filter((g) => g.posisi === posisi) : kelompok;
  const jumlahTampil = tampil.reduce((n, g) => n + g.kandidat.length, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-steel">
          <strong className="text-ink">{total}</strong> kandidat siap dipanggil
        </p>
        <Button variant="outline" size="sm" onClick={() => setAtur(true)}>
          <SlidersHorizontal aria-hidden size={16} />
          Atur target stok
        </Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className={`${cardVariants()} flex flex-col gap-3`} aria-labelledby="stok-judul">
          <div>
            <CardTitle id="stok-judul">Stok per jabatan</CardTitle>
            <p className="text-sm text-steel">
              {berTarget.length === 0
                ? 'Belum ada target stok. Pakai "Atur target stok" untuk menentukannya.'
                : `${kurang} dari ${berTarget.length} jabatan masih di bawah target stok.`}
            </p>
          </div>
          {stok.length === 0 ? (
            <p className="text-sm text-steel">Belum ada jabatan di buffer.</p>
          ) : (
            <ul className="flex flex-col">
              <li
                aria-hidden
                className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_2.5rem_3rem] gap-3 border-b border-hairline px-1 pb-2 text-xs font-semibold text-steel"
              >
                <span>Jabatan</span>
                <span>Stok</span>
                <span className="text-right">Siap</span>
                <span className="text-right">Target</span>
              </li>
              {stok.map((s) => (
                <li key={s.posisi} className="border-b border-hairline-soft last:border-0">
                  <button
                    type="button"
                    aria-pressed={posisi === s.posisi}
                    onClick={() => setPosisi(posisi === s.posisi ? '' : s.posisi)}
                    className={cn(
                      'grid w-full cursor-pointer grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_2.5rem_3rem] items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-surface',
                      posisi === s.posisi && 'bg-gold-soft',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">{s.posisi}</span>
                      {s.dibutuhkan && <span className="block text-xs text-steel">sedang dibutuhkan</span>}
                    </span>
                    <BatangStok siap={s.siap} target={s.target} />
                    <span className="text-right text-sm font-semibold tabular-nums text-ink">{s.siap}</span>
                    <span className="text-right text-sm tabular-nums text-steel">{s.target > 0 ? s.target : '—'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${cardVariants()} flex flex-col gap-1`} aria-labelledby="kandidat-judul">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle id="kandidat-judul">
              {posisi ? `${posisi} (${jumlahTampil})` : `Semua kandidat buffer (${jumlahTampil})`}
            </CardTitle>
            {posisi && (
              <Button variant="ghost" size="sm" onClick={() => setPosisi('')}>
                Tampilkan semua
              </Button>
            )}
          </div>
          <p className="text-xs text-steel">
            Isinya kandidat tanpa lamaran berjalan yang lamaran terakhirnya ditolak karena kuota penuh, atau yang
            mundur sendiri. Yang ditolak karena tidak sesuai tidak masuk.
          </p>
          {tampil.length === 0 ? (
            <div className="mt-2">
              <p className="text-sm font-semibold text-ink">Belum ada kandidat di buffer</p>
              <p className="mt-1 text-sm text-steel">
                Kandidat muncul di sini saat lowongan ditutup dan mereka belum sempat diterima.
              </p>
            </div>
          ) : (
            <ul>
              {tampil.flatMap((g) => g.kandidat.map((k) => <BarisKandidat key={k.id} k={k} posisi={g.posisi} />))}
            </ul>
          )}
        </section>
      </div>

      <LembarBawah pusat ukuran="ringkas" terbuka={atur} tutup={() => setAtur(false)} judul="Atur target stok" sibuk={false}>
        {atur && <LembarTarget stok={stok} tutup={() => setAtur(false)} tersimpan={() => data.refetch()} />}
      </LembarBawah>
    </div>
  );
}
