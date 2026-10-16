import { useState } from 'react';
import { pesanError, type JenisPengajuan, type Pengajuan, type PengajuanBody } from '@laksamana/api';
import { ApiError, klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { jepret, Kamera } from '../lib/wajah/Kamera';
import { LencanaStatus } from '../komponen/LencanaStatus';
import { StatusAsync } from '../komponen/StatusAsync';
import { StripSaldo, useSaldo } from '../komponen/StripSaldo';
import { useRef } from 'react';

const JENIS: JenisPengajuan[] = ['CUTI', 'PH', 'IZIN'];

// IZIN proof is photographed with the live camera (no file picker anywhere
// in the app): a sick note or letter is captured, JPEG 720px q0.7.
export function Pengajuan() {
  const daftar = useQueryAman(['pengajuan'], () => klien.get<Pengajuan[]>('/hris/requests'));
  const saldo = useSaldo();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [jenis, setJenis] = useState<JenisPengajuan>('IZIN');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [alasan, setAlasan] = useState('');
  const [lampiran, setLampiran] = useState<{ base64: string; nama: string } | null>(null);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [motoTerbuka, setMotoTerbuka] = useState(false);

  const kirim = async () => {
    if (dari === '' || alasan.trim() === '') {
      setSalah('Isi tanggal mulai dan alasan.');
      return;
    }
    if (jenis === 'IZIN' && !lampiran) {
      setSalah('IZIN wajib melampirkan bukti foto.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const body: PengajuanBody = { jenis, dari, alasan: alasan.trim() };
      if (sampai !== '') body.sampai = sampai;
      if (lampiran) {
        body.lampiran = lampiran.base64;
        body.lampiran_nama = lampiran.nama;
      }
      await klien.post('/hris/requests', body);
      setDari('');
      setSampai('');
      setAlasan('');
      setLampiran(null);
      void daftar.refetch();
      void saldo.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim pengajuan.');
    } finally {
      setSibuk(false);
    }
  };

  const moto = async () => {
    const video = videoRef.current;
    if (!video) {
      setSalah('Kamera belum siap.');
      return;
    }
    try {
      const { blob } = await jepret(video);
      const base64: string = await new Promise((selesai, gagal) => {
        const baca = new FileReader();
        baca.onload = () => selesai(String(baca.result ?? '').split(',').pop() ?? '');
        baca.onerror = () => gagal(new Error('Foto gagal dibaca.'));
        baca.readAsDataURL(blob);
      });
      setLampiran({ base64, nama: `bukti-${dari || 'tanpa-tanggal'}.jpg` });
      setMotoTerbuka(false);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dibuat.');
    }
  };

  const batal = async (id: string) => {
    try {
      await klien.del(`/hris/requests/${id}`);
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal membatalkan.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Pengajuan</h1>
      <StripSaldo />

      <section aria-label="Buat pengajuan" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Buat pengajuan</h2>
        <div className="mt-3 flex flex-col gap-3">
          <fieldset className="flex gap-2" aria-label="Jenis">
            {JENIS.map((j) => (
              <label
                key={j}
                className={`grid min-h-11 flex-1 cursor-pointer place-items-center rounded border text-sm font-semibold ${
                  jenis === j ? 'border-emas bg-emas text-white' : 'border-garis text-bisik'
                }`}
              >
                <input type="radio" name="jenis" value={j} checked={jenis === j} onChange={() => setJenis(j)} className="sr-only" />
                {j === 'CUTI' ? 'Cuti' : j}
              </label>
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Dari
              <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} className="min-h-11 rounded border border-garis px-2 font-normal" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Sampai
              <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} className="min-h-11 rounded border border-garis px-2 font-normal" />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Alasan
            <textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} className="rounded border border-garis px-3 py-2 font-normal" />
          </label>
          {jenis === 'IZIN' && (
            <div className="flex flex-col gap-2">
              {lampiran ? (
                <p className="text-sm text-bisik">Bukti terpasang: {lampiran.nama} <button type="button" onClick={() => setLampiran(null)} className="font-medium text-emas">Ganti</button></p>
              ) : motoTerbuka ? (
                <div className="flex flex-col gap-2">
                  <Kamera videoRef={videoRef} />
                  <button type="button" onClick={() => void moto()} className="min-h-11 rounded border border-garis px-3 text-sm font-medium text-emas">
                    Jepret bukti
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setMotoTerbuka(true)} className="min-h-11 rounded border border-garis px-3 text-sm font-medium text-emas">
                  Foto bukti
                </button>
              )}
            </div>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
          <button type="button" onClick={() => void kirim()} disabled={sibuk} className="min-h-11 rounded bg-emas px-4 py-2 font-semibold text-white disabled:opacity-60">
            {sibuk ? 'Mengirim…' : 'Kirim pengajuan'}
          </button>
        </div>
      </section>

      <section aria-label="Daftar pengajuan" className="flex flex-col gap-2">
        <h2 className="font-bold">Daftar pengajuan</h2>
        {daftar.isPending || daftar.isError ? (
          <StatusAsync
            status={daftar.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat pengajuan.') : ''}
            cobaLagi={() => daftar.refetch()}
            offline={!navigator.onLine}
          >{() => null}</StatusAsync>
        ) : daftar.data.length === 0 ? (
          <p role="status" className="rounded border border-garis bg-white p-4 text-sm text-bisik">Belum ada pengajuan.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {daftar.data.map((p) => (
              <li key={p.id} className="rounded border border-garis bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{p.jenis} · {p.tgl_mulai}{p.tgl_selesai !== p.tgl_mulai ? `–${p.tgl_selesai}` : ''}</p>
                  <LencanaStatus status={p.status} />
                </div>
                <p className="mt-1 text-xs text-bisik">{p.alasan}</p>
                {(p.status === 'MENUNGGU' || p.status === 'MENUNGGU_HRD') && (
                  <button type="button" onClick={() => void batal(p.id)} className="mt-2 min-h-11 rounded border border-garis px-3 text-sm font-medium text-ditolak">
                    Batalkan
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
