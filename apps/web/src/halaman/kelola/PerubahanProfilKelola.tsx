import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { pesanError, type Divisi, type MetaHalaman, type PengajuanProfil, type PengajuanProfilAktif } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { queryClient } from '../../lib/query';
import { LencanaStatus } from '../../komponen/LencanaStatus';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { Pilih } from '../../komponen/Pilih';
import { StatusAsync } from '../../komponen/StatusAsync';

// Kelola -> Organisasi & talenta -> Perubahan profil (issue #344): antrean
// pengajuan perubahan kontak, tertua dulu, dengan perbandingan
// lama/usulan/terkini dan putusan seluruh patch (tidak parsial).

const STATUS_OPSI = [
  { kunci: 'MENUNGGU', label: 'Menunggu' },
  { kunci: 'DIPROSES', label: 'Diproses (gagal terap)' },
  { kunci: 'DISETUJUI', label: 'Disetujui' },
  { kunci: 'DITOLAK', label: 'Ditolak' },
  { kunci: 'DIBATALKAN', label: 'Dibatalkan' },
];

const LABEL_FIELD: Record<string, string> = {
  email: 'Email',
  no_hp: 'No. HP',
  alamat: 'Alamat tinggal',
  kontak_darurat_nama: 'Nama kontak darurat',
  kontak_darurat_hp: 'No. HP kontak darurat',
};

function nilai(v: string | null): string {
  return (v ?? '').trim() === '' ? 'Belum diisi' : String(v);
}

