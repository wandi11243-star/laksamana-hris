import { useEffect, useState } from 'react';
import { pesanError, type KoreksiAbsenDetail } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../lib/api';
import { LihatFotoKoreksi } from './FotoKoreksi';
import { KonfirmasiBuang, useTanyaBuang } from './KonfirmasiBuang';
import { LencanaStatus } from './LencanaStatus';
import { LembarBawah } from './LembarBawah';

function tanggal(ms: number | null): string {
  if (ms == null || ms <= 0) return '';
  return new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Shared approve/reject sheet for an attendance correction: the head
// approval page and the Kelola fallback section. Approval writes the punch
// row for that date+direction; rejection needs a note. Read-only (decided)
// states close directly without a discard guard.
export function LembarPutusanKoreksi({
  id,
  pemeriksa,
  tutup,
  segarkan,
}: {
  id: string | null;
  pemeriksa: 'tim' | 'kelola';
  tutup: () => void;
  segarkan: () => void;
}) {
  const [item, setItem] = useState<KoreksiAbsenDetail | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galatMuat, setGalatMuat] = useState('');
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kelola = pemeriksa === 'kelola';
  const urlDetail = (targetId: string) => pemeriksa === 'tim'
    ? `/hris/tim/persetujuan/koreksi-absen/${targetId}`
    : `/hris/kelola/koreksi-absen/${targetId}`;
  const urlPutuskan = (targetId: string) => pemeriksa === 'tim'
    ? `/hris/tim/koreksi-absen/${targetId}/putuskan`
    : `/hris/kelola/koreksi-absen/${targetId}/putuskan`;

  async function muatDetail(targetId: string) {
    setItem(await klien.get<KoreksiAbsenDetail>(urlDetail(targetId)));
  }

  useEffect(() => {
    if (id === null) {
      setItem(null);
      setNota('');
      setSalah('');
      setGalatMuat('');
      return;
    }
    let batal = false;
    setMemuat(true);
    setGalatMuat('');
    klien.get<KoreksiAbsenDetail>(urlDetail(id))
      .then((p) => { if (!batal) setItem(p); })
      .catch((e: unknown) => {
        if (!batal) setGalatMuat(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memuat detail.');
      })
      .finally(() => { if (!batal) setMemuat(false); });
    return () => { batal = true; };
  }, [id]);

  const tutupBersih = () => {
    tutup();
  };
  const bisaPutus = item != null && item.status === 'MENUNGGU';
  const cegah = useTanyaBuang(id !== null, bisaPutus && nota.trim() !== '', sibuk, tutupBersih);

  async function putuskan(keputusan: 'DISETUJUI' | 'DITOLAK') {
    if (!item || sibuk) return;
    if (keputusan === 'DITOLAK' && nota.trim() === '') {
      setSalah('Penolakan wajib disertai catatan untuk kru.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await klien.post<KoreksiAbsenDetail>(urlPutuskan(item.id), {
        status: keputusan,
        ...(nota.trim() === '' ? {} : { catatan: nota.trim() }),
        berubah: item.berubah,
      });
      setItem(hasil);
      segarkan();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'conflict' || e.code === 'already_decided')) {
        setSalah('Sudah ada putusan lain. Detail dimuat ulang.');
        segarkan();
        try {
          await muatDetail(item.id);
        } catch {
          tutup();
        }
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan keputusan.');
      if (e instanceof ApiError && e.code === 'sudah_ada_ketukan') {
        try {
          await muatDetail(item.id);
        } catch {
          // biarkan detail lama tampil bersama pesan
        }
        segarkan();
      }
    } finally {
      setSibuk(false);
    }
  }

  return (
    <LembarBawah
      pusat={kelola}
      sisi={kelola ? 'bawah' : 'kanan'}
      ukuran="lebar"
      sibuk={sibuk}
      terbuka={id !== null}
      tutup={cegah.mintaTutup}
      judul="Periksa koreksi absen"
    >
      {memuat ? (
        <p role="status" className="p-4 text-steel">Memuat…</p>
      ) : galatMuat !== '' ? (
        <div role="alert" className="flex flex-col gap-2">
          <p className="text-sm font-medium text-coral-dark">{galatMuat}</p>
          <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>Tutup</Button>
        </div>
      ) : item ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-ink">{item.nama}</p>
              <p className="text-xs text-steel">Diajukan {item.diajukan_oleh} · {item.tanggal_kerja}</p>
            </div>
            <LencanaStatus status={item.status} />
          </div>

          {item.ada_foto && <LihatFotoKoreksi key={item.id} id={item.id} />}

          <dl className="divide-y divide-hairline-soft rounded-lg border border-hairline-soft">
            <div className="px-3 py-2 text-sm">
              <dt className="font-medium text-ink">Tanggal dan arah</dt>
              <dd className="mt-0.5 text-ink">
                {item.tanggal_kerja} · {item.arah === 'MASUK' ? 'Masuk (clock-in)' : 'Pulang (clock-out)'} {item.jam}
              </dd>
            </div>
            <div className="px-3 py-2 text-sm">
              <dt className="font-medium text-ink">Alasan kru</dt>
              <dd className="text-ink">{item.alasan}</dd>
            </div>
          </dl>

          {item.catatan && <p className="text-sm text-steel">Catatan: {item.catatan}</p>}
          {item.diputus_oleh && <p className="text-sm text-steel">Diputus {item.diputus_oleh} · {tanggal(item.diputus_at)}</p>}

          {item.status === 'MENUNGGU' && (
            <>
              <p className="rounded-lg bg-surface-yellow px-3 py-2 text-sm text-ink">
                Menyetujui menulis ketukan {item.arah === 'MASUK' ? 'masuk' : 'pulang'} {item.jam} pada {item.tanggal_kerja}.
              </p>
              <Label>
                Catatan untuk kru (wajib bila menolak)
                <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
              </Label>
              {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
              {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
              <div className="flex gap-2">
                <Button onClick={() => void putuskan('DISETUJUI')} disabled={sibuk} className="min-h-11 flex-1">
                  {sibuk ? 'Memproses…' : 'Setujui'}
                </Button>
                <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk} className="min-h-11 flex-1">
                  Tolak
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </LembarBawah>
  );
}
