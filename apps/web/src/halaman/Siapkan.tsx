import { ArrowClockwise, CheckCircle, Circle } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { cn } from '@/lib/utils';
import { klien } from '../lib/api';
import { formatMB, useDataAplikasi } from '../lib/data';
import { terkunciAbsen } from '../lib/lokasi';
import { usePasang } from '../lib/pasang';
import { useQueryAman } from '../lib/query-aman';

const TAHAP = ['Mesin pengenal', 'Model deteksi wajah', 'Model pengenal wajah'];

type StatusTahap = 'selesai' | 'berjalan' | 'menunggu';

function statusTahap(label: string, data: ReturnType<typeof useDataAplikasi>): StatusTahap {
  const daftar = (data.manifes?.berkas ?? []).filter((b) => b.label === label).map((b) => b.url);
  if (data.status === 'siap') return 'selesai';
  if (daftar.length > 0 && daftar.every((u) => data.selesaiBerkas.includes(u))) return 'selesai';
  if (data.status === 'mengunduh' && daftar.includes(data.urlAktif)) return 'berjalan';
  return 'menunggu';
}

function ikonTahap(s: StatusTahap) {
  if (s === 'selesai') return <CheckCircle size={20} weight="duotone" aria-hidden className="text-moss-dark" />;
  if (s === 'berjalan') return <ArrowClockwise size={20} weight="duotone" aria-hidden className="berputar text-ink" />;
  return <Circle size={20} weight="duotone" aria-hidden className="text-stone" />;
}

function labelTahap(s: StatusTahap): string {
  if (s === 'selesai') return 'Selesai';
  if (s === 'berjalan') return 'Mengunduh…';
  return 'Menunggu';
}

// Metered-connection hint (D4): warn on saveData or a cellular link.
function peringatanKoneksi(): string {
  const info = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }
  ).connection;
  if (!info) return '';
  if (info.saveData) return 'Mode hemat data aktif. Unduhan sekitar 24 MB tetap jalan.';
  if (info.type === 'cellular' || /^(slow-2g|2g|3g)$/.test(info.effectiveType ?? '')) {
    return 'Koneksi seluler terdeteksi. Sebaiknya pakai Wi-Fi.';
  }
  return '';
}

