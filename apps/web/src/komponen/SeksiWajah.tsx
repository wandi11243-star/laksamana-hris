import { useState } from 'react';
import { pesanError, type CekLogItem, type FaceRow } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { DialogFoto } from './DialogFoto';
import { ApiError, klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { pratinjauTerlindungi } from '../lib/unduh';
import { StatusAsync } from './StatusAsync';

function formatWaktu(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(ms);
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// Face section inside the employee detail (Wajah page dissolved here):
// enrolment state, photo check, recent check scores, reset to force
// re-enrolment. Reads /hris/faces once and picks this person's row, so
// the section works wherever the employee detail renders.
export function SeksiWajah({ userId, nama }: { userId: string; nama: string }) {
  const daftar = useQueryAman(['kelola-wajah'], () => klien.get<FaceRow[]>('/hris/faces'));
  const [salah, setSalah] = useState('');
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  const [logBuka, setLogBuka] = useState(false);
  const log = useQueryAman(['kelola-wajah-log', userId], () => klien.get<CekLogItem[]>(`/hris/faces/${encodeURIComponent(userId)}/cek?limit=10`), {
    enabled: logBuka,
  });

  const w = (daftar.data ?? []).find((r: FaceRow) => r.user_id === userId);
  const memuat = daftar.isPending;
  const gagal = daftar.isError;

  const lihatFoto = async () => {
    if (!w) return;
    setSalah('');
    try {
      const url = await pratinjauTerlindungi(`/hris/faces/${encodeURIComponent(w.user_id)}/photo`);
      setFoto({ url, nama: w.nama });
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dimuat.');
    }
  };

  const reset = async () => {
    if (!w) return;
    setSalah('');
    try {
      await klien.del(`/hris/faces/${encodeURIComponent(w.user_id)}`);
      setLogBuka(false);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, (e as ApiError).message) : 'Gagal mereset wajah.');
    }
  };

  const log404 = log.error instanceof ApiError && log.error.status === 404;

  if (memuat || gagal) {
    return (
      <StatusAsync
        status={memuat ? 'memuat' : 'gagal'}
        kosong={false}
        salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat status wajah.') : ''}
        cobaLagi={() => daftar.refetch()}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
  }

  return (
    <section aria-label={`Wajah ${nama}`} className={cardVariants()}>
      <div className="flex items-center justify-between gap-2">
        <CardTitle>Wajah</CardTitle>
        {w ? (
          <div className="flex flex-wrap items-center gap-2">
            {w.jumlah_descriptor !== undefined && <Badge variant="info">{w.jumlah_descriptor} dari 3 foto</Badge>}
            {(w.gagal_cek_7h ?? 0) >= 3 && <Badge variant="tunggu">Perlu lengkapi atau reset</Badge>}
          </div>
        ) : (
          <Badge variant="netral">Belum terdaftar</Badge>
        )}
      </div>

      {w ? (
        <>
          <p className="text-xs text-steel">Model {w.model} · didaftar {w.consent_at}</p>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          <div className="flex flex-wrap gap-2">
            {w.ada_foto && (
              <Button variant="outline" onClick={() => void lihatFoto()}>
                Lihat foto
              </Button>
            )}
            <Button variant="outline" onClick={() => setLogBuka((v) => !v)} aria-expanded={logBuka}>
              {logBuka ? 'Tutup log cek' : 'Log cek'}
            </Button>
            <Button variant="bahaya" onClick={() => void reset()}>
              Reset
            </Button>
          </div>
          {logBuka && !log404 && (
            <div className="mt-1 flex flex-col gap-2">
              {log.isPending || log.isError ? (
                <StatusAsync
                  status={log.isPending ? 'memuat' : 'gagal'}
                  kosong={false}
                  salah={log.error ? pesanError((log.error as { code?: string }).code ?? '', 'Gagal memuat log cek.') : ''}
                  cobaLagi={() => log.refetch()}
                  offline={!navigator.onLine}
                >{() => null}</StatusAsync>
              ) : (log.data ?? []).length === 0 ? (
                <p role="status" className="text-sm text-steel">Belum ada cek tercatat.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-hairline-soft">
                  {(log.data ?? []).map((c: CekLogItem, i: number) => (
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
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-steel">
          {nama} belum mendaftar wajah. Daftar dari HP kru lewat menu Daftar wajah, atau reset dari sini setelah terdaftar.
        </p>
      )}

      <DialogFoto
        foto={foto}
        alt="Foto pendaftaran"
        tutup={() => {
          if (!foto) return;
          URL.revokeObjectURL(foto.url);
          setFoto(null);
        }}
      />
    </section>
  );
}
