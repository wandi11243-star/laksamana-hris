import { useState } from 'react';
import { pesanError, type CekLogItem, type FaceRow } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { pratinjauTerlindungi } from '../../lib/unduh';
import { StatusAsync } from '../../komponen/StatusAsync';

function formatWaktu(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(ms);
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// HR face registry: who is enrolled (no descriptors served), photo check,
// recent check scores per person (W5), reset to force re-enrolment.
export function Wajah() {
  const daftar = useQueryAman(['kelola-wajah'], () => klien.get<FaceRow[]>('/hris/faces'));
  const [salah, setSalah] = useState('');
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  const [logSiapa, setLogSiapa] = useState<FaceRow | null>(null);
  const log = useQueryAman(
    ['kelola-wajah-log', logSiapa?.user_id ?? ''],
    () => klien.get<CekLogItem[]>(`/hris/faces/${logSiapa?.user_id}/cek?limit=10`),
    { enabled: logSiapa !== null },
  );

  const lihatFoto = async (w: FaceRow) => {
    setSalah('');
    try {
      const url = await pratinjauTerlindungi(`/hris/faces/${w.user_id}/photo`);
      setFoto({ url, nama: w.nama });
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dimuat.');
    }
  };

  const reset = async (w: FaceRow) => {
    setSalah('');
    try {
      await klien.del(`/hris/faces/${w.user_id}`);
      if (logSiapa?.user_id === w.user_id) setLogSiapa(null);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mereset wajah.');
    }
  };

  const bukaLog = (w: FaceRow) => {
    setSalah('');
    setLogSiapa(w);
  };

  const log404 = log.error instanceof ApiError && log.error.status === 404;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Wajah terdaftar</h1>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat daftar wajah.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="kartu text-sm text-steel">
          Belum ada wajah terdaftar.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((w) => {
            const gagal = w.gagal_cek_7h ?? 0;
            return (
              <li key={w.user_id} className="kartu">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-ink">{w.nama}</p>
                  {w.jumlah_descriptor !== undefined && (
                    <span className="lencana lencana-info">{w.jumlah_descriptor} dari 3 foto</span>
                  )}
                  {gagal >= 3 && (
                    <span className="lencana lencana-tunggu">Perlu lengkapi atau reset</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-steel">Model {w.model} · didaftar {w.consent_at}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {w.ada_foto && (
                    <button type="button" onClick={() => void lihatFoto(w)} className="btn btn-sekunder flex-1">
                      Lihat foto
                    </button>
                  )}
                  <button type="button" onClick={() => bukaLog(w)} className="btn btn-sekunder flex-1">
                    Log cek
                  </button>
                  <button type="button" onClick={() => void reset(w)} className="btn btn-sekunder flex-1 text-coral-dark">
                    Reset
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {logSiapa && !log404 && (
        <section aria-label={`Log cek ${logSiapa.nama}`} className="kartu">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-medium tracking-tight text-ink">10 cek terakhir: {logSiapa.nama}</h2>
            <button type="button" onClick={() => setLogSiapa(null)} aria-label="Tutup log cek" className="btn btn-sekunder px-4 py-2">
              Tutup
            </button>
          </div>
          {log.isPending || log.isError ? (
            <StatusAsync
              status={log.isPending ? 'memuat' : 'gagal'}
              kosong={false}
              salah={log.error ? pesanError((log.error as { code?: string }).code ?? '', 'Gagal memuat log cek.') : ''}
              cobaLagi={() => log.refetch()}
              offline={!navigator.onLine}
            >{() => null}</StatusAsync>
          ) : (log.data ?? []).length === 0 ? (
            <p role="status" className="mt-2 text-sm text-steel">Belum ada cek tercatat.</p>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
              {(log.data ?? []).map((c, i) => (
                <li key={`${c.waktu}-${i}`} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                  <span className="text-steel">{formatWaktu(c.waktu)}</span>
                  <span className="text-ink">
                    {c.skor === null || c.skor === undefined ? 'tanpa skor' : `jarak ${c.skor.toFixed(4)}`} ·{' '}
                    {c.cocok ? 'cocok' : 'gagal'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {foto && (
        <div role="dialog" aria-label={`Foto ${foto.nama}`} className="fixed inset-0 grid place-items-center bg-black/70 p-4" onClick={() => {
          URL.revokeObjectURL(foto.url);
          setFoto(null);
        }}>
          <img src={foto.url} alt={`Foto pendaftaran ${foto.nama}`} className="max-h-full max-w-full rounded" />
        </div>
      )}
    </div>
  );
}