// First-run download screen (D1, D4, D6, D7, D10): install first on iPhone,
// then one explicit download with progress and per-stage status.
export function Siapkan() {
  const data = useDataAplikasi();
  const { standalone, bisaPasang, pasang } = usePasang();
  const [lewati, setLewati] = useState(false);
  const terkunci = terkunciAbsen();
  const navigate = useNavigate();
  const koneksi = peringatanKoneksi();

  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const tujuan = today.data ? (today.data.wajahTerdaftar ? '/' : '/daftar-wajah') : null;

  useEffect(() => {
    if (data.status === 'siap' && !data.pembaruan && tujuan) navigate(tujuan, { replace: true });
  }, [data.status, data.pembaruan, tujuan, navigate]);

  const persen = data.totalByte > 0 ? Math.min(100, Math.round((data.selesaiByte / data.totalByte) * 100)) : 0;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Unduh data</h1>
        <p className="mt-1 text-sm text-steel">
          Pengenalan wajah berjalan di server. Unduhan di bawah ini ({data.totalByte > 0 ? formatMB(data.totalByte) : 'sekitar 24 MB'})
          hanya cadangan untuk kalibrasi dan pemakaian offline.
        </p>
      </div>

      {terkunci && (
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Pasang dulu ke Layar Utama.</p>
          <p className="mt-1 text-steel">
            iPhone wajib jalan dari Layar Utama: Bagikan lalu Tambah ke Layar Utama, lalu buka lagi dari ikonnya.
            Unduhan dimulai setelah aplikasi dipasang.
          </p>
        </Card>
      )}

      {!terkunci && !standalone && bisaPasang && !lewati && (
        <Card role="status" className="text-sm">
          <p className="font-medium text-ink">Pasang aplikasi (disarankan).</p>
          <p className="mt-1 text-steel">Terpasang membuat absen lebih cepat dibuka. Unduhan bisa jalan tanpa pasang.</p>
          <div className="mt-3 flex gap-2">
            <Button onClick={() => void pasang()} className="flex-1">
              Pasang aplikasi
            </Button>
            <Button variant="outline" onClick={() => setLewati(true)} className="flex-1">
              Lewati
            </Button>
          </div>
        </Card>
      )}

      {koneksi !== '' && data.status !== 'siap' && (
        <p role="note" className="rounded-2xl bg-teal-light p-3 text-sm font-medium text-ink">
          {koneksi}
        </p>
      )}

      {data.status === 'memeriksa' && (
        <p role="status" className="text-sm text-steel">
          Memeriksa data…
        </p>
      )}

      {(data.status === 'perlu-unduh' || data.status === 'mengunduh' || data.status === 'gagal') && (
        <section aria-label="Unduhan data" className={cn(cardVariants(), 'flex flex-col gap-3')}>
          <p className="text-sm text-steel">Sebaiknya pakai Wi-Fi. Berkas yang sudah lolos tidak diunduh lagi.</p>
          {data.peringatanRuang !== '' && (
            <p role="note" className="rounded-2xl bg-surface-yellow p-3 text-sm font-medium text-ink">
              {data.peringatanRuang}
            </p>
          )}
          <div
            role="progressbar"
            aria-label="Kemajuan unduhan"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={persen}
            aria-valuetext={`${formatMB(data.selesaiByte)} dari ${formatMB(data.totalByte)}`}
            className="h-3 overflow-hidden rounded-full bg-surface"
          >
            <div className="kemajuan-isi" style={{ transform: `scaleX(${persen / 100})` }} />
          </div>
          <p aria-hidden className="text-sm font-medium text-ink">
            {formatMB(data.selesaiByte)} dari {formatMB(data.totalByte)}
          </p>
          <ol className="flex flex-col gap-2">
            {TAHAP.map((t) => {
              const s = statusTahap(t, data);
              return (
                <li key={t} className="flex items-center gap-2 text-sm">
                  {ikonTahap(s)}
                  <span className="flex-1 font-medium text-ink">{t}</span>
                  <span key={s} className="tahap-status text-steel">{labelTahap(s)}</span>
                </li>
              );
            })}
          </ol>
          {data.status === 'gagal' && (
            <p role="alert" className="galat-masuk text-sm font-medium text-coral-dark">
              {data.galat}
            </p>
          )}
          <Button
            onClick={() => void (data.status === 'gagal' ? data.periksaUlang() : data.unduh())}
            disabled={terkunci || data.status === 'mengunduh'}
            className="w-full"
          >
            {data.status === 'mengunduh' && <span aria-hidden className="spinner" />}
            {data.status === 'mengunduh' ? 'Mengunduh…' : data.status === 'gagal' ? 'Coba lagi' : 'Unduh sekarang'}
          </Button>
        </section>
      )}

      {data.status === 'siap' && (
        <Card role="status" className="text-sm">
          {data.pembaruan ? (
            <>
              <p className="font-medium text-ink">Pembaruan data tersedia.</p>
              <p className="mt-1 text-steel">
                Data lama tetap bisa dipakai. Unduh yang baru ({formatMB(data.totalByte)}), lalu data lama dihapus
                otomatis.
              </p>
              <div className="mt-3 flex gap-2">
                <Button onClick={() => void data.unduh()} className="flex-1">
                  Unduh pembaruan
                </Button>
                {tujuan && (
                  <Button asChild variant="outline" className="flex-1">
                    <Link to={tujuan}>Lanjut tanpa mengunduh</Link>
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 font-medium text-ink">
                <span className="centang-masuk">
                  <CheckCircle size={20} weight="duotone" aria-hidden className="text-moss-dark" />
                </span>
                Data siap.
              </p>
              <p className="mt-1 text-steel">Pengenalan wajah bisa dipakai tanpa koneksi.</p>
              {tujuan ? (
                <Button asChild className="mt-3 w-full">
                  <Link to={tujuan}>Lanjut</Link>
                </Button>
              ) : (
                <p className="mt-3 text-steel">Memuat…</p>
              )}
            </>
          )}
        </Card>
      )}
    </div>
  );
}
