import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { MagnifyingGlass, UsersThree } from '@phosphor-icons/react';
import { pesanError, type NodeStruktur } from '@laksamana/api';
import { Input } from '@/komponen/ui/input';
import { StatusAsync } from '../../komponen/StatusAsync';
import { klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { sorotan } from './organisasi/bagan';
import { saringDivisi } from './pohon';
import { BaganOrganisasi } from './organisasi/BaganOrganisasi';
import { DaftarDivisi } from './organisasi/DaftarDivisi';
import { DetailDivisi } from './organisasi/DetailDivisi';
import { DetailJabatan } from './organisasi/DetailJabatan';
import { DetailOrang } from './organisasi/DetailOrang';
import { GantiAtasan, type UsulanAtasan } from './organisasi/GantiAtasan';
import { PohonStruktur } from './organisasi/PohonStruktur';
import { TanggaJabatan } from './organisasi/TanggaJabatan';
import { KUNCI, type Fokus } from './organisasi/kontrak';
import { buttonVariants } from '@/komponen/ui/button';

// Organisasi (mockups 01–05): one page for the org chart, Divisi and
// Jabatan. On wide screens the chart is a pan-and-zoom canvas in the
// middle; the left column focuses a Divisi or a Jabatan, the right panel
// shows whatever is focused. Narrow screens get the read-only tree.
export function Organisasi() {
  const qc = useQueryClient();
  const struktur = useQueryAman([...KUNCI.struktur], () => klien.get<NodeStruktur[]>('/hris/kelola/struktur'));
  const today = useToday();
  const bolehUbah = today.data?.lingkup === 'semua';
  const [fokus, setFokus] = useState<Fokus>(null);
  const [usulan, setUsulan] = useState<UsulanAtasan | null>(null);
  const [pesan, setPesan] = useState('');
  const [cari, setCari] = useState('');

  const semua = useMemo(() => struktur.data ?? [], [struktur.data]);
  const sorot = useMemo(
    () =>
      fokus?.jenis === 'divisi'
        ? sorotan(semua, { divisiId: fokus.divisiId })
        : fokus?.jenis === 'jabatan'
          ? sorotan(semua, { jabatan: fokus.nama })
          : null,
    [semua, fokus],
  );
  const orangBagan = useMemo(() => {
    if (fokus?.jenis !== 'divisi') return semua;
    const terlihat = saringDivisi(semua, String(fokus.divisiId));
    return semua.filter((n) => terlihat.has(n.user_id));
  }, [semua, fokus]);
  const hasilCari = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (q === '') return [];
    return semua.filter((n) => `${n.nama} ${n.jabatan ?? ''}`.toLowerCase().includes(q)).slice(0, 6);
  }, [semua, cari]);

  const berubah = () => {
    for (const k of Object.values(KUNCI)) void qc.invalidateQueries({ queryKey: [...k] });
  };
  const tutup = () => setFokus(null);
  const pilihOrang = (userId: string) => setFokus({ jenis: 'orang', userId });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="judul-halaman text-ink">Organisasi</h1>
          <p className="mt-1 text-base text-steel">Struktur tim, divisi, dan jabatan</p>
          {bolehUbah && (
            <Link to="/kelola/organisasi/tim-otomatis" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-2`}>
              <UsersThree size={18} aria-hidden /> Atur Tim dari jabatan
            </Link>
          )}
        </div>
        <div className="relative hidden lg:block lg:w-80">
          <MagnifyingGlass size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-steel" />
          <Input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama atau jabatan"
            aria-label="Cari nama atau jabatan di bagan"
            className="pl-9"
          />
          {cari.trim() !== '' && (
            <ul className="absolute left-0 right-0 z-20 mt-1 rounded-xl border border-hairline bg-canvas p-1 shadow-md">
              {hasilCari.length === 0 ? (
                <li role="status" className="px-3 py-2 text-sm text-steel">Tidak ada nama atau jabatan yang cocok.</li>
              ) : (
                hasilCari.map((n) => (
                  <li key={n.user_id}>
                    <button
                      type="button"
                      onClick={() => {
                        pilihOrang(n.user_id);
                        setCari('');
                      }}
                      className="baris-tekan flex min-h-11 w-full flex-col justify-center rounded-lg px-3 text-left hover:bg-surface"
                    >
                      <span className="text-sm font-medium text-ink">{n.nama}</span>
                      <span className="text-xs text-steel">{n.jabatan ?? 'Tanpa jabatan'}{n.divisi ? ` · ${n.divisi}` : ''}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      </div>

      {pesan !== '' && <p role="status" className="rounded-xl bg-teal-light p-3 text-sm font-medium text-ink">{pesan}</p>}

      {/* Narrow screens: read-only tree (mockup 05). */}
      <div className="lg:hidden">
        <PohonStruktur />
        <p className="mt-3 text-sm text-steel">Perubahan organisasi tersedia di layar lebar.</p>
      </div>

      <div className={`hidden gap-4 lg:grid ${fokus !== null ? 'lg:grid-cols-[17rem_minmax(0,1fr)_21rem]' : 'lg:grid-cols-[17rem_minmax(0,1fr)]'}`}>
        {/* The border lives on the wrapper so the bottom fade (a hint that the list scrolls) never erases it. */}
        <div className="h-[calc(100dvh-7rem)] min-h-[32rem] overflow-hidden rounded-panel border border-hairline-soft bg-canvas shadow-panel">
        <aside
          aria-label="Divisi dan jabatan"
          className="flex h-full flex-col gap-4 overflow-y-auto overscroll-contain pb-8 pt-1 [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)] [scrollbar-gutter:stable]"
        >
          <DaftarDivisi
            terpilih={fokus?.jenis === 'divisi' ? fokus.divisiId : null}
            pilih={(id) => setFokus(id === null ? null : { jenis: 'divisi', divisiId: id })}
            berubah={berubah}
          />
          <TanggaJabatan
            terpilih={fokus?.jenis === 'jabatan' ? fokus.jabatanId : null}
            pilih={(j) => setFokus(j === null ? null : { jenis: 'jabatan', jabatanId: j.id, nama: j.nama })}
            berubah={berubah}
          />
        </aside>
        </div>

        {struktur.isPending || struktur.isError ? (
          <StatusAsync
            status={struktur.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah={struktur.error ? pesanError((struktur.error as { code?: string }).code ?? '', 'Organisasi belum dapat dimuat.') : ''}
            cobaLagi={() => void struktur.refetch()}
            offline={!navigator.onLine}
          >{() => null}</StatusAsync>
        ) : semua.length === 0 ? (
          <p role="status" className="rounded-2xl border border-hairline bg-surface p-6 text-sm text-steel">
            Belum ada karyawan aktif. Tambahkan di Karyawan.
          </p>
        ) : (
          <section aria-label="Bagan struktur" className="min-w-0">
            <BaganOrganisasi
              semua={orangBagan}
              terpilih={fokus?.jenis === 'orang' ? fokus.userId : null}
              sorot={sorot}
              fokusDivisi={fokus?.jenis === 'divisi'}
              bolehUbah={bolehUbah}
              pilih={pilihOrang}
              usulAtasan={(userId, atasanId) => setUsulan({ userId, atasanId, pakaiPemilih: false })}
            />
          </section>
        )}

        {fokus !== null && (
          <aside aria-label="Detail" className="flex max-h-[max(32rem,calc(100dvh-12rem))] flex-col gap-4 overflow-y-auto overscroll-contain">
            {fokus.jenis === 'orang' && (
              <DetailOrang
                userId={fokus.userId}
                semua={semua}
                bolehUbah={bolehUbah}
                tutup={tutup}
                pilihOrang={pilihOrang}
                gantiAtasan={() => setUsulan({ userId: fokus.userId, atasanId: semua.find((n) => n.user_id === fokus.userId)?.atasan_user_id ?? null, pakaiPemilih: true })}
              />
            )}
            {fokus.jenis === 'divisi' && (
              <DetailDivisi divisiId={fokus.divisiId} tutup={tutup} berubah={berubah} pilihOrang={pilihOrang} />
            )}
            {fokus.jenis === 'jabatan' && <DetailJabatan jabatanId={fokus.jabatanId} tutup={tutup} berubah={berubah} />}
          </aside>
        )}
      </div>

      <GantiAtasan
        usulan={usulan}
        semua={semua}
        tutup={() => setUsulan(null)}
        tersimpan={(teks) => {
          setUsulan(null);
          setPesan(teks);
          berubah();
        }}
      />
    </div>
  );
}
