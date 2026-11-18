import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { ChatCircle, Plus } from '@phosphor-icons/react';
import { pesanError, type DwAjuan, type DwOverview, type DwPermintaan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Pilih } from '@/komponen/Pilih';
import { cn } from '@/lib/utils';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { ApiError, klien } from '../../../lib/api';
import {
  KUNCI_DW, ajuanHidup, barisDivisiku, biayaListDw, biayaSatuOrangDw, bolehKonfirmasiDw, divisiKuasaDw, labelDivisiDw,
  namaDw, pesanWaDw, rupiahDw, tautanWa, terpenuhiDw, useDw,
} from '../../../lib/dw';
import { hariIniWib, labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { FormAjukan } from './FormAjukan';
import { FormMinta } from './FormMinta';
import { HadirDwLencana, StatusDw } from './lencana';
import { SheetPutus } from './SheetPutus';
import { SheetShift } from './SheetShift';
import { SheetTunjuk } from './SheetTunjuk';

// Pekerja harian (DW): requests and assignments in one place. The data and
// every rule stay in the DW module; this page only reads /dw/overview and
// writes the granular /dw/* endpoints. A head sees and acts on their own
// divisions and never sees money; HRD sees everything.

type Tab = 'permintaan' | 'penugasan';

type Putus =
  | { jenis: 'permintaan'; id: string; status: 'DITOLAK' | 'BATAL' }
  | { jenis: 'ajuan'; id: string; status: 'DITOLAK' }
  | null;

function Fakta({ teks }: { teks: string }) {
  return <span className="text-sm text-slate">{teks}</span>;
}

export function PekerjaHarian() {
  const qc = useQueryClient();
  const dw = useDw();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'penugasan' ? 'penugasan' : 'permintaan';
  const [statusMinta, setStatusMinta] = useState('semua');
  const [statusTugas, setStatusTugas] = useState('semua');
  const [cari, setCari] = useState('');
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [minta, setMinta] = useState<{ awal?: DwPermintaan } | null>(null);
  const [ajukan, setAjukan] = useState(false);
  const [tunjuk, setTunjuk] = useState<DwPermintaan | null>(null);
  const [putus, setPutus] = useState<Putus>(null);
  const [shift, setShift] = useState<{ mode: 'hadir' | 'ganti'; a: DwAjuan } | null>(null);

  const data: DwOverview | null = dw.data ?? null;
  const hari = hariIniWib();
  const segarkan = () => qc.invalidateQueries({ queryKey: KUNCI_DW }).then(() => qc.invalidateQueries({ queryKey: ['keputusan'] }));
  const selesai = (teks: string) => {
    setPesan(teks);
    setSalah('');
    setMinta(null);
    setAjukan(false);
    setTunjuk(null);
    setShift(null);
    void segarkan();
  };

  // One decision call; the server keeps the gate and says why when it refuses.
  const putuskan = async (kunci: string, jalur: string, status: string, nota = '') => {
    setSibuk(kunci);
    setSalah('');
    try {
      await klien.post(jalur, { status, nota });
      selesai('Tersimpan.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan.');
    } finally {
      setSibuk('');
    }
  };

  const daftarMinta = useMemo(() => {
    if (!data) return [];
    return data.permintaan
      .filter((x) => barisDivisiku(x.divisi, data.peran) && (statusMinta === 'semua' || x.status === statusMinta))
      .sort((a, b) => a.tgl.localeCompare(b.tgl) || a.m.localeCompare(b.m));
  }, [data, statusMinta]);

  const daftarTugas = useMemo(() => {
    if (!data) return [];
    const q = cari.trim().toLowerCase();
    return data.ajuan
      .filter((a) => barisDivisiku(a.divisi, data.peran))
      .filter((a) => {
        if (statusTugas === 'perlu') return bolehKonfirmasiDw(a, data.peran) && a.hadir === '' && a.tgl <= hari;
        return statusTugas === 'semua' || a.status === statusTugas;
      })
      .filter((a) => q === '' || namaDw(data.pekerja, a.dwId).toLowerCase().includes(q))
      .sort((a, b) => a.tgl.localeCompare(b.tgl) || a.m.localeCompare(b.m));
  }, [data, statusTugas, cari, hari]);

  if (dw.isPending || dw.isError) {
    return (
      <StatusAsync
        status={dw.isPending ? 'memuat' : 'gagal'}
        kosong={false}
        salah={pesanError((dw.error as { code?: string } | null)?.code ?? '', 'Data DW belum dapat dimuat.')}
        cobaLagi={() => void dw.refetch()}
        offline={!navigator.onLine}
      >{() => null}</StatusAsync>
    );
  }
  if (data === null) {
    return (
      <Card asChild>
        <p role="status" className="text-sm text-steel">Akun ini tidak punya akses ke data DW.</p>
      </Card>
    );
  }

  const { peran, setting, pekerja, ajuan } = data;
  const hrd = peran.hrd === 1;
  // A head asks for DW from the crew screen (Permintaan tenaga); HRD keeps both doors here.
  const bisaMinta = hrd && divisiKuasaDw(peran, setting).length > 0;
  const menunggu = data.permintaan.filter((x) => x.status === 'MENUNGGU' && barisDivisiku(x.divisi, peran)).length;
  const gantiTab = (t: Tab) => {
    const p = new URLSearchParams(params);
    if (t === 'permintaan') p.delete('tab');
    else p.set('tab', t);
    setParams(p, { replace: true });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-medium tracking-tight text-ink">Pekerja harian</h1>
          <p className="mt-1 text-sm text-steel">Permintaan dan penugasan DW. Data DW ada di <Link to="/kelola/karyawan" className="text-brand-blue underline">daftar Karyawan</Link>.</p>
          {!hrd && peran.head === 1 && (
            <p className="mt-1 text-sm text-steel">Minta DW lewat <Link to="/permintaan-tenaga" className="text-brand-blue underline">Permintaan tenaga</Link>. Di sini Anda memantau permintaan divisi Anda.</p>
          )}
        </div>
        {bisaMinta && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAjukan(true)}><Plus size={18} weight="bold" aria-hidden />Ajukan DW</Button>
            <Button onClick={() => setMinta({})}><Plus size={18} weight="bold" aria-hidden />Minta DW</Button>
          </div>
        )}
      </div>

      <div role="group" aria-label="Bagian" className="flex gap-1 overflow-x-auto border-b border-hairline">
        {([['permintaan', `Permintaan${menunggu > 0 ? ` (${menunggu} menunggu)` : ''}`], ['penugasan', 'Penugasan']] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => gantiTab(k)}
            className={cn('flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium', tab === k ? 'border-ink text-ink' : 'border-transparent text-steel')}
          >
            {label}
          </button>
        ))}
      </div>

      {pesan !== '' && <p role="status" className="rounded-xl bg-teal-light p-3 text-sm font-medium text-ink">{pesan}</p>}
      {salah !== '' && <p role="alert" className="rounded-xl bg-coral-light p-3 text-sm font-medium text-coral-dark">{salah}</p>}

      {tab === 'permintaan' ? (
        <>
          <div className="max-w-xs">
            <Pilih
              label="Status"
              nilai={statusMinta}
              ubah={setStatusMinta}
              opsi={[{ kunci: 'semua', label: 'Semua' }, { kunci: 'MENUNGGU', label: 'Menunggu HR' }, { kunci: 'DISETUJUI', label: 'Disetujui' }, { kunci: 'DITOLAK', label: 'Ditolak' }, { kunci: 'BATAL', label: 'Dibatalkan' }]}
            />
          </div>
          {daftarMinta.length === 0 ? (
            <Card asChild><p role="status" className="text-sm text-steel">Belum ada permintaan DW di sini.</p></Card>
          ) : (
            <ul aria-label="Daftar permintaan" className="flex flex-col gap-2">
              {daftarMinta.map((x) => {
                const dapat = terpenuhiDw(ajuan, x.id);
                const orang = ajuan.filter((a) => a.permintaanId === x.id && ajuanHidup(a));
                const milikku = hrd || peran.divisi.includes(x.divisi);
                return (
                  <li key={x.id} className={cn(cardVariants(), 'flex flex-col gap-2 p-4')}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-ink">{labelTanggalPanjang(x.tgl)} · {x.m}–{x.s}</span>
                      <StatusDw status={x.status} />
                    </div>
                    <Fakta teks={`${labelDivisiDw(x.divisi)} · ${x.posisi || 'Posisi bebas'} · ${dapat}/${x.jumlah} orang terisi`} />
                    {x.catatan !== '' && <Fakta teks={`Keterangan: ${x.catatan}`} />}
                    {orang.length > 0 && <Fakta teks={`Orang: ${orang.map((a) => namaDw(pekerja, a.dwId)).join(', ')}`} />}
                    {x.usulan.length > 0 && <Fakta teks={`Usulan: ${x.usulan.map((id) => namaDw(pekerja, id)).join(', ')}`} />}
                    {x.putusNota !== '' && <Fakta teks={`Catatan HRD: ${x.putusNota}`} />}
                    <Fakta teks={`Diminta oleh ${x.dibuatOleh}`} />
                    {hrd && x.posisi !== '' && <Fakta teks={`Perkiraan biaya ${rupiahDw(biayaSatuOrangDw(setting, x.posisi, x.m, x.s) * Math.max(1, x.jumlah))}`} />}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {hrd && (x.status === 'MENUNGGU' || (x.status === 'DISETUJUI' && dapat < x.jumlah)) && (
                        <Button size="sm" onClick={() => setTunjuk(x)}>Tunjuk orang</Button>
                      )}
                      {hrd && x.status === 'MENUNGGU' && (
                        <Button size="sm" variant="outline" onClick={() => setPutus({ jenis: 'permintaan', id: x.id, status: 'DITOLAK' })}>Tolak</Button>
                      )}
                      {hrd && (x.status === 'DISETUJUI' || x.status === 'DITOLAK') && (
                        <Button size="sm" variant="outline" disabled={sibuk === x.id} onClick={() => void putuskan(x.id, `/dw/requests/${encodeURIComponent(x.id)}/decision`, 'MENUNGGU')}>Kembalikan ke antrean</Button>
                      )}
                      {milikku && x.status === 'MENUNGGU' && (
                        <Button size="sm" variant="outline" onClick={() => setMinta({ awal: x })}>Ubah</Button>
                      )}
                      {milikku && (x.status === 'MENUNGGU' || (hrd && x.status === 'DISETUJUI')) && (
                        <Button size="sm" variant="bahaya" onClick={() => setPutus({ jenis: 'permintaan', id: x.id, status: 'BATAL' })}>Batalkan</Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_1fr]">
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Cari
              <Input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama DW" />
            </label>
            <Pilih
              label="Status"
              nilai={statusTugas}
              ubah={setStatusTugas}
              opsi={[{ kunci: 'semua', label: 'Semua' }, { kunci: 'MENUNGGU', label: 'Menunggu HR' }, { kunci: 'DISETUJUI', label: 'Disetujui' }, { kunci: 'perlu', label: 'Perlu konfirmasi kehadiran' }, { kunci: 'DITOLAK', label: 'Ditolak' }, { kunci: 'BATAL', label: 'Dibatalkan' }]}
            />
          </div>
          {hrd && daftarTugas.some((a) => a.status === 'DISETUJUI') && (
            <p className="text-sm text-steel">
              Perkiraan biaya shift disetujui di daftar ini: <span className="font-semibold text-ink">{rupiahDw(biayaListDw(setting, daftarTugas.filter((a) => a.status === 'DISETUJUI')))}</span> (tidak hadir tidak dihitung).
            </p>
          )}
          {daftarTugas.length === 0 ? (
            <Card asChild><p role="status" className="text-sm text-steel">Belum ada penugasan DW di sini.</p></Card>
          ) : (
            <ul aria-label="Daftar penugasan" className="flex flex-col gap-2">
              {daftarTugas.map((a) => {
                const orang = pekerja.find((p) => p.id === a.dwId);
                const nama = orang?.nama ?? '(DW dihapus)';
                const wa = peran.lihat === 1 && a.status === 'DISETUJUI' ? tautanWa(orang?.hp) : '';
                const boleh = bolehKonfirmasiDw(a, peran);
                return (
                  <li key={a.id} className={cn(cardVariants(), 'flex flex-col gap-2 p-4')}>
                    <div className="flex flex-wrap items-center gap-2">
                      {orang ? (
                        <Link to={`/kelola/karyawan/dw/${orang.id}`} className="text-base font-semibold text-ink hover:underline">{nama}</Link>
                      ) : (
                        <span className="text-base font-semibold text-ink">{nama}</span>
                      )}
                      <StatusDw status={a.status} />
                      {a.status === 'DISETUJUI' && <HadirDwLencana hadir={a.hadir} />}
                    </div>
                    <Fakta teks={`${labelTanggalPanjang(a.tgl)} · ${a.m}–${a.s} · ${labelDivisiDw(a.divisi)}${a.posisi ? ` · ${a.posisi}` : ''}`} />
                    {a.catatan !== '' && <Fakta teks={`Keterangan: ${a.catatan}`} />}
                    {a.hadirNota !== '' && <Fakta teks={`Catatan kehadiran: ${a.hadirNota}`} />}
                    {a.putusNota !== '' && <Fakta teks={`Catatan HRD: ${a.putusNota}`} />}
                    <Fakta teks={`Diajukan oleh ${a.dibuatOleh}`} />
                    {hrd && ajuanHidup(a) && <Fakta teks={`Perkiraan biaya ${rupiahDw(biayaSatuOrangDw(setting, a.posisi, a.m, a.s))}`} />}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {hrd && a.status === 'MENUNGGU' && (
                        <>
                          <Button size="sm" disabled={sibuk === a.id} onClick={() => void putuskan(a.id, `/dw/assignments/${encodeURIComponent(a.id)}/decision`, 'DISETUJUI')}>Setujui</Button>
                          <Button size="sm" variant="outline" onClick={() => setPutus({ jenis: 'ajuan', id: a.id, status: 'DITOLAK' })}>Tolak</Button>
                        </>
                      )}
                      {hrd && (a.status === 'DISETUJUI' || a.status === 'DITOLAK') && (
                        <Button size="sm" variant="outline" disabled={sibuk === a.id} onClick={() => void putuskan(a.id, `/dw/assignments/${encodeURIComponent(a.id)}/decision`, 'MENUNGGU')}>Kembalikan ke antrean</Button>
                      )}
                      {boleh && <Button size="sm" variant="outline" onClick={() => setShift({ mode: 'hadir', a })}>Kehadiran</Button>}
                      {boleh && <Button size="sm" variant="outline" onClick={() => setShift({ mode: 'ganti', a })}>Ganti orang</Button>}
                      {wa !== '' && (
                        <Button size="sm" variant="outline" asChild>
                          <a href={`${wa}?text=${encodeURIComponent(pesanWaDw(nama, a))}`} target="_blank" rel="noopener noreferrer">
                            <ChatCircle size={16} aria-hidden />WhatsApp
                          </a>
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <FormMinta terbuka={minta !== null} tutup={() => setMinta(null)} data={data} awal={minta?.awal} selesai={selesai} />
      <FormAjukan terbuka={ajukan} tutup={() => setAjukan(false)} data={data} selesai={selesai} />
      <SheetTunjuk permintaan={tunjuk} data={data} tutup={() => setTunjuk(null)} selesai={selesai} />
      <SheetShift mode={shift?.mode ?? 'hadir'} ajuan={shift?.a ?? null} pekerja={pekerja} tutup={() => setShift(null)} selesai={selesai} />
      <SheetPutus
        terbuka={putus !== null}
        tutup={() => setPutus(null)}
        judul={putus?.status === 'BATAL' ? 'Batalkan permintaan' : putus?.jenis === 'ajuan' ? 'Tolak penugasan' : 'Tolak permintaan'}
        teksKirim={putus?.status === 'BATAL' ? 'Batalkan permintaan' : 'Tolak'}
        notaWajib={putus?.status === 'DITOLAK'}
        kirim={async (nota) => {
          if (!putus) return;
          const jalur = putus.jenis === 'permintaan' ? 'requests' : 'assignments';
          await klien.post(`/dw/${jalur}/${encodeURIComponent(putus.id)}/decision`, { status: putus.status, nota });
          selesai('Tersimpan.');
        }}
      />
    </div>
  );
}
