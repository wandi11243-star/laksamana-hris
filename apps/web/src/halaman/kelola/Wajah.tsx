import { useState } from 'react';
import { pesanError, type FaceRow } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { pratinjauTerlindungi } from '../../lib/unduh';
import { StatusAsync } from '../../komponen/StatusAsync';

// HR face registry: who is enrolled (no descriptors served), photo check,
// reset to force re-enrolment.
export function Wajah() {
  const daftar = useQueryAman(['kelola-wajah'], () => klien.get<FaceRow[]>('/hris/faces'));
  const [salah, setSalah] = useState('');
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);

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
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mereset wajah.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Wajah terdaftar</h1>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat daftar wajah.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">
          Belum ada wajah terdaftar.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((w) => (
            <li key={w.user_id} className="rounded border border-garis bg-white p-3">
              <p className="text-sm font-semibold">{w.nama}</p>
              <p className="text-xs text-bisik">Model {w.model} · didaftar {w.consent_at}</p>
              <div className="mt-2 flex gap-2">
                {w.ada_foto && (
                  <button type="button" onClick={() => void lihatFoto(w)} className="min-h-11 flex-1 rounded border border-garis px-3 text-sm font-medium text-emas">
                    Lihat foto
                  </button>
                )}
                <button type="button" onClick={() => void reset(w)} className="min-h-11 flex-1 rounded border border-garis px-3 text-sm font-medium text-ditolak">
                  Reset
                </button>
              </div>
            </li>
          ))}
        </ul>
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