function tanggal(ms: number | null): string {
  if (ms == null || ms <= 0) return '';
  return new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function segarkanAntrean() {
  void queryClient.invalidateQueries({ queryKey: ['kelola-perubahan-profil'] });
  void queryClient.invalidateQueries({ queryKey: ['kelola-perubahan-jumlah'] });
  void queryClient.invalidateQueries({ queryKey: ['kelola-karyawan'] });
}

export function PerubahanProfilKelola() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(params.get('status') ?? 'MENUNGGU');
  const [divisi, setDivisi] = useState('');
  const [pengguna, setPengguna] = useState(params.get('user') ?? '');
  const [cari, setCari] = useState('');
  const [cariTunda, setCariTunda] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setCariTunda(cari);
      setHalaman(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [cari]);

  const kunci = ['kelola-perubahan-profil', status, divisi, cariTunda, pengguna, String(halaman)];
  const daftar = useQueryAman(kunci, () => {
    const q = new URLSearchParams({ status, page: String(halaman), per_page: '20' });
    if (divisi !== '') q.set('divisi', divisi);
    if (cariTunda.trim() !== '') q.set('q', cariTunda.trim());
    if (pengguna !== '') q.set('user', pengguna);
    return klien.halaman<PengajuanProfilAktif[], MetaHalaman>(`/hris/kelola/perubahan-profil?${q}`);
  });
  const divisiDaftar = useQueryAman(['kelola-divisi-ringkas'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));

  const data = daftar.data?.data ?? [];
  const meta = daftar.data?.meta;
  const opsiDivisi = (Array.isArray(divisiDaftar.data) ? divisiDaftar.data : []).map((d) => ({
    kunci: String(d.id),
    label: d.nama,
  }));

  function aturStatus(v: string) {
    setStatus(v);
    setHalaman(1);
    setParams({ ...(v === 'MENUNGGU' ? {} : { status: v }), ...(pengguna === '' ? {} : { user: pengguna }) });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Riwayat perubahan profil</h1>
        <p className="mt-1 text-sm text-steel">Usulan kontak kru. Setujui seluruh perubahan atau tolak dengan alasan.</p>
      </div>

      {pengguna !== '' && (
        <Card variant="kuning">
          <p className="text-sm text-ink">
            Hanya pengajuan <span className="font-semibold">{pengguna}</span>.
          </p>
          <Button variant="outline" size="sm" onClick={() => { setPengguna(''); setHalaman(1); setParams({}); }} className="mt-2">
            Tampilkan semua
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Pilih label="Tahap" nilai={status} ubah={aturStatus} opsi={STATUS_OPSI} />
        <Pilih
          label="Divisi"
          nilai={divisi}
          ubah={(v) => { setDivisi(v); setHalaman(1); }}
          opsi={[{ kunci: '', label: 'Semua divisi' }, ...opsiDivisi]}
        />
        <Label>
          Cari nama
          <Input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Nama kru" type="search" />
        </Label>
      </div>

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat antrean.') : ''}
          cobaLagi={() => void daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : data.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Tidak ada pengajuan pada tahap ini.</p>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {data.map((p) => (
              <li key={p.id} className={cardVariants()}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{p.nama}</p>
                    <p className="mt-0.5 truncate text-xs text-steel">{p.field.map((f) => LABEL_FIELD[f] ?? f).join(', ')}</p>
                  </div>
                  <LencanaStatus status={p.status} />
                </div>
                <p className="mt-2 text-xs text-steel">{tanggal(p.diajukan_at)}{p.divisi ? ` · ${p.divisi}` : ''}</p>
                <Button onClick={() => setDetailId(p.id)} className="mt-3 w-full">
                  Periksa
                </Button>
              </li>
            ))}
          </ul>
          <Card className="hidden overflow-x-auto p-0 md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline-soft text-left text-steel">
                  <th className="px-4 py-3 font-medium">Kru</th>
                  <th className="px-4 py-3 font-medium">Diajukan</th>
                  <th className="px-4 py-3 font-medium">Field</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium"><span className="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id} className="border-b border-hairline-soft last:border-0">
                    <td className="px-4 py-3 font-medium text-ink">{p.nama}{p.divisi ? <span className="block text-xs font-normal text-steel">{p.divisi}</span> : null}</td>
                    <td className="px-4 py-3 text-steel">{tanggal(p.diajukan_at)}</td>
                    <td className="px-4 py-3 text-ink">{p.field.map((f) => LABEL_FIELD[f] ?? f).join(', ')}</td>
                    <td className="px-4 py-3"><LencanaStatus status={p.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" onClick={() => setDetailId(p.id)}>
                        Periksa
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <nav aria-label="Halaman" className="flex items-center justify-between gap-2 text-sm text-steel">
            <p role="status">Total {meta?.total ?? 0} pengajuan</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setHalaman((h) => Math.max(1, h - 1))} disabled={halaman <= 1}>
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHalaman((h) => h + 1)}
                disabled={meta != null && halaman * meta.per_page >= meta.total}
              >
                Berikutnya
              </Button>
            </div>
          </nav>
        </>
      )}

      <LembarPutusanProfil id={detailId} tutup={() => setDetailId(null)} segarkan={() => { segarkanAntrean(); void daftar.refetch(); }} />
    </div>
  );
}

