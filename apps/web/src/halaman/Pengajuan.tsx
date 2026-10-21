import { useState } from 'react';
import { pesanError, type JenisPengajuan, type Pengajuan, type PengajuanBody } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, CardContent, CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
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
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Pengajuan</h1>
      <StripSaldo />

      <section aria-label="Buat pengajuan" className={cardVariants()}>
        <CardTitle>Buat pengajuan</CardTitle>
        <CardContent className="flex flex-col gap-3">
          <ToggleGroup
            aria-label="Jenis"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[jenis]}
            onSelectionChange={(k) => {
              const v = [...k][0];
              if (v !== undefined) setJenis(String(v) as JenisPengajuan);
            }}
          >
            {JENIS.map((j) => (
              <ToggleGroupItem key={j} id={j} className="flex-1">
                {j === 'CUTI' ? 'Cuti' : j}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="grid grid-cols-2 gap-2">
            <Label>
              Dari
              <Input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
            </Label>
            <Label>
              Sampai
              <Input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
            </Label>
          </div>
          <Label>
            Alasan
            <Textarea value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} />
          </Label>
          {jenis === 'IZIN' && (
            <div className="flex flex-col gap-2">
              {lampiran ? (
                <p className="text-sm text-steel">
                  Bukti terpasang: {lampiran.nama}{' '}
                  <Button variant="link" onClick={() => setLampiran(null)}>
                    Ganti
                  </Button>
                </p>
              ) : motoTerbuka ? (
                <div className="flex flex-col gap-2">
                  <Kamera videoRef={videoRef} />
                  <Button variant="outline" onClick={() => void moto()}>
                    Jepret bukti
                  </Button>
                </div>
              ) : (
                <Button variant="outline" onClick={() => setMotoTerbuka(true)}>
                  Foto bukti
                </Button>
              )}
            </div>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          <Button onClick={() => void kirim()} disabled={sibuk}>
            {sibuk ? 'Mengirim…' : 'Kirim pengajuan'}
          </Button>
        </CardContent>
      </section>

      <section aria-label="Daftar pengajuan" className="flex flex-col gap-2">
        <h2 className="text-lg font-medium tracking-tight text-ink">Daftar pengajuan</h2>
        {daftar.isPending || daftar.isError ? (
          <StatusAsync
            status={daftar.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat pengajuan.') : ''}
            cobaLagi={() => daftar.refetch()}
            offline={!navigator.onLine}
          >{() => null}</StatusAsync>
        ) : daftar.data.length === 0 ? (
          <Card asChild>
            <p role="status" className="text-sm text-steel">Belum ada pengajuan.</p>
          </Card>
        ) : (
          <ul className="flex flex-col divide-y divide-hairline-soft rounded-2xl border border-hairline-soft bg-canvas px-4 py-1">
            {daftar.data.map((p) => (
              <li key={p.id} className="py-3 first:pt-2 last:pb-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{p.jenis} · {p.tgl_mulai}{p.tgl_selesai !== p.tgl_mulai ? `–${p.tgl_selesai}` : ''}</p>
                  <LencanaStatus status={p.status} />
                </div>
                <p className="mt-1 text-xs text-steel">{p.alasan}</p>
                {(p.status === 'MENUNGGU' || p.status === 'MENUNGGU_HRD') && (
                  <Button variant="bahaya" onClick={() => void batal(p.id)} className="mt-2">
                    Batalkan
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
