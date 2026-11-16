import { useState } from 'react';
import {
  pesanError,
  type PersetujuanResponse,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { useToday } from '../lib/today';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { LembarBawah } from '../komponen/LembarBawah';
import { LembarPutusanKoreksi } from '../komponen/PutuskanKoreksi';
import { LembarPutusanUbah } from '../komponen/PutuskanUbahShift';
import { StatusAsync } from '../komponen/StatusAsync';
import { labelTanggalPanjang } from '../lib/tanggal-wib';

// Persetujuan tim (issue #346): kepala divisi memutus dari area kru.
// Ubah shift dan koreksi absen diputus final di sini; CUTI/PH/IZIN hanya
// langkah kepala (lanjut menunggu HRD) lewat endpoint yang sudah ada. Bukan akses /kelola.
export function Persetujuan() {
  const today = useToday();
  const daftar = useQueryAman(['persetujuan'], () => klien.get<PersetujuanResponse>('/hris/tim/persetujuan'));
  const [idUbah, setIdUbah] = useState<string | null>(null);
  const [idKoreksi, setIdKoreksi] = useState<string | null>(null);
  const [idMinta, setIdMinta] = useState<string | null>(null);

  const data = daftar.data;
  const mewakili = today.data?.mewakili ?? [];
  const koreksi = data?.koreksi ?? [];
  const kosong = data != null && data.ubah_shift.length === 0 && koreksi.length === 0 && data.pengajuan.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Persetujuan tim</h1>
        <p className="mt-1 text-sm text-steel">Hanya pengajuan yang boleh kamu putus yang tampil di sini.</p>
      </div>

      {mewakili.length > 0 && (
        <Card asChild>
          <ul aria-label="Delegasi persetujuan" className="flex flex-col gap-1 text-sm text-ink">
            {mewakili.map((m) => (
              <li key={`${m.divisi}-${m.kepala_nama}`}>
                Kamu mewakili {m.kepala_nama} ({m.divisi_nama}) sampai {labelTanggalPanjang(m.sampai)}.
              </li>
            ))}
          </ul>
        </Card>
      )}

      {today.data?.lingkup === 'sendiri' && mewakili.length === 0 && (
        <Card asChild>
          <p role="note" className="text-sm text-steel">
            Halaman ini untuk kepala divisi. Pengajuanmu sendiri diputus oleh kepalamu atau HR.
          </p>
        </Card>
      )}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat antrean.') : ''}
          cobaLagi={() => void daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : kosong ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Tidak ada yang menunggu keputusanmu.</p>
        </Card>
      ) : (
        <>
          {data != null && data.ubah_shift.length > 0 && (
            <section aria-label="Ubah shift menunggu" className="flex flex-col gap-2">
              <h2 className="text-base font-medium text-ink">Ubah shift</h2>
              <ul className="flex flex-col gap-2">
                {data.ubah_shift.map((p) => (
                  <li key={p.id} className={cardVariants()}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
                        <p className="mt-0.5 text-xs text-steel">
                          {p.tanggal_kerja} · {p.shift_lama_kode} → {p.shift_baru_kode}
                          {p.divisi ? ` · ${p.divisi.nama}` : ''}
                        </p>
                      </div>
                      <LencanaStatus status={p.status} />
                    </div>
                    <Button onClick={() => setIdUbah(p.id)} className="mt-3 w-full">
                      Periksa
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data != null && koreksi.length > 0 && (
            <section aria-label="Koreksi absen menunggu" className="flex flex-col gap-2">
              <h2 className="text-base font-medium text-ink">Koreksi absen</h2>
              <ul className="flex flex-col gap-2">
                {koreksi.map((p) => (
                  <li key={p.id} className={cardVariants()}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
                        <p className="mt-0.5 text-xs text-steel">
                          {p.tanggal_kerja} · {p.arah === 'MASUK' ? 'Masuk' : 'Pulang'} {p.jam}
                          {p.divisi ? ` · ${p.divisi.nama}` : ''}
                        </p>
                      </div>
                      <LencanaStatus status={p.status} />
                    </div>
                    <Button onClick={() => setIdKoreksi(p.id)} className="mt-3 w-full">
                      Periksa
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data != null && data.pengajuan.length > 0 && (
            <section aria-label="Pengajuan menunggu tahap kepala" className="flex flex-col gap-2">
              <h2 className="text-base font-medium text-ink">Cuti, PH, izin (tahap kepala)</h2>
              <ul className="flex flex-col gap-2">
                {data.pengajuan.map((p) => (
                  <li key={p.id} className={cardVariants()}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
                        <p className="mt-0.5 text-xs text-steel">
                          {p.jenis} · {p.tgl_mulai}{p.tgl_selesai !== p.tgl_mulai ? `–${p.tgl_selesai}` : ''}
                        </p>
                      </div>
                      <LencanaStatus status={p.status} />
                    </div>
                    <p className="mt-1 truncate text-xs text-steel">{p.alasan}</p>
                    <Button onClick={() => setIdMinta(p.id)} className="mt-3 w-full">
                      Periksa
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <LembarPutusanUbah id={idUbah} pemeriksa="tim" tutup={() => setIdUbah(null)} segarkan={() => void daftar.refetch()} />
      <LembarPutusanKoreksi id={idKoreksi} pemeriksa="tim" tutup={() => setIdKoreksi(null)} segarkan={() => void daftar.refetch()} />
      <LembarMinta
        id={idMinta}
        berubah={data?.pengajuan.find((p) => p.id === idMinta)?.berubah}
        tutup={() => setIdMinta(null)}
        segarkan={() => void daftar.refetch()}
      />
    </div>
  );
}

function LembarMinta({ id, berubah, tutup, segarkan }: { id: string | null; berubah: number | undefined; tutup: () => void; segarkan: () => void }) {
  const [salah, setSalah] = useState('');
  const [nota, setNota] = useState('');
  const [sibuk, setSibuk] = useState(false);

  async function putuskan(keputusan: 'DISETUJUI' | 'DITOLAK') {
    if (!id || sibuk) return;
    if (keputusan === 'DITOLAK' && nota.trim() === '') {
      setSalah('Penolakan wajib disertai nota.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/requests/${id}/decision`, {
        status: keputusan,
        ...(nota.trim() === '' ? {} : { nota: nota.trim() }),
        ...(berubah === undefined ? {} : { berubah }),
      });
      tutup();
      segarkan();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan keputusan.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <LembarBawah sisi="kanan" terbuka={id !== null} tutup={tutup} judul="Putuskan tahap kepala">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-steel">
          Keputusan ini hanya langkah kepala divisi. Cuti, PH, dan IZIN yang disetujui lanjut menunggu HRD.
        </p>
        <Label>
          Nota (wajib bila menolak)
          <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
        </Label>
        {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        <div className="flex gap-2">
          <Button onClick={() => void putuskan('DISETUJUI')} disabled={sibuk} className="flex-1">
            {sibuk ? 'Memproses…' : 'Teruskan'}
          </Button>
          <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk} className="flex-1">
            Tolak
          </Button>
        </div>
      </div>
    </LembarBawah>
  );
}