export function LembarPutusanProfil({ id, tutup, segarkan }: { id: string | null; tutup: () => void; segarkan: () => void }) {
  const [item, setItem] = useState<PengajuanProfil | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galatMuat, setGalatMuat] = useState('');
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);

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
    klien
      .get<PengajuanProfil>(`/hris/kelola/perubahan-profil/${id}`)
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
      const hasil = await klien.post<PengajuanProfil>(`/hris/kelola/perubahan-profil/${item.id}/decision`, {
        status: keputusan,
        ...(nota.trim() === '' ? {} : { catatan: nota.trim() }),
        berubah: item.berubah,
      });
      setItem(hasil);
      segarkan();
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'conflict' || e.code === 'already_decided' || e.code === 'sudah_diproses')) {
        setSalah('Sudah ada putusan lain. Detail dimuat ulang.');
        segarkan();
        try {
          setItem(await klien.get<PengajuanProfil>(`/hris/kelola/perubahan-profil/${item.id}`));
        } catch {
          tutup();
        }
        return;
      }
      if (e instanceof ApiError && (e.code === 'kontak_berubah' || e.code === 'email_taken' || e.code === 'karyawan_nonaktif')) {
        setSalah(pesanError(e.code, e.message));
        try {
          setItem(await klien.get<PengajuanProfil>(`/hris/kelola/perubahan-profil/${item.id}`));
        } catch {
          // biarkan detail lama tampil bersama pesan
        }
        segarkan();
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan keputusan.');
      if (e instanceof ApiError && e.code === 'terap_gagal') {
        try {
          setItem(await klien.get<PengajuanProfil>(`/hris/kelola/perubahan-profil/${item.id}`));
        } catch {
          // biarkan detail lama tampil bersama pesan
        }
        segarkan();
      }
    } finally {
      setSibuk(false);
    }
  }

  const konflik = (item?.beda ?? []).filter((b) => b.konflik);

  const tutupBersih = () => {
    tutup();
  };
  // Read-only detail needs no guard; an open decision with typed nota asks.
  const bisaPutus = item != null && (item.status === 'MENUNGGU' || item.status === 'DIPROSES');
  const cegah = useTanyaBuang(id !== null, bisaPutus && nota.trim() !== '', sibuk, tutupBersih);

  return (
    <LembarBawah pusat ukuran="lebar" sibuk={sibuk} terbuka={id !== null} tutup={cegah.mintaTutup} judul="Periksa perubahan profil">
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
              <p className="text-xs text-steel">Diajukan {item.diajukan_oleh} · {tanggal(item.diajukan_at)}</p>
            </div>
            <LencanaStatus status={item.status} />
          </div>

          {konflik.length > 0 && (
            <p role="alert" className="rounded-lg bg-coral-light/40 px-3 py-2 text-sm font-medium text-coral-dark">
              Nilai terkini berbeda dari saat diajukan. Bandingkan sebelum memutus.
            </p>
          )}
          {item.status === 'DIPROSES' && (
            <div role={item.apply_galat ? 'alert' : 'status'} className="rounded-lg bg-surface-yellow px-3 py-2 text-sm text-ink">
              <p className="font-medium">Penerapan belum selesai{item.apply_percobaan ? ` (percobaan ${item.apply_percobaan})` : ''}.</p>
              {item.apply_galat ? <p className="mt-0.5">{item.apply_galat}</p> : null}
              <p className="mt-0.5 text-steel">Setujui lagi untuk mencoba terapkan ulang.</p>
            </div>
          )}

          <dl className="divide-y divide-hairline-soft rounded-lg border border-hairline-soft">
            {item.beda.map((b) => (
              <div key={b.field} className="px-3 py-2 text-sm">
                <dt className="font-medium text-ink">{LABEL_FIELD[b.field] ?? b.field}</dt>
                <dd className="mt-0.5 text-steel">Saat diajukan: {nilai(b.lama)}</dd>
                <dd className="text-ink">Usulan: {nilai(b.baru)}</dd>
                <dd className={b.konflik ? 'font-medium text-coral-dark' : 'text-steel'}>
                  Terkini: {nilai(b.terkini)}{b.konflik ? ' (berubah)' : ''}
                </dd>
              </div>
            ))}
          </dl>

          {item.catatan && (
            <p className="text-sm text-steel">Catatan: {item.catatan}</p>
          )}
          {item.diputus_oleh && (
            <p className="text-sm text-steel">Diputus {item.diputus_oleh} · {tanggal(item.diputus_at)}</p>
          )}

          {(item.status === 'MENUNGGU' || item.status === 'DIPROSES') && (
            <>
              <Label>
                Catatan untuk kru (wajib bila menolak)
                <Textarea value={nota} onChange={(e) => setNota(e.target.value)} rows={2} />
              </Label>
              {salah !== '' && (
                <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>
              )}
              {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
              <div className="flex gap-2">
                <Button onClick={() => void putuskan('DISETUJUI')} disabled={sibuk} className="flex-1">
                  {sibuk ? 'Memproses…' : item.status === 'DIPROSES' ? 'Coba terapkan lagi' : 'Setujui perubahan'}
                </Button>
                {item.status === 'MENUNGGU' && (
                  <Button variant="outline" onClick={() => void putuskan('DITOLAK')} disabled={sibuk} className="flex-1">
                    Tolak
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      ) : null}
    </LembarBawah>
  );
}
