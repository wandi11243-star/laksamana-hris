import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Briefcase,
  CalendarDots,
  ChartBar,
  CheckCircle,
  Clock,
  Gear,
  Info,
  Lightbulb,
  List,
  MagnifyingGlass,
  Money,
  Printer,
  RocketLaunch,
  SignIn,
  UsersThree,
  Warning,
  X,
} from '@phosphor-icons/react';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { useAuth } from '../../lib/auth';
import { adalahDw } from '../../lib/akun-dw';
import { TataLetakKru } from '../../komponen/TataLetakKru';
import { useToday } from '../../lib/today';
import { panduanUntuk } from './akses';
import { LembarBawah } from '../../komponen/LembarBawah';
import { DiagramAlur } from './DiagramAlur';
import { GaleriGambar } from './GambarPanduan';
import { cariPanduan, cocokPeran, DAFTAR_BAB, LABEL_PERAN, PILIHAN_PERAN } from './data';
import type { BabPanduan, CatatanPanduan, FilterPeran, PeranPanduan, SeksiPanduan, TintaPanduan } from './tipe';
import './panduan.css';

const TINTA_IKON: Record<TintaPanduan, string> = {
  kuning: 'bg-gold-soft text-gold-deep',
  teal: 'bg-teal-light text-moss-dark',
  coral: 'bg-coral-light text-coral-dark',
  rose: 'bg-rose-light text-ink',
  sky: 'bg-sky-light text-blue-pressed',
  lilac: 'bg-lilac-light text-blue-pressed',
};

const TINTA_HERO: Record<TintaPanduan, string> = {
  kuning: 'bg-yellow-light border-gold/50',
  teal: 'bg-teal-light/60 border-brand-teal/30',
  coral: 'bg-coral-light/45 border-brand-coral/50',
  rose: 'bg-rose-light/65 border-brand-rose',
  sky: 'bg-sky-light/60 border-gold-deep/20',
  lilac: 'bg-lilac-light/60 border-gold-deep/20',
};

function IkonBab({ nama, size = 20 }: { nama: BabPanduan['ikon']; size?: number }) {
  switch (nama) {
    case 'rocket':
      return <RocketLaunch size={size} weight="duotone" aria-hidden />;
    case 'clock':
      return <Clock size={size} weight="duotone" aria-hidden />;
    case 'calendar':
      return <CalendarDots size={size} weight="duotone" aria-hidden />;
    case 'check':
      return <CheckCircle size={size} weight="duotone" aria-hidden />;
    case 'users':
      return <UsersThree size={size} weight="duotone" aria-hidden />;
    case 'briefcase':
      return <Briefcase size={size} weight="duotone" aria-hidden />;
    case 'money':
      return <Money size={size} weight="duotone" aria-hidden />;
    case 'chart':
      return <ChartBar size={size} weight="duotone" aria-hidden />;
    case 'gear':
      return <Gear size={size} weight="duotone" aria-hidden />;
  }
}

function KartuCatatan({ catatan }: { catatan: CatatanPanduan }) {
  const gaya =
    catatan.jenis === 'peringatan'
      ? { box: 'border-coral-dark/25 bg-coral-light/30 text-coral-dark', Ikon: Warning }
      : catatan.jenis === 'penting'
        ? { box: 'border-yellow-dark/25 bg-surface-yellow text-ink', Ikon: Info }
        : { box: 'border-moss-dark/25 bg-teal-light/45 text-ink', Ikon: Lightbulb };

  return (
    <div className={`panduan-hindari-potong flex gap-3 rounded-2xl border p-4 ${gaya.box}`}>
      <gaya.Ikon size={20} weight="duotone" className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{catatan.judul}</p>
        <p className="mt-1 text-sm leading-relaxed opacity-90">{catatan.isi}</p>
      </div>
    </div>
  );
}

