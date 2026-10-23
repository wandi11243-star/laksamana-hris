import { useEffect, useState } from 'react';
import { pesanError, type UbahShiftDetail } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../lib/api';
import { KonfirmasiBuang, useTanyaBuang } from './KonfirmasiBuang';
import { LencanaStatus } from './LencanaStatus';
import { LembarBawah } from './LembarBawah';

function nilai(v: string | null): string {
  return (v ?? '').trim() === '' ? 'Belum diisi' : String(v);
}

function tanggal(ms: number | null): string {
  if (ms == null || ms <= 0) return '';
  return new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Shared approve/reject sheet for a shift change: used by the head
// approval page and the Kelola roster history fallback section.
export function LembarPutusanUbah({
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
  const [item, setItem] = useState<UbahShiftDetail | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galatMuat, setGalatMuat] = useState('');
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const urlDetail = (targetId: string) => pemeriksa === 'tim'
    ? `/hris/tim/persetujuan/ubah-shift/${targetId}`
    : `/hris/kelola/ubah-shift/${targetId}`;
  const urlPutuskan = (targetId: string) => pemeriksa === 'tim'
    ? `/hris/tim/ubah-shift/${targetId}/putuskan`
    : `/hris/kelola/ubah-shift/${targetId}/putuskan`;

  async function muatDetail(targetId: string) {
    setItem(await klien.get<UbahShiftDetail>(urlDetail(targetId)));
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
    klien.get<UbahShiftDetail>(urlDetail(id))
      .then((p) => { if (!batal) setItem(p); })
      .catch((e: unknown) => {
        if (!batal) setGalatMuat(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memuat detail.');
      })
      .finally(() => { if (!batal) setMemuat(false); });
    return () => { batal = true; };
  }, [id]);

  async function putuskan(keputusan: 'DISETUJUI' | 'DITOLAK') {
    if (!item || sibuk) return;
    if (keputusan === 'DITOLAK' && nota.trim() === '') {
      setSalah('Penolakan wajib disertai catatan untuk kru.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await klien.post<UbahShiftDetail>(urlPutuskan(item.id), {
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
      if (e instanceof ApiError && (e.code === 'sel_berubah' || e.code === 'terap_gagal')) {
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

  const lama = item?.shift_lama;
  const baru = item?.shift_baru;
  const kini = item?.terkini;
  const sedangMenerapkan = item?.status === 'APPLYING';
  const kelola = pemeriksa === 'kelola';

  const tutupBersih = () => {
    tutup();
  };
  // Guard the typed nota; read-only states close directly.
  const bisaPutus = item != null && (item.status === 'MENUNGGU' || sedangMenerapkan);
  const cegah = useTanyaBuang(id !== null, bisaPutus && nota.trim() !== '', sibuk, tutupBersih);

  return (
    <LembarBawah
      pusat={kelola}
      sisi={kelola ? 'bawah' : 'kanan'}
      ukuran="lebar"
      sibuk={sibuk}
      terbuka={id !== null}
      tutup={cegah.mintaTutup}
      judul="Periksa ubah shift"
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
            {sedangMenerapkan
              ? <span role="status" className="shrink-0 rounded-full border border-yellow-dark bg-yellow-light px-2.5 py-1 text-xs font-medium text-ink">Sedang diterapkan</span>
              : <LencanaStatus status={item.status} />}
          </div>

          {sedangMenerapkan && (
            <p role="status" className="rounded-lg bg-yellow-light px-3 py-2 text-sm text-ink">
              Persetujuan sedang diterapkan ke roster. Jangan membatalkan atau menolak pengajuan ini.
            </p>
          )}

          {item.konflik && (
            <p role="alert" className="rounded-lg bg-coral-light/40 px-3 py-2 text-sm font-medium text-coral-dark">
              Jadwal terkini berbeda dari saat diajukan. Bandingkan sebelum memutus.
            </p>
          )}

          <dl className="divide-y divide-hairline-soft rounded-lg border border-hairline-soft">
            <div className="px-3 py-2 text-sm">
              <dt className="font-medium text-ink">Shift asal</dt>
              <dd className="mt-0.5 text-steel">
                {lama ? `${lama.nama} (${lama.kode}) · ${nilai(lama.mulai)}–${nilai(lama.selesai)}` : 'Belum diisi'}
              </dd>
            </div>
            <div className="px-3 py-2 text-sm">
              <dt className="font-medium text-ink">Shift tujuan</dt>
              <dd className="text-ink">
                {baru ? `${baru.nama} (${baru.kode}) · ${nilai(baru.mulai)}–${nilai(baru.selesai)}` : 'Belum diisi'}
              </dd>
            </div>
            <div className="px-3 py-2 text-sm">
              <dt className="font-medium text-ink">Terkini di jadwal</dt>
              <dd className={item.konflik ? 'font-medium text-coral-dark' : 'text-steel'}>
                {kini ? `${kini.nama} (${kini.kode}) · ${nilai(kini.mulai)}–${nilai(kini.selesai)}${item.konflik ? ' (berubah)' : ''}` : 'Belum diisi'}
              </dd>
            </div>
            <div className="px-3 py-2 text-sm">
              <dt className="font-medium text-ink">Alasan kru</dt>
              <dd className="text-ink">{item.alasan}</dd>
            </div>
          </dl>

          {item.catatan && <p className="text-sm text-steel">Catatan: {item.catatan}</p>}
          {item.diputus_oleh && <p className="text-sm text-steel">Diputus {item.diputus_oleh} · {tanggal(item.diputus_at)}</p>}

          {(item.status === 'MENUNGGU' || sedangMenerapkan) && (
            <>
              {!sedangMenerapkan && <Label>
                Catatan untuk kru (wajib bila menolak)
                <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
              </Label>}
              {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
              {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
              <div className="flex gap-2">
                <Button onClick={() => void putuskan('DISETUJUI')} disabled={sibuk} className="min-h-11 flex-1">
                  {sibuk ? 'Memproses…' : sedangMenerapkan ? 'Lanjutkan penerapan' : 'Setujui'}
                </Button>
                {!sedangMenerapkan && <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk} className="min-h-11 flex-1">
                  Tolak
                </Button>}
              </div>
            </>
          )}
        </div>
      ) : null}
    </LembarBawah>
  );
}