function BlokSeksi({ seksi }: { seksi: SeksiPanduan }) {
  return (
    <section
      id={seksi.id}
      aria-labelledby={`judul-${seksi.id}`}
      className="scroll-mt-24 flex flex-col gap-4 rounded-panel border border-hairline-soft bg-canvas shadow-panel p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {seksi.peran.map((p) => (
            <Badge key={p} variant={p === 'hr' ? 'info' : p === 'dw' ? 'tunggu' : p === 'kepala' ? 'sukses' : 'netral'}>
              {LABEL_PERAN[p]}
            </Badge>
          ))}
        </div>
        <h2 id={`judul-${seksi.id}`} className="text-ink text-lg font-bold lg:text-xl">
          {seksi.judul}
        </h2>
        <p className="text-sm leading-relaxed text-slate">{seksi.ringkas}</p>
        {seksi.rute && seksi.rute.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-steel">
            <span>Lokasi layar:</span>
            {seksi.rute.map((r) => (
              <code
                key={r}
                className="rounded-md border border-hairline-soft bg-surface px-1.5 py-0.5 font-mono text-[12.5px] text-ink"
              >
                {r}
              </code>
            ))}
          </div>
        )}
      </div>

      {seksi.paragraf && seksi.paragraf.length > 0 && (
        <div className="flex flex-col gap-2.5 text-sm leading-relaxed text-ink">
          {seksi.paragraf.map((p, idx) => (
            <p key={idx}>{p}</p>
          ))}
        </div>
      )}

      {seksi.alur && <DiagramAlur alur={seksi.alur} />}

      {seksi.langkah && seksi.langkah.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-ink">Langkah penggunaan</h3>
          <ol className="flex flex-col gap-2">
            {seksi.langkah.map((step, i) => (
              <li key={i} className="flex items-start gap-3 rounded-xl bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink">
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {seksi.tabel && (
        <div className="panduan-hindari-potong flex flex-col gap-2">
          {seksi.tabel.judul && <h3 className="text-sm font-semibold text-ink">{seksi.tabel.judul}</h3>}
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-hairline bg-surface">
                  {seksi.tabel.kolom.map((k) => (
                    <th key={k} className="px-3.5 py-2.5 text-xs font-semibold text-slate">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft bg-canvas">
                {seksi.tabel.baris.map((baris, rIdx) => (
                  <tr key={rIdx}>
                    {baris.map((sel, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-3.5 py-2.5 align-top leading-relaxed ${
                          cIdx === 0 ? 'font-medium text-ink whitespace-nowrap' : 'text-slate'
                        }`}
                      >
                        {sel}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {seksi.gambar && seksi.gambar.length > 0 && <GaleriGambar gambar={seksi.gambar} />}

      {seksi.catatan && seksi.catatan.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {seksi.catatan.map((c, idx) => (
            <KartuCatatan key={idx} catatan={c} />
          ))}
        </div>
      )}

      {seksi.faq && seksi.faq.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {seksi.faq.map((item, idx) => (
            <details
              key={idx}
              open={idx < 3}
              className="panduan-hindari-potong group rounded-xl border border-hairline bg-surface open:bg-canvas"
            >
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-ink flex items-center justify-between gap-2">
                <span>{item.tanya}</span>
                <span className="text-xs font-medium text-steel group-open:hidden">Buka</span>
                <span className="hidden text-xs font-medium text-steel group-open:inline">Tutup</span>
              </summary>
              <div className="border-t border-hairline-soft px-4 py-3 text-sm leading-relaxed text-slate">
                {item.jawab}
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

function DaftarBabSidebar({
  daftar,
  slugAktif,
  tutup,
}: {
  daftar: BabPanduan[];
  slugAktif?: string;
  tutup?: () => void;
}) {
  return (
    <nav aria-label="Daftar bab panduan" className="flex flex-col gap-1">
      <Link
        to="/panduan"
        onClick={tutup}
        className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium no-underline transition-colors ${
          !slugAktif ? 'bg-primary text-on-primary' : 'text-ink hover:bg-surface'
        }`}
      >
        <BookOpenText size={18} weight="duotone" aria-hidden />
        <span>Ringkasan &amp; Peta Bab</span>
      </Link>
      <div className="my-1 border-t border-hairline-soft" />
      {daftar.map((b) => {
        const aktif = b.slug === slugAktif;
        return (
          <Link
            key={b.slug}
            to={`/panduan/${b.slug}`}
            onClick={tutup}
            aria-current={aktif ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm no-underline transition-colors ${
              aktif ? 'bg-gold-soft font-semibold text-gold-deep' : 'text-slate hover:bg-surface hover:text-ink'
            }`}
          >
            <span
              className={`grid size-6 shrink-0 place-items-center rounded-lg text-xs font-semibold ${
                aktif ? 'bg-primary text-on-primary' : 'bg-surface text-steel'
              }`}
            >
              {b.nomor}
            </span>
            <span className="truncate">{b.judulPendek}</span>
          </Link>
        );
      })}
    </nav>
  );
}

// HRIS User Guide (/panduan and /panduan/:bab). Without a login it shows
// everything and makes no backend request, so links can be shared via chat.
// Signed in, it keeps to the pages that account can actually open.
export function Panduan() {
  const { sesi } = useAuth();
  return sesi ? <PanduanAkun /> : <IsiPanduan daftar={DAFTAR_BAB} peranSaya={null} />;
}

function PanduanAkun() {
  const today = useToday();
  if (today.isPending) return <p role="status" className="p-6 text-sm text-steel">Memuat panduan sesuai akses Anda…</p>;
  // Offline or an old session: the full public guide is better than nothing.
  if (!today.data) return <IsiPanduan daftar={DAFTAR_BAB} peranSaya={null} />;
  const { daftar, peran } = panduanUntuk(DAFTAR_BAB, today.data);
  // A Pekerja Harian reads the guide inside the app shell: phone layout, bottom nav kept.
  if (adalahDw(today.data)) return <TataLetakKru><IsiPanduan daftar={daftar} peranSaya={peran} ringkas /></TataLetakKru>;
  return <IsiPanduan daftar={daftar} peranSaya={peran} />;
}

function IsiPanduan({ daftar, peranSaya, ringkas = false }: { daftar: BabPanduan[]; peranSaya: PeranPanduan[] | null; ringkas?: boolean }) {
  const { bab: slugParam } = useParams();
  const navigasi = useNavigate();
  const { sesi } = useAuth();
  const [peran, setPeran] = useState<FilterPeran>('semua');
  const [cari, setCari] = useState('');
  const [menuBuka, setMenuBuka] = useState(false);

  const babAktif = daftar.find((b) => b.slug === slugParam);
  const pilihanPeran = peranSaya === null
    ? PILIHAN_PERAN
    : peranSaya.length < 2 ? [] : PILIHAN_PERAN.filter((p) => p.kunci === 'semua' || peranSaya.includes(p.kunci));

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [slugParam]);

  const babTerfilter = useMemo(
    () => daftar.filter((b) => cocokPeran(b.peran, peran)),
    [daftar, peran],
  );

  const hasilCari = useMemo(() => cariPanduan(cari, peran, daftar), [cari, peran, daftar]);
  const sedangCari = cari.trim() !== '';

  const seksiBabAktif = useMemo(() => {
    if (!babAktif) return [];
    const cocok = babAktif.seksi.filter((s) => cocokPeran(s.peran, peran));
    return cocok.length > 0 ? cocok : babAktif.seksi;
  }, [babAktif, peran]);

  const indeksBab = babAktif ? babTerfilter.findIndex((b) => b.slug === babAktif.slug) : -1;
  const babSebelum = indeksBab > 0 ? babTerfilter[indeksBab - 1] : null;
  const babSesudah = indeksBab >= 0 && indeksBab < babTerfilter.length - 1 ? babTerfilter[indeksBab + 1] : null;

  const lompatKeSeksi = (slug: string, seksiId: string) => {
    setCari('');
    void navigasi(`/panduan/${slug}`);
    setTimeout(() => {
      document.getElementById(seksiId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  return (
    <div className={ringkas ? '-mx-4 -mt-4 bg-surface text-ink' : 'min-h-dvh bg-surface text-ink'}>
      {/* Top sticky bar */}
      <header className="panduan-no-print sticky top-0 z-30 border-b border-hairline bg-canvas/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center gap-2.5 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setMenuBuka(true)}
            aria-label="Buka daftar bab panduan"
            className={`grid size-11 shrink-0 place-items-center rounded-full border border-hairline text-ink hover:bg-surface${ringkas ? '' : ' lg:hidden'}`}
          >
            <List size={20} weight="bold" aria-hidden />
          </button>

          <Link to="/panduan" className="flex min-w-0 items-center gap-2.5 text-ink no-underline">
            <img src="/ikon-192.png" alt="" width={34} height={34} className="size-8 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight text-ink">Panduan Laksamana HRIS</p>
              <p className="hidden truncate text-xs text-steel sm:block">{peranSaya === null ? 'Akses publik · Tanpa login' : 'Sesuai akses akun Anda'}</p>
            </div>
          </Link>

          <div className={`relative ml-auto hidden w-full max-w-xs ${ringkas ? '' : 'md:block'}`}>
            <MagnifyingGlass
              size={17}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-steel"
            />
            <Input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari fitur, alur, atau kendala…"
              aria-label="Cari di seluruh panduan HRIS"
              className="min-h-10 rounded-full pl-9 pr-8 text-sm"
            />
            {sedangCari && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setCari('')}
                className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-steel hover:bg-surface"
              >
                <X size={15} weight="bold" aria-hidden />
              </button>
            )}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              aria-label="Cetak atau simpan halaman sebagai PDF"
              className={ringkas ? 'hidden' : 'hidden sm:inline-flex'}
            >
              <Printer size={17} aria-hidden />
              Cetak / PDF
            </Button>
            <Button asChild size="sm" variant="kuning">
              <Link to={sesi ? '/' : '/masuk'}>
                <SignIn size={17} aria-hidden />
                {sesi ? 'Buka aplikasi' : 'Masuk HRIS'}
              </Link>
            </Button>
          </div>
        </div>

        {/* Mobile search bar */}
        <div className={`border-t border-hairline-soft px-4 py-2${ringkas ? '' : ' md:hidden'}`}>
          <div className="relative">
            <MagnifyingGlass
              size={17}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-steel"
            />
            <Input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari fitur, lupa PIN, radius GPS, cuti…"
              aria-label="Cari di seluruh panduan HRIS"
              className="min-h-10 rounded-full pl-9 pr-8 text-sm"
            />
            {sedangCari && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setCari('')}
                className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-steel hover:bg-surface"
              >
                <X size={15} weight="bold" aria-hidden />
              </button>
            )}
          </div>
        </div>

        {/* Role filter bar */}
        {pilihanPeran.length > 0 && (
        <div className="border-t border-hairline-soft bg-surface-soft">
          <div
            role="group"
            aria-label="Saring panduan berdasarkan peran"
            className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6"
          >
            <span className="shrink-0 text-xs font-medium text-steel pr-1">Peran:</span>
            {pilihanPeran.map((p) => {
              const aktif = peran === p.kunci;
              return (
                <button
                  key={p.kunci}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => setPeran(p.kunci)}
                  className={`min-h-9 shrink-0 rounded-field px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    aktif
                      ? 'bg-primary text-on-primary'
                      : 'border border-hairline bg-canvas text-slate hover:bg-surface hover:text-ink'
                  }`}
                >
                  {peranSaya !== null && p.kunci === 'semua' ? 'Semua untuk saya' : p.label}
                </button>
              );
            })}
          </div>
        </div>
        )}
      </header>

      {/* Main layout */}
      <div className={`panduan-cetak-penuh mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:px-6${ringkas ? '' : ' lg:grid-cols-[16.5rem_minmax(0,1fr)]'}`}>
        {/* Desktop left sidebar */}
        <aside className={`panduan-no-print hidden${ringkas ? '' : ' lg:block'}`}>
          <div className="sticky top-32 flex max-h-[calc(100dvh-9rem)] flex-col gap-4 overflow-y-auto rounded-panel border border-hairline-soft bg-canvas shadow-panel p-3">
            <DaftarBabSidebar daftar={babTerfilter} slugAktif={babAktif?.slug} />
            {babAktif && !sedangCari && seksiBabAktif.length > 1 && (
              <div className="border-t border-hairline-soft pt-3">
                <p className="px-3 text-[12.5px] font-semibold uppercase tracking-wide text-steel">Di bab ini</p>
                <ul className="mt-1.5 flex flex-col gap-0.5">
                  {seksiBabAktif.map((s) => (
                    <li key={s.id}>
                      <a
                        href={`#${s.id}`}
                        className="block rounded-lg px-3 py-1.5 text-xs text-slate no-underline hover:bg-surface hover:text-ink"
                      >
                        {s.judul}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>

        {/* Main reading area */}
        <main className="min-w-0 flex flex-col gap-5">
          {sedangCari ? (
            <section aria-label="Hasil pencarian panduan" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="judul-halaman text-ink">Hasil pencarian</h1>
                  <p className="mt-1 text-base text-steel">
                    Ditemukan {hasilCari.length} bagian untuk &ldquo;{cari.trim()}&rdquo;
                    {peran !== 'semua' ? ` (peran: ${LABEL_PERAN[peran]})` : ''}.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setCari('')}>
                  Bersihkan pencarian
                </Button>
              </div>

              {hasilCari.length === 0 ? (
                <div className="rounded-panel border border-hairline-soft bg-canvas shadow-panel p-6 text-center">
                  <p className="text-base font-semibold text-ink">Tidak ditemukan bagian yang cocok.</p>
                  <p className="mt-1 text-sm text-steel">
                    Coba kata kunci yang lebih singkat seperti &ldquo;absen&rdquo;, &ldquo;cuti&rdquo;, &ldquo;PIN&rdquo;, &ldquo;DW&rdquo;, atau ganti filter peran ke &ldquo;Semua peran&rdquo;.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-3">
                  {hasilCari.map((h) => (
                    <li key={`${h.bab.slug}-${h.seksi.id}`}>
                      <button
                        type="button"
                        onClick={() => lompatKeSeksi(h.bab.slug, h.seksi.id)}
                        className="flex w-full flex-col gap-1.5 rounded-panel border border-hairline-soft bg-canvas shadow-panel p-4 text-left transition-colors hover:border-gold"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${TINTA_IKON[h.bab.tinta]}`}>
                            Bab {h.bab.nomor} · {h.bab.judulPendek}
                          </span>
                        </div>
                        <p className="text-base font-semibold text-ink">{h.seksi.judul}</p>
                        <p className="text-sm leading-relaxed text-slate line-clamp-2">{h.cuplikan}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : !babAktif ? (
            /* Landing overview: hero + 9-chapter grid */
            <>
              <section className="rounded-panel bg-gold-soft p-6 text-ink sm:p-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-on-primary">
                    {peranSaya === null ? '9 Bab Lengkap' : `${daftar.length} Bab untuk Anda`}
                  </span>
                  <span className="rounded-md bg-canvas/85 px-3 py-1 text-xs font-semibold text-ink">
                    Screenshot Asli &amp; Diagram Alur
                  </span>
                </div>
                <h1 className="mt-4 text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">
                  Panduan Lengkap Laksamana HRIS
                </h1>
                <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-charcoal sm:text-base">
                  {peranSaya === null
                    ? 'Pelajari cara pakai seluruh fitur HRIS Laksamana Muda — dari absen wajah & GPS, jadwal shift, pengajuan izin/cuti, Pekerja Harian (DW), rekrutmen, hingga penggajian bulanan. Dapat dibuka langsung lewat tautan tanpa perlu login.'
                    : 'Panduan ini hanya memuat fitur dan halaman yang bisa dibuka akun Anda.'}
                </p>
                <div className="panduan-no-print mt-5 flex flex-wrap gap-2.5">
                  <Button asChild>
                    <Link to="/panduan/mulai-cepat">
                      Mulai dari Bab 1
                      <ArrowRight size={17} aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="putih">
                    <Link to="/panduan/pengaturan-faq">Lihat FAQ &amp; Kendala Harian</Link>
                  </Button>
                </div>
              </section>

              <section aria-label="Daftar bab panduan HRIS" className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-ink text-lg font-bold lg:text-xl">
                    Pilih Bab {peran !== 'semua' ? `untuk ${LABEL_PERAN[peran]}` : peranSaya === null ? '(Semua Fitur)' : 'untuk Anda'}
                  </h2>
                  <p className="text-xs text-steel">{babTerfilter.length} bab tersedia</p>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {babTerfilter.map((b) => (
                    <Link
                      key={b.slug}
                      to={`/panduan/${b.slug}`}
                      className="group flex flex-col gap-3 rounded-panel border border-hairline-soft bg-canvas shadow-panel p-5 text-ink no-underline transition-colors hover:border-gold"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${TINTA_IKON[b.tinta]}`}>
                          <IkonBab nama={b.ikon} size={24} />
                        </span>
                        <span className="rounded-md bg-surface px-2.5 py-1 text-xs font-semibold text-steel">
                          Bab {b.nomor}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-base font-semibold tracking-tight text-ink group-hover:underline">
                          {b.judul}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-slate">{b.ringkas}</p>
                      </div>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline-soft">
                        <div className="flex flex-wrap gap-1">
                          {b.peran.map((p) => (
                            <span
                              key={p}
                              className="rounded-md bg-surface px-2 py-0.5 text-[12.5px] font-medium text-steel"
                            >
                              {LABEL_PERAN[p]}
                            </span>
                          ))}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                          Baca
                          <ArrowRight size={14} weight="bold" aria-hidden />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            </>
          ) : (
            /* Single chapter detail view */
            <>
              <div className="panduan-no-print flex flex-wrap items-center justify-between gap-2">
                <Link
                  to="/panduan"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate no-underline hover:text-ink"
                >
                  <ArrowLeft size={16} weight="bold" aria-hidden />
                  Semua bab panduan
                </Link>
                <Button variant="outline" size="sm" onClick={() => window.print()} className="sm:hidden">
                  <Printer size={16} aria-hidden />
                  Cetak / PDF
                </Button>
              </div>

              <header className={`rounded-[24px] border p-5 sm:p-6 ${TINTA_HERO[babAktif.tinta]}`}>
                <div className="flex items-center gap-3">
                  <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${TINTA_IKON[babAktif.tinta]}`}>
                    <IkonBab nama={babAktif.ikon} size={24} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate">
                      Bab {babAktif.nomor} dari {DAFTAR_BAB.length}
                    </p>
                    <h1 className="judul-halaman text-ink">{babAktif.judul}</h1>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-charcoal sm:text-base">{babAktif.ringkas}</p>
                {seksiBabAktif.length > 1 && (
                  <div className="panduan-no-print mt-4 flex flex-wrap gap-1.5">
                    {seksiBabAktif.map((s) => (
                      <a
                        key={s.id}
                        href={`#${s.id}`}
                        className="rounded-md border border-hairline bg-canvas/90 px-3 py-1 text-xs font-medium text-ink no-underline hover:bg-canvas"
                      >
                        {s.judul}
                      </a>
                    ))}
                  </div>
                )}
              </header>

              <div className="flex flex-col gap-5">
                {seksiBabAktif.map((seksi) => (
                  <BlokSeksi key={seksi.id} seksi={seksi} />
                ))}
              </div>

              {/* Prev / Next chapter footer */}
              <nav
                aria-label="Navigasi antar bab"
                className="panduan-no-print grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2"
              >
                {babSebelum ? (
                  <Link
                    to={`/panduan/${babSebelum.slug}`}
                    className="flex flex-col gap-1 rounded-panel border border-hairline-soft bg-canvas shadow-panel p-4 text-left text-ink no-underline hover:border-gold"
                  >
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-steel">
                      <ArrowLeft size={14} weight="bold" aria-hidden />
                      Bab sebelumnya
                    </span>
                    <span className="text-sm font-semibold">
                      Bab {babSebelum.nomor}. {babSebelum.judul}
                    </span>
                  </Link>
                ) : (
                  <div />
                )}
                {babSesudah && (
                  <Link
                    to={`/panduan/${babSesudah.slug}`}
                    className="flex flex-col items-end gap-1 rounded-panel border border-hairline-soft bg-canvas shadow-panel p-4 text-right text-ink no-underline hover:border-gold"
                  >
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-steel">
                      Bab selanjutnya
                      <ArrowRight size={14} weight="bold" aria-hidden />
                    </span>
                    <span className="text-sm font-semibold">
                      Bab {babSesudah.nomor}. {babSesudah.judul}
                    </span>
                  </Link>
                )}
              </nav>
            </>
          )}

          <footer className="border-t border-hairline-soft pt-4 pb-6 text-center text-xs text-steel">
            Panduan Penggunaan Laksamana HRIS · Laksamana Muda Pekanbaru
          </footer>
        </main>
      </div>

      {/* Mobile chapter drawer */}
      <LembarBawah
        sisi="kanan"
        terbuka={menuBuka}
        tutup={() => setMenuBuka(false)}
        judul="Daftar Bab Panduan"
        tutupLuar
      >
        <div className="pb-6">
          <DaftarBabSidebar daftar={babTerfilter} slugAktif={babAktif?.slug} tutup={() => setMenuBuka(false)} />
        </div>
      </LembarBawah>
    </div>
  );
}

export default Panduan;
