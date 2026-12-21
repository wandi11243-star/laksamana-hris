import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button as TombolRac, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import { ArrowLeft, Camera, CaretDown, Check, ClockCounterClockwise, ListChecks, Paperclip, X } from '@phosphor-icons/react';
import { humanAlasan, pesanError, type LokasiAbsen, type Pengajuan, type QueueItem } from '@laksamana/api';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { NativeSelect } from '@/komponen/ui/native-select';
import { cn } from '@/lib/utils';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { PetaAntrean, TandaKetukan, teksWajah } from '../../komponen/BuktiAbsen';
import { DialogFoto } from '../../komponen/DialogFoto';
import { FotoStruk } from '../../komponen/FotoStruk';
import { LembarPutusanKoreksi } from '../../komponen/PutuskanKoreksi';
import { LembarPutusanUbah } from '../../komponen/PutuskanUbahShift';
import { StatusAsync } from '../../komponen/StatusAsync';
import { ApiError, klien } from '../../lib/api';
import {
  JENIS_KEPUTUSAN,
  catatanUrut,
  labelJenis,
  tintJenis,
  useJumlahDwDadakan,
  useJumlahDwKoreksi,
  useKotakKeputusan,
  type AsliDw,
  type ItemKeputusan,
  type JenisKeputusan,
} from '../../lib/keputusan';
import { teksMewakili } from '../../lib/delegasi';
import { biayaSatuOrangDw, labelDivisiDw, namaDw, rupiahDw, useDw } from '../../lib/dw';
import { cariJenisIzin, useJenisIzin } from '../../lib/pengajuan';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { ambilBlobTerlindungi, pratinjauTerlindungi, unduhBlob, unduhTerlindungi } from '../../lib/unduh';
import { SheetTunjuk } from './dw/SheetTunjuk';
import { DadakanKeputusan } from './dw/DadakanKeputusan';
import { jalankanMassal, kunciItem, type HasilMassal } from './putusan-massal';
import { LembarPutusanProfil } from './PerubahanProfilKelola';
import { putuskanLembur, putuskanKlaim, type TahapPutus } from '../../lib/payroll-api';
import type { PengajuanLembur } from '../../lib/lembur/aturan';
import { LABEL_KATEGORI, type PengajuanKlaim } from '../../lib/klaim/aturan';
import { labelTanggalPanjang } from '@/lib/tanggal-wib';
import { kelasJalurHalaman, kelasTabHalaman } from '@/komponen/ui/tabs';

// Kotak keputusan (mockups 02 and 05): the inbox queues in one place. The
// list on the left is oldest by each queue's own key first (leave by filing
// time, the rest by submit or punch time); the panel on the right shows the
// evidence of the selected item and its decision. Punches, leave, overtime
// and claims are decided right in the panel; corrections, shift changes and
// profile changes open their existing sheets.

const JENIS_URL: Record<string, JenisKeputusan> = {
  absen: 'absen', koreksi: 'koreksi', pengajuan: 'pengajuan', ubah: 'ubah', profil: 'profil',
  lembur: 'lembur', klaim: 'klaim', dw: 'dw',
};

// Short tab captions so every kind fits one row; the full name stays in the tooltip and dropdown.
const LABEL_TAB: Record<JenisKeputusan | 'semua', string> = {
  semua: 'Semua', absen: 'Absen', koreksi: 'Koreksi', pengajuan: 'Cuti/Izin', ubah: 'Shift',
  profil: 'Profil', lembur: 'Lembur', klaim: 'Klaim', dw: 'DW',
};

const RIWAYAT: { ke: string; label: string }[] = [
  { ke: '/kelola/riwayat/pengajuan', label: 'Semua pengajuan' },
  { ke: '/kelola/riwayat/koreksi-absen', label: 'Koreksi absen' },
  { ke: '/kelola/riwayat/perubahan-profil', label: 'Perubahan profil' },
  { ke: '/kelola/roster/aktivitas', label: 'Perubahan roster' },
];

// One "Riwayat" button opening the four history pages, so the header stays one row.
function MenuRiwayat() {
  const pindah = useNavigate();
  return (
    <MenuTrigger>
      <TombolRac className={`${buttonVariants({ variant: 'outline' })} shrink-0 self-start`}>
        <ClockCounterClockwise size={18} aria-hidden />
        Riwayat
        <CaretDown size={14} aria-hidden />
      </TombolRac>
      <Popover placement="bottom end" className="min-w-52 rounded-xl border border-hairline bg-canvas p-1 shadow-md">
        <Menu aria-label="Pengajuan dan riwayat keputusan" className="flex flex-col outline-none" onAction={(k) => pindah(String(k))}>
          {RIWAYAT.map((r) => (
            <MenuItem
              key={r.ke}
              id={r.ke}
              className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm text-ink outline-none data-focused:bg-surface"
            >
              {r.label}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

function inisial(nama: string): string {
  const k = nama.trim().split(/\s+/);
  return ((k[0]?.[0] ?? '') + (k[1]?.[0] ?? '')).toUpperCase() || '?';
}

function lamaMenunggu(ms: number): string {
  if (ms <= 0) return '';
  const menit = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (menit < 60) return `${menit} menit`;
  const jam = Math.round(menit / 60);
  return jam < 24 ? `${jam} jam` : `${Math.round(jam / 24)} hari`;
}

function ChipJenis({ jenis }: { jenis: JenisKeputusan }) {
  return <span className={`rounded-md px-2 py-0.5 text-xs font-medium text-ink ${tintJenis(jenis)}`}>{labelJenis(jenis)}</span>;
}

// Current stage of a leave request; tanpa_kepala kinds skip Kepala Divisi and
// go straight to HR.
function tahapPengajuan(status: string, tanpaKepala = false): string {
  if (status === 'MENUNGGU') return tanpaKepala ? 'Tahap HR' : 'Tahap Kepala Divisi';
  if (status === 'MENUNGGU_HRD') return 'Tahap HR';
  return '';
}

function BarisDaftar({ item, aktif, pilih, centang, tanpaKepala = false }: {
  item: ItemKeputusan;
  aktif: boolean;
  pilih: () => void;
  centang?: { dicentang: boolean; ubah: () => void };
  tanpaKepala?: boolean;
}) {
  const tunggu = lamaMenunggu(item.waktu);
  const tahap = item.jenis === 'pengajuan'
    ? tahapPengajuan(item.asli.status, tanpaKepala)
    : item.jenis === 'lembur' || item.jenis === 'klaim'
      ? item.asli.status === 'menunggu-kepala' ? 'Tahap Kepala Divisi' : 'Tahap HR'
      : '';
  return (
    <li className="flex items-center gap-1">
      {centang && (
        <Checkbox
          aria-label={`Pilih ${item.nama}, ${labelJenis(item.jenis)}`}
          isSelected={centang.dicentang}
          onChange={centang.ubah}
          className="shrink-0"
        />
      )}
      <button
        type="button"
        onClick={pilih}
        aria-current={aktif ? 'true' : undefined}
        className={`baris-tekan flex w-full min-w-0 flex-1 items-start gap-3 rounded-xl border px-3 py-3.5 text-left ${
          aktif ? 'border-gold bg-gold-soft/60' : 'border-transparent hover:bg-canvas'
        }`}
      >
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-sm font-semibold text-slate">
          {inisial(item.nama)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-semibold text-ink">{item.nama}</span>
            {tunggu !== '' && <span className="shrink-0 text-xs text-steel">Menunggu {tunggu}</span>}
          </span>
          {item.divisi !== '' && <span className="-mt-1 block truncate text-xs text-steel">{item.divisi}</span>}
          <span className="block text-sm text-slate">
            {item.tanggal !== '' ? `${labelTanggalPanjang(item.tanggal)} · ` : ''}{item.ringkas}
          </span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            <ChipJenis jenis={item.jenis} />
            {tahap !== '' && <span className="rounded-md bg-surface px-2 py-0.5 font-medium text-ink">{tahap}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Shared tail of an inline decision: note, error, the two verdicts. */
function FormPutusan({
  labelSetuju,
  sibuk,
  salah,
  nota,
  ubahNota,
  putuskan,
  terkunci = false,
}: {
  labelSetuju: string;
  sibuk: boolean;
  salah: string;
  nota: string;
  ubahNota: (v: string) => void;
  putuskan: (setuju: boolean) => void;
  terkunci?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-hairline pt-4">
      <Label>
        Catatan keputusan
        <Textarea value={nota} onChange={(e) => ubahNota(e.target.value)} rows={3} placeholder="Tulis alasan keputusan" />
        <span className="text-xs text-steel">Wajib diisi jika ditolak. Kru membaca catatan ini.</span>
      </Label>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => putuskan(false)} disabled={sibuk || terkunci} className="min-w-28">
          Tolak
        </Button>
        <Button onClick={() => putuskan(true)} disabled={sibuk || terkunci} className="min-w-36">
          {sibuk && <span aria-hidden className="spinner" />}
          {sibuk ? 'Menyimpan…' : labelSetuju}
        </Button>
      </div>
    </div>
  );
}

function Fakta({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-steel">{label}</dt>
      <dd className="text-base font-semibold text-ink">{nilai}</dd>
    </div>
  );
}

function PanelAbsen({ item, selesai }: { item: QueueItem; selesai: (pesan: string) => void }) {
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [foto, setFoto] = useState<{ url: string; nama: string } | null>(null);
  const perluPeta = item.alasan_antrean.includes('LUAR_AREA');
  const lokasi = useQueryAman(['kelola-lokasi'], () => klien.get<LokasiAbsen[]>('/hris/locations'), { enabled: perluPeta });
  const jadwal = item.shift_mulai !== '' && item.shift_selesai !== '' ? `${item.shift_mulai}–${item.shift_selesai}` : 'Tidak terjadwal';

  const putuskan = async (setuju: boolean) => {
    if (!setuju && nota.trim() === '') {
      setSalah('Penolakan wajib disertai catatan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/punches/${item.id}/decision`, {
        status: setuju ? 'VALID' : 'DITOLAK',
        nota: nota.trim() === '' ? undefined : nota.trim(),
        berubah: item.berubah,
      });
      selesai(`Absen ${item.nama} ${labelTanggalPanjang(item.tanggal_kerja)} ${setuju ? 'disetujui' : 'ditolak'}.`);
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'already_decided')) {
        selesai('Absen ini sudah diputus orang lain. Daftar dimuat ulang.');
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan keputusan.');
    } finally {
      setSibuk(false);
    }
  };

  const lihatFoto = async () => {
    if (!item.foto_url) return;
    try {
      setFoto({ url: await pratinjauTerlindungi(item.foto_url), nama: `${item.nama}-${item.tanggal_kerja}` });
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Foto gagal dimuat.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-3">
        <Fakta label="Jadwal resmi" nilai={jadwal} />
        <Fakta label={item.arah === 'MASUK' ? 'Absen masuk' : 'Absen pulang'} nilai={item.jam} />
        <Fakta label="Alasan masuk antrean" nilai={humanAlasan(item.alasan_antrean)} />
      </dl>
      <div className="flex flex-col gap-1 text-sm text-slate">
        <p>{teksWajah(item)}</p>
        <TandaKetukan item={item} />
      </div>
      {perluPeta && <PetaAntrean item={item} daftar={lokasi.data} />}
      {item.ada_foto && (
        <Button variant="outline" onClick={() => void lihatFoto()} className="self-start">
          <Camera size={18} aria-hidden />
          Lihat foto absen
        </Button>
      )}
      {item.alasan_kru !== '' && (
        <div>
          <p className="text-xs font-medium text-steel">Catatan kru</p>
          <p className="mt-1 rounded-xl bg-surface p-3 text-sm text-ink">{item.alasan_kru}</p>
        </div>
      )}
      <p className="text-sm text-slate">
        Menyetujui mencatat absen {item.arah === 'MASUK' ? 'masuk' : 'pulang'} pukul {item.jam} sebagai sah.
      </p>
      <FormPutusan labelSetuju="Setujui absen" sibuk={sibuk} salah={salah} nota={nota} ubahNota={setNota} putuskan={(s) => void putuskan(s)} />
      <DialogFoto
        foto={foto}
        alt="Foto absen"
        tutup={() => {
          if (!foto) return;
          URL.revokeObjectURL(foto.url);
          setFoto(null);
        }}
      />
    </div>
  );
}

const NAMA_PENGAJUAN: Record<string, string> = { CUTI: 'Cuti', IZIN: 'Izin', PH: 'PH (libur pengganti)' };

function PanelPengajuan({ item, selesai }: { item: Pengajuan; selesai: (pesan: string) => void }) {
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [sibukLampiran, setSibukLampiran] = useState(false);
  const [lampiranFoto, setLampiranFoto] = useState<{ url: string; nama: string } | null>(null);
  const urlFotoRef = useRef<string | null>(null);
  const terpasangRef = useRef(true);
  useEffect(() => {
    terpasangRef.current = true;
    return () => {
      terpasangRef.current = false;
      if (urlFotoRef.current) URL.revokeObjectURL(urlFotoRef.current);
    };
  }, []);
  // Sama seperti riwayat: putus-sendiri dicegah di UI bila tahu, server
  // tetap menolak dengan 403 bila lolos.
  const today = useToday();
  const jenisIzinQ = useJenisIzin(item.jenis === 'IZIN');
  const jenisIzin = cariJenisIzin(item, jenisIzinQ.data);
  const adalahHr = today.data?.lingkup === 'semua';
  const bukanHr = today.data?.lingkup != null && today.data.lingkup !== 'semua';
  const milikSendiri = today.data != null && item.user_id === today.data.siapa.id;
  const tanpaKepala = Boolean(jenisIzin?.tanpa_kepala);
  const menunggu = item.status === 'MENUNGGU' || item.status === 'MENUNGGU_HRD';
  const hanyaHrd = menunggu && tanpaKepala && bukanHr;
  const buktiRahasiaTersembunyi = item.jenis === 'IZIN'
    && !item.ada_lampiran
    && Boolean(jenisIzin?.bukti_rahasia)
    && !adalahHr
    && !milikSendiri;

  const putuskan = async (setuju: boolean) => {
    if (!setuju && nota.trim() === '') {
      setSalah('Penolakan wajib disertai catatan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/hris/requests/${item.id}/decision`, {
        status: setuju ? 'DISETUJUI' : 'DITOLAK',
        nota: nota.trim() === '' ? undefined : nota.trim(),
        berubah: item.berubah,
      });
      const hasil = setuju && item.status === 'MENUNGGU' && !tanpaKepala ? 'diteruskan ke HR' : setuju ? 'disetujui' : 'ditolak';
      selesai(`Pengajuan ${item.nama} ${hasil}.`);
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'version_conflict' || e.code === 'already_decided')) {
        selesai('Pengajuan ini sudah diputus. Daftar dimuat ulang.');
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan keputusan.');
    } finally {
      setSibuk(false);
    }
  };

  const unduh = async () => {
    setSalah('');
    setSibukLampiran(true);
    try {
      const nama = item.lampiran_nama ?? `lampiran-${item.id}`;
      const blob = await ambilBlobTerlindungi(`/hris/requests/${item.id}/lampiran`);
      if (!terpasangRef.current) return;
      if (blob.type.toLowerCase().startsWith('image/')) {
        if (urlFotoRef.current) URL.revokeObjectURL(urlFotoRef.current);
        const url = URL.createObjectURL(blob);
        urlFotoRef.current = url;
        setLampiranFoto({ url, nama });
      } else {
        unduhBlob(blob, nama);
      }
    } catch (e) {
      if (terpasangRef.current) setSalah(e instanceof Error ? e.message : 'Lampiran gagal dimuat.');
    } finally {
      if (terpasangRef.current) setSibukLampiran(false);
    }
  };

  const unduhLampiran = async () => {
    setSalah('');
    setSibukLampiran(true);
    try {
      await unduhTerlindungi(`/hris/requests/${item.id}/lampiran`, item.lampiran_nama ?? `lampiran-${item.id}`);
    } catch (e) {
      if (terpasangRef.current) setSalah(e instanceof Error ? e.message : 'Lampiran gagal dimuat.');
    } finally {
      if (terpasangRef.current) setSibukLampiran(false);
    }
  };

  const labelJenisPengajuan = item.jenis === 'IZIN' && item.izin_jenis_nama
    ? `${NAMA_PENGAJUAN[item.jenis] ?? item.jenis} · ${item.izin_jenis_nama}`
    : (NAMA_PENGAJUAN[item.jenis] ?? item.jenis);

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-3">
        <Fakta label="Jenis" nilai={labelJenisPengajuan} />
        <Fakta label="Tanggal" nilai={item.tgl_mulai === item.tgl_selesai ? labelTanggalPanjang(item.tgl_mulai) : `${labelTanggalPanjang(item.tgl_mulai)} s.d. ${labelTanggalPanjang(item.tgl_selesai)}`} />
        <Fakta label="Lama" nilai={`${item.hari} hari`} />
      </dl>
      {item.alasan !== '' && (
        <div>
          <p className="text-xs font-medium text-steel">Alasan kru</p>
          <p className="mt-1 rounded-xl bg-surface p-3 text-sm text-ink">{item.alasan}</p>
        </div>
      )}
      {item.head_oleh !== '' && (
        <p className="text-sm text-slate">
          {teksMewakili(item) !== null
            ? `Tahap Kepala Divisi disetujui. ${teksMewakili(item)}`
            : `Sudah disetujui Kepala Divisi (${item.head_oleh})`}
          {item.head_nota !== '' ? `: ${item.head_nota}` : '.'}
        </p>
      )}
      {menunggu ? (
        <p className="text-sm font-medium text-ink">
          {item.status === 'MENUNGGU' && !tanpaKepala
            ? 'Tahap Kepala Divisi · persetujuan meneruskan pengajuan ke HR.'
            : 'Tahap HR · persetujuan akhir menulis jadwal dan memotong saldo bila berlaku.'}
        </p>
      ) : null}
      {item.ada_lampiran && (
        <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void unduh()} disabled={sibukLampiran}>
          <Paperclip size={18} aria-hidden />
          {sibukLampiran ? 'Memuat bukti…' : 'Lihat bukti'}
        </Button>
        <Button variant="outline" onClick={() => void unduhLampiran()} disabled={sibukLampiran}>Unduh bukti</Button>
        </div>
      )}
      {lampiranFoto && <DialogFoto
        foto={lampiranFoto}
        alt="Bukti pengajuan"
        tutup={() => {
          if (!urlFotoRef.current) return;
          URL.revokeObjectURL(urlFotoRef.current);
          urlFotoRef.current = null;
          setLampiranFoto(null);
        }}
      />}
      {buktiRahasiaTersembunyi && (
        <p role="note" className="text-sm text-steel">
          Bukti hanya bisa dibuka HR.
        </p>
      )}
      {hanyaHrd ? (
        <p role="note" className="rounded-xl bg-surface p-3 text-sm text-steel">
          Menunggu keputusan HRD.
        </p>
      ) : (
        <>
          {milikSendiri && (
            <p role="note" className="rounded-xl bg-surface p-3 text-sm text-steel">
              Pengajuan sendiri tidak bisa diputus sendiri. Minta kepala divisimu atau HR yang memutus.
            </p>
          )}
          <FormPutusan labelSetuju="Setujui pengajuan" sibuk={sibuk} salah={salah} nota={nota} ubahNota={setNota} putuskan={(s) => void putuskan(s)} terkunci={milikSendiri} />
        </>
      )}
    </div>
  );
}

function PanelLembur({ item, selesai }: { item: PengajuanLembur; selesai: (pesan: string) => void }) {
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const tahap: TahapPutus = item.status === 'menunggu-kepala' ? 'kepala' : 'hr';

  const putuskan = async (setuju: boolean) => {
    if (!setuju && nota.trim() === '') {
      setSalah('Penolakan wajib disertai catatan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await putuskanLembur(item.id, setuju, tahap, nota.trim() === '' ? undefined : nota.trim());
      selesai(`Lembur ${hasil.oleh} ${setuju ? 'disetujui' : 'ditolak'}.`);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal memutus lembur.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-3">
        <Fakta label="Tanggal" nilai={labelTanggalPanjang(item.tanggal)} />
        <Fakta label="Jam lembur" nilai={`${item.mulai}–${item.selesai} (${item.jam} jam)`} />
        <Fakta label="Estimasi nominal" nilai={`Rp${Math.round(item.nominal).toLocaleString('id-ID')}`} />
      </dl>
      {item.dispensasi && <p className="w-fit"><Badge variant="tunggu">Dispensasi tanggal merah</Badge></p>}
      {item.alasan !== '' && (
        <div>
          <p className="text-xs font-medium text-steel">Alasan lembur</p>
          <p className="mt-1 rounded-xl bg-surface p-3 text-sm text-ink">{item.alasan}</p>
        </div>
      )}
      <p className="text-sm font-medium text-ink">
        {tahap === 'kepala' ? 'Tahap Kepala Divisi · persetujuan meneruskan lembur ke HR.' : 'Tahap HR · persetujuan akhir lembur masuk ke draf gaji.'}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-steel">
        <span>Bulan run: {item.bulan}</span>
        <Link to="/kelola/payroll/lembur" className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}>
          Riwayat lembur
        </Link>
      </div>
      <FormPutusan
        labelSetuju={`Setujui lembur (${tahap === 'kepala' ? 'Kepala' : 'HR'})`}
        sibuk={sibuk}
        salah={salah}
        nota={nota}
        ubahNota={setNota}
        putuskan={(s) => void putuskan(s)}
      />
    </div>
  );
}

function PanelKlaim({ item, selesai }: { item: PengajuanKlaim; selesai: (pesan: string) => void }) {
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const tahap: TahapPutus = item.status === 'menunggu-kepala' ? 'kepala' : 'hr';
  const kat = LABEL_KATEGORI[item.kategori] ?? item.kategori;

  const putuskan = async (setuju: boolean) => {
    if (!setuju && nota.trim() === '') {
      setSalah('Penolakan wajib disertai catatan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await putuskanKlaim(item.id, setuju, tahap, nota.trim() === '' ? undefined : nota.trim());
      selesai(`Klaim ${hasil.oleh} ${setuju ? 'disetujui' : 'ditolak'}.`);
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal memutus klaim.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-3">
        <Fakta label="Kategori" nilai={kat} />
        <Fakta label="Tanggal struk" nilai={labelTanggalPanjang(item.tanggal)} />
        <Fakta label="Nominal" nilai={`Rp${Math.round(item.nominal).toLocaleString('id-ID')}`} />
      </dl>
      {item.adaStruk ? (
        <div className="flex flex-col gap-2 rounded-xl border border-hairline-soft bg-surface p-3">
          <p className="text-xs font-semibold text-steel">Foto struk</p>
          <FotoStruk klaim={item} />
        </div>
      ) : (
        <p className="text-sm text-steel">Tanpa foto struk (klaim lama)</p>
      )}
      <p className="text-sm font-medium text-ink">
        {tahap === 'kepala' ? 'Tahap Kepala Divisi · persetujuan meneruskan klaim ke HR.' : 'Tahap HR · persetujuan akhir klaim masuk ke draf gaji.'}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-steel">
        <span>Bulan run: {item.bulan}</span>
        <Link to="/kelola/payroll/klaim" className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}>
          Riwayat klaim
        </Link>
      </div>
      <FormPutusan
        labelSetuju={`Setujui klaim (${tahap === 'kepala' ? 'Kepala' : 'HR'})`}
        sibuk={sibuk}
        salah={salah}
        nota={nota}
        ubahNota={setNota}
        putuskan={(s) => void putuskan(s)}
      />
    </div>
  );
}

/** Pekerja harian: a request is answered by naming people, a named assignment by approving it. */
function PanelDw({ item, selesai }: { item: AsliDw; selesai: (pesan: string) => void }) {
  const dw = useDw();
  const data = dw.data;
  const [nota, setNota] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [tunjuk, setTunjuk] = useState(false);
  if (!data) return null;
  const { setting, pekerja } = data;
  const jalur = item.tipe === 'permintaan' ? 'requests' : 'assignments';
  const id = item.tipe === 'permintaan' ? item.x.id : item.a.id;
  const r = item.tipe === 'permintaan' ? item.x : item.a;

  const putuskan = async (setuju: boolean) => {
    if (setuju && item.tipe === 'permintaan') {
      setTunjuk(true);
      return;
    }
    if (!setuju && nota.trim() === '') {
      setSalah('Penolakan wajib disertai catatan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.post(`/dw/${jalur}/${encodeURIComponent(id)}/decision`, { status: setuju ? 'DISETUJUI' : 'DITOLAK', nota: nota.trim() });
      selesai(`${item.tipe === 'permintaan' ? 'Permintaan' : 'Penugasan'} DW ${setuju ? 'disetujui' : 'ditolak'}.`);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan keputusan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-3">
        <Fakta label="Tanggal kerja" nilai={labelTanggalPanjang(r.tgl)} />
        <Fakta label="Jam" nilai={`${r.m}–${r.s}`} />
        <Fakta label="Divisi" nilai={`${labelDivisiDw(r.divisi)}${r.posisi ? ` · ${r.posisi}` : ''}`} />
        {item.tipe === 'permintaan' ? <Fakta label="Butuh" nilai={`${item.x.jumlah} orang`} /> : <Fakta label="Pekerja" nilai={namaDw(pekerja, item.a.dwId)} />}
        <Fakta label={item.tipe === 'permintaan' ? 'Diminta oleh' : 'Diajukan oleh'} nilai={r.dibuatOleh} />
        {r.posisi !== '' && (
          <Fakta
            label="Perkiraan biaya"
            nilai={rupiahDw(biayaSatuOrangDw(setting, r.posisi, r.m, r.s) * (item.tipe === 'permintaan' ? Math.max(1, item.x.jumlah) : 1))}
          />
        )}
      </dl>
      {r.catatan !== '' && (
        <div>
          <p className="text-xs font-medium text-steel">Keterangan</p>
          <p className="mt-1 rounded-xl bg-surface p-3 text-sm text-ink">{r.catatan}</p>
        </div>
      )}
      {item.tipe === 'permintaan' && item.x.usulan.length > 0 && (
        <p className="text-sm text-slate">Usulan kepala divisi: {item.x.usulan.map((u) => namaDw(pekerja, u)).join(', ')}. HRD tetap yang menentukan.</p>
      )}
      <FormPutusan
        labelSetuju={item.tipe === 'permintaan' ? 'Tunjuk orang' : 'Setujui penugasan'}
        sibuk={sibuk}
        salah={salah}
        nota={nota}
        ubahNota={setNota}
        putuskan={(s) => void putuskan(s)}
      />
      <SheetTunjuk
        permintaan={tunjuk && item.tipe === 'permintaan' ? item.x : null}
        data={data}
        tutup={() => setTunjuk(false)}
        selesai={(pesan) => {
          setTunjuk(false);
          selesai(pesan);
        }}
      />
    </div>
  );
}

/** Corrections, shift changes and profile changes keep their own sheet. */
function PanelLembar({ item, buka }: { item: ItemKeputusan; buka: () => void }) {
  const penjelasan: Record<string, string> = {
    koreksi: 'Menyetujui menulis absen susulan pada tanggal itu. Lembar keputusan menampilkan jadwal dan absen yang sudah tercatat.',
    ubah: 'Menyetujui mengganti shift kru pada tanggal itu di roster. Lembar keputusan memeriksa sel roster saat ini.',
    profil: 'Menyetujui menerapkan data baru ke akun kru. Lembar keputusan menampilkan data lama dan baru berdampingan.',
  };
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-3 rounded-xl bg-surface p-4 sm:grid-cols-2">
        <Fakta label="Permintaan" nilai={item.ringkas} />
        {item.tanggal !== '' && <Fakta label="Tanggal kerja" nilai={labelTanggalPanjang(item.tanggal)} />}
      </dl>
      <p className="text-sm text-slate">{penjelasan[item.jenis]}</p>
      <Button onClick={buka} className="self-end">Periksa dan putuskan</Button>
    </div>
  );
}

export function KotakKeputusan() {
  const [params, setParams] = useSearchParams();
  const kotak = useKotakKeputusan();
  const dadakan = useJumlahDwDadakan();
  const koreksiDw = useJumlahDwKoreksi();
  const saya = useToday();
  const adaIzin = kotak.per.pengajuan.some((i) => i.jenis === 'pengajuan' && i.asli.jenis === 'IZIN');
  const jenisIzinQ = useJenisIzin(adaIzin);
  const bukanHr = saya.data?.lingkup != null && saya.data.lingkup !== 'semua';
  const adalahTanpaKepala = (i: ItemKeputusan) =>
    i.jenis === 'pengajuan' && Boolean(cariJenisIzin(i.asli, jenisIzinQ.data)?.tanpa_kepala);
  const tab = JENIS_URL[params.get('jenis') ?? ''] ?? 'semua';
  const [cari, setCari] = useState('');
  const [sembunyikanPengajuanSaya, setSembunyikanPengajuanSaya] = useState(false);
  // A link from Beranda may name one item (?id=): open it straight away.
  const [pilihanId, setPilihanId] = useState<string | null>(params.get('id'));
  const [lembar, setLembar] = useState<ItemKeputusan | null>(null);
  const [pesan, setPesan] = useState('');
  // Massal: same five queues, same per-item endpoints, decided one after
  // another. ListChecks marks the mode; Check/X mark the two verdicts.
  const [pilihBanyak, setPilihBanyak] = useState(false);
  const [terpilih, setTerpilih] = useState<Set<string>>(new Set());
  const [notaMassal, setNotaMassal] = useState('');
  const [jalan, setJalan] = useState<{ selesai: number; total: number } | null>(null);
  const [ringkasan, setRingkasan] = useState<{ hasil: HasilMassal; setuju: boolean } | null>(null);
  const [galatMassal, setGalatMassal] = useState('');

  const daftar = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const sumber = tab === 'semua' ? kotak.semua : kotak.per[tab];
    const disaring = q === '' ? sumber : sumber.filter((i) => `${i.nama} ${i.divisi} ${i.tanggal} ${i.ringkas}`.toLowerCase().includes(q));
    if (!sembunyikanPengajuanSaya) return disaring;
    const idSaya = saya.data?.siapa.id;
    if (idSaya == null) return disaring;
    return disaring.filter((i) => !(i.jenis === 'pengajuan' && i.asli.user_id === idSaya));
  }, [kotak.semua, kotak.per, tab, cari, sembunyikanPengajuanSaya, saya.data]);

  const pilihan = daftar.find((i) => i.id === pilihanId) ?? null;
  // Desktop always shows a panel: fall back to the first item. Phones keep
  // the list until an item is tapped (pilihanId set).
  const panel = pilihan ?? daftar[0] ?? null;

  useEffect(() => {
    if (pesan === '') return;
    const t = window.setTimeout(() => setPesan(''), 6000);
    return () => window.clearTimeout(t);
  }, [pesan]);

  const gantiTab = (j: JenisKeputusan | 'semua') => {
    setPilihanId(null);
    const p = new URLSearchParams(params);
    if (j === 'semua') p.delete('jenis');
    else p.set('jenis', j);
    setParams(p, { replace: true });
  };

  const selesai = (teks: string) => {
    setPesan(teks);
    setPilihanId(null);
    kotak.segarkan();
  };

  // One item through its own queue endpoint — the same payload the
  // single-item panels send, so no contract changes.
  const putuskanSatu = async (item: ItemKeputusan, setuju: boolean, nota: string): Promise<void> => {
    const catatan = nota.trim();
    if (item.jenis === 'absen') {
      await klien.post(`/hris/punches/${item.id}/decision`, {
        status: setuju ? 'VALID' : 'DITOLAK',
        ...(catatan === '' ? {} : { nota: catatan }),
        berubah: item.asli.berubah,
      });
      return;
    }
    if (item.jenis === 'pengajuan') {
      await klien.post(`/hris/requests/${item.id}/decision`, {
        status: setuju ? 'DISETUJUI' : 'DITOLAK',
        ...(catatan === '' ? {} : { nota: catatan }),
        berubah: item.asli.berubah,
      });
      return;
    }
    if (item.jenis === 'lembur') {
      const tahap: TahapPutus = item.asli.status === 'menunggu-kepala' ? 'kepala' : 'hr';
      await putuskanLembur(item.id, setuju, tahap, catatan === '' ? undefined : catatan);
      return;
    }
    if (item.jenis === 'klaim') {
      const tahap: TahapPutus = item.asli.status === 'menunggu-kepala' ? 'kepala' : 'hr';
      await putuskanKlaim(item.id, setuju, tahap, catatan === '' ? undefined : catatan);
      return;
    }
    if (item.jenis === 'dw') {
      // A request is approved by naming the people, one request at a time.
      if (setuju && item.asli.tipe === 'permintaan') throw new Error('Permintaan DW disetujui dengan menunjuk orangnya, satu per satu.');
      const jalur = item.asli.tipe === 'permintaan' ? 'requests' : 'assignments';
      await klien.post(`/dw/${jalur}/${encodeURIComponent(item.id)}/decision`, {
        status: setuju ? 'DISETUJUI' : 'DITOLAK',
        nota: catatan,
      });
      return;
    }
    const url = item.jenis === 'koreksi'
      ? `/hris/kelola/koreksi-absen/${item.id}/putuskan`
      : item.jenis === 'ubah'
        ? `/hris/kelola/ubah-shift/${item.id}/putuskan`
        : `/hris/kelola/perubahan-profil/${item.id}/decision`;
    await klien.post(url, {
      status: setuju ? 'DISETUJUI' : 'DITOLAK',
      ...(catatan === '' ? {} : { catatan }),
      berubah: item.asli.berubah,
    });
  };

  // Self-decision and HR-only kinds for Kepala Divisi are blocked server-side;
  // skip them up front so one item never fails a whole batch silently.
  const alasanLewat = (item: ItemKeputusan): string | null => {
    const idSaya = saya.data?.siapa.id;
    if (item.jenis === 'pengajuan' && idSaya != null && item.asli.user_id === idSaya) {
      return 'Pengajuan sendiri — minta orang lain yang memutus.';
    }
    if (bukanHr && adalahTanpaKepala(item)) {
      return 'Menunggu keputusan HRD.';
    }
    return null;
  };

  const ubahPilihBanyak = (nyala: boolean) => {
    setPilihBanyak(nyala);
    setTerpilih(new Set());
    setRingkasan(null);
    setGalatMassal('');
  };

  const sentuhPilih = (item: ItemKeputusan) => {
    setTerpilih((s) => {
      const g = new Set(s);
      const k = kunciItem(item);
      if (g.has(k)) g.delete(k);
      else g.add(k);
      return g;
    });
  };

  const semuaDipilih = daftar.length > 0 && daftar.every((i) => terpilih.has(kunciItem(i)));

  const jalankan = async (setuju: boolean) => {
    const target = daftar.filter((i) => terpilih.has(kunciItem(i)));
    if (target.length === 0 || jalan) return;
    if (!setuju && notaMassal.trim() === '') {
      setGalatMassal('Penolakan massal wajib satu nota untuk semua.');
      return;
    }
    setGalatMassal('');
    setRingkasan(null);
    setJalan({ selesai: 0, total: target.length });
    const hasil = await jalankanMassal(target, async (item) => {
      const alasan = alasanLewat(item);
      if (alasan) throw new Error(alasan);
      await putuskanSatu(item, setuju, notaMassal);
    }, (selesai, total) => setJalan({ selesai, total }));
    setJalan(null);
    setRingkasan({ hasil, setuju });
    setTerpilih(new Set());
    kotak.segarkan();
  };

  // Dadakan and DW koreksi live on the DW page, not in this list, but they wait
  // here too: count them in the chips so "Pekerja harian (0)" never sits above their banners.
  const menungguDwLain = dadakan + koreksiDw;
  const tabs: { kunci: JenisKeputusan | 'semua'; label: string; n: number }[] = [
    { kunci: 'semua', label: 'Semua', n: kotak.semua.length + menungguDwLain },
    ...JENIS_KEPUTUSAN.filter((j) => j.jenis !== 'dw' || kotak.dwAda).map((j) => ({ kunci: j.jenis, label: j.label, n: kotak.per[j.jenis].length + (j.jenis === 'dw' ? menungguDwLain : 0) })),
  ];
  const angkaTab = (t: { kunci: JenisKeputusan | 'semua'; n: number }): string | number =>
    kotak.gagal.length > 0 && (t.kunci === 'semua' || kotak.gagal.includes(t.kunci)) ? '—' : t.n;
  const menungguKepala = kotak.per.pengajuan.filter((i) => i.jenis === 'pengajuan' && i.asli.status === 'MENUNGGU' && !adalahTanpaKepala(i)).length;
  const menungguHr = kotak.per.pengajuan.filter((i) => i.jenis === 'pengajuan' && (i.asli.status === 'MENUNGGU_HRD' || (i.asli.status === 'MENUNGGU' && adalahTanpaKepala(i)))).length;
  const rincianTahap = [
    menungguKepala > 0 ? `${menungguKepala} pengajuan di tahap Kepala Divisi` : '',
    menungguHr > 0 ? `${menungguHr} pengajuan di tahap HR` : '',
  ].filter(Boolean).join(' · ');
  const teksRingkasan = kotak.memuat
    ? 'Memuat yang menunggu…'
    : kotak.gagal.length > 0
      ? kotak.semua.length === 0 ? 'Data keputusan belum lengkap.' : `Data belum lengkap; ${kotak.semua.length} item berhasil dimuat.`
      : kotak.semua.length === 0
        ? 'Tidak ada item yang menunggu keputusan.'
        : `${kotak.semua.length} item menunggu.${rincianTahap ? ` ${rincianTahap}.` : ''}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="max-w-2xl">
          <h1 className="judul-halaman text-ink">Kotak keputusan</h1>
          <p className="mt-1 text-base text-steel">
            {teksRingkasan} {!kotak.memuat && kotak.gagal.length === 0 && kotak.semua.length > 0 ? catatanUrut(tab) : ''}
          </p>
        </div>
        <MenuRiwayat />
      </div>

      {/* Wide screens: short tabs in one row, empty ones hidden. Narrower: one dropdown. */}
      <NativeSelect
        aria-label="Pilih jenis keputusan"
        value={tab}
        onChange={(e) => gantiTab(e.target.value as JenisKeputusan | 'semua')}
        className="xl:hidden"
      >
        {tabs.map((t) => (
          <option key={t.kunci} value={t.kunci}>{t.label} ({angkaTab(t)})</option>
        ))}
      </NativeSelect>
      <div role="group" aria-label="Jenis keputusan" className="hidden xl:block">
        <div className={cn(kelasJalurHalaman, 'flex w-full')}>
        {tabs.filter((t) => t.kunci === 'semua' || t.kunci === tab || t.n > 0 || angkaTab(t) === '—').map((t) => (
          <button
            key={t.kunci}
            type="button"
            title={t.label}
            aria-pressed={tab === t.kunci}
            onClick={() => gantiTab(t.kunci)}
            className={cn(kelasTabHalaman(tab === t.kunci), 'flex-1 px-3')}
          >
            {LABEL_TAB[t.kunci]}
            <span className="rounded-md bg-hairline-soft px-2 py-0.5 text-xs font-semibold text-ink">{angkaTab(t)}</span>
          </button>
        ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, divisi, tanggal" aria-label="Cari di kotak keputusan" className="sm:max-w-sm sm:flex-1" />
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate">
          <input
            type="checkbox"
            checked={sembunyikanPengajuanSaya}
            onChange={(e) => setSembunyikanPengajuanSaya(e.target.checked)}
            className="size-4 accent-current"
          />
          Sembunyikan cuti, izin, dan PH saya
        </label>
        {daftar.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {pilihBanyak && (
              <Button
                variant="outline"
                onClick={() => setTerpilih(semuaDipilih ? new Set() : new Set(daftar.map(kunciItem)))}
              >
                {semuaDipilih ? 'Batal semua' : `Pilih semua (${daftar.length})`}
              </Button>
            )}
            <Button variant={pilihBanyak ? 'default' : 'outline'} onClick={() => ubahPilihBanyak(!pilihBanyak)} aria-pressed={pilihBanyak}>
              <ListChecks size={16} aria-hidden />
              {pilihBanyak ? 'Batal pilih banyak' : 'Pilih banyak'}
            </Button>
          </div>
        )}
      </div>

      {dadakan > 0 && (tab === 'dw' || tab === 'semua') && (
        <p role="status" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-mint-light px-4 py-3 text-sm font-medium text-ink">
          {dadakan} DW absen tanpa penugasan dan perlu disahkan.
          <Link to="/kelola/dw?tab=dadakan" className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}>Buka daftar</Link>
        </p>
      )}

      {dadakan > 0 && tab === 'dw' && <DadakanKeputusan selesai={kotak.segarkan} />}

      {koreksiDw > 0 && (tab === 'dw' || tab === 'semua') && (
        <p role="status" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl bg-mint-light px-4 py-3 text-sm font-medium text-ink">
          {koreksiDw} DW minta koreksi absen dan perlu diputuskan.
          <Link to="/kelola/dw?tab=koreksi" className={`${buttonVariants({ variant: 'outline', size: 'sm' })}`}>Buka daftar</Link>
        </p>
      )}

      {pesan !== '' && <p role="status" className="rounded-xl bg-teal-light p-3 text-sm font-medium text-ink">{pesan}</p>}

      {terpilih.size > 0 && (
        <section aria-label="Putuskan yang dipilih" className={`${cardVariants()} flex flex-col gap-3`}>
          <p className="text-sm font-medium text-ink">{terpilih.size} dipilih.</p>
          <Label>
            Nota penolakan (wajib bila menolak)
            <Textarea
              value={notaMassal}
              onChange={(e) => setNotaMassal(e.target.value)}
              rows={2}
              placeholder="Satu nota dipakai untuk semua yang ditolak"
              disabled={jalan !== null}
            />
            <span className="text-xs text-steel">Satu nota ini dipakai untuk semua item yang ditolak.</span>
          </Label>
          {galatMassal !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{galatMassal}</p>}
          {jalan && (
            <div className="flex flex-col gap-1">
              <p role="status" className="text-sm text-steel">Memutus {jalan.selesai} dari {jalan.total}…</p>
              <div
                role="progressbar"
                aria-label="Kemajuan keputusan massal"
                aria-valuemin={0}
                aria-valuemax={jalan.total}
                aria-valuenow={jalan.selesai}
                className="h-2 overflow-hidden rounded-full bg-surface"
              >
                <span className="block h-full bg-gold transition-[width]" style={{ width: `${jalan.total === 0 ? 0 : Math.round((jalan.selesai / jalan.total) * 100)}%` }} />
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <Button onClick={() => void jalankan(true)} disabled={jalan !== null} className="flex-1">
              <Check size={16} aria-hidden />
              Setujui {terpilih.size}
            </Button>
            <Button variant="outline" onClick={() => void jalankan(false)} disabled={jalan !== null} className="flex-1">
              <X size={16} aria-hidden />
              Tolak {terpilih.size}
            </Button>
          </div>
        </section>
      )}

      {ringkasan && (
        <section aria-label="Hasil keputusan massal" className={`${cardVariants()} flex flex-col gap-2`}>
          <p role="status" className="text-sm font-medium text-ink">
            Berhasil {ringkasan.hasil.berhasil}, gagal {ringkasan.hasil.gagal}.
          </p>
          {ringkasan.hasil.gagal > 0 && (
            <ul className="flex flex-col gap-1">
              {ringkasan.hasil.hasil.filter((h) => !h.ok).map((h) => (
                <li key={h.kunci} className="rounded-lg bg-surface p-2 text-sm text-ink">
                  {h.nama} — {h.pesan}
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" onClick={() => setRingkasan(null)} className="self-start">
            Tutup hasil
          </Button>
        </section>
      )}
      {kotak.gagal.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-coral-light p-3 text-sm text-coral-dark">
          <span>Gagal memuat: {kotak.gagal.map(labelJenis).join(', ')}. Daftar lain tetap bisa diputus.</span>
          <Button variant="outline" size="sm" onClick={kotak.segarkan}>Coba lagi</Button>
        </div>
      )}

      {kotak.memuat && kotak.semua.length === 0 ? (
        <StatusAsync status="memuat" kosong={false} salah="" cobaLagi={kotak.segarkan} offline={!navigator.onLine}>{() => null}</StatusAsync>
      ) : daftar.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            {cari.trim() !== ''
              ? kotak.gagal.length > 0
                ? 'Tidak ada kecocokan pada sumber yang berhasil dimuat. Data belum lengkap.'
                : 'Tidak ada yang cocok dengan pencarian ini.'
              : kotak.gagal.some((g) => tab === 'semua' || g === tab)
                ? 'Daftar ini belum dapat dipastikan karena ada sumber yang gagal dimuat.'
              : tab === 'semua'
                ? 'Tidak ada item yang menunggu keputusan.'
                : tab === 'pengajuan'
                  ? 'Tidak ada pengajuan yang menunggu.'
                : `Tidak ada ${labelJenis(tab).toLowerCase()} yang menunggu.`}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(300px,0.8fr)_minmax(0,1.4fr)]">
          <section aria-label="Daftar menunggu" className={`${pilihan ? 'hidden lg:block' : ''} ${cardVariants()} p-3 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto`}>
            <p className="px-2 pb-3 pt-1 text-sm font-semibold text-ink">Menunggu · {daftar.length}</p>
            <ul className="flex flex-col gap-1.5">
              {daftar.map((i) => (
                <BarisDaftar
                  key={kunciItem(i)}
                  item={i}
                  aktif={panel?.id === i.id && panel.jenis === i.jenis}
                  pilih={() => setPilihanId(i.id)}
                  centang={pilihBanyak ? { dicentang: terpilih.has(kunciItem(i)), ubah: () => sentuhPilih(i) } : undefined}
                  tanpaKepala={adalahTanpaKepala(i)}
                />
              ))}
            </ul>
          </section>

          {panel && (
            <section aria-label="Detail keputusan" className={`${pilihan ? '' : 'hidden lg:flex'} ${cardVariants()} flex flex-col gap-5 lg:p-6`}>
              <Button variant="ghost" size="sm" onClick={() => setPilihanId(null)} className="self-start lg:hidden">
                <ArrowLeft size={18} aria-hidden />
                Kembali ke daftar
              </Button>
              <div className="flex items-start gap-4 border-b border-hairline pb-4">
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-surface text-base font-semibold text-slate">
                  {inisial(panel.nama)}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h2 className="text-ink text-lg font-bold lg:text-xl">{labelJenis(panel.jenis)}</h2>
                  <p className="truncate text-base font-semibold text-ink">{panel.nama}{panel.divisi !== '' ? ` · ${panel.divisi}` : ''}</p>
                  <p className="text-sm text-steel">
                    {panel.tanggal !== '' ? labelTanggalPanjang(panel.tanggal) : 'Data diri'}
                    {lamaMenunggu(panel.waktu) !== '' ? ` · menunggu ${lamaMenunggu(panel.waktu)}` : ''}
                  </p>
                </div>
              </div>
              {panel.jenis === 'absen' && <PanelAbsen key={panel.id} item={panel.asli} selesai={selesai} />}
              {panel.jenis === 'pengajuan' && <PanelPengajuan key={panel.id} item={panel.asli} selesai={selesai} />}
              {panel.jenis === 'lembur' && <PanelLembur key={panel.id} item={panel.asli} selesai={selesai} />}
              {panel.jenis === 'klaim' && <PanelKlaim key={panel.id} item={panel.asli} selesai={selesai} />}
              {panel.jenis === 'dw' && <PanelDw key={panel.id} item={panel.asli} selesai={selesai} />}
              {(panel.jenis === 'koreksi' || panel.jenis === 'ubah' || panel.jenis === 'profil') && (
                <PanelLembar item={panel} buka={() => setLembar(panel)} />
              )}
            </section>
          )}
        </div>
      )}

      <LembarPutusanKoreksi
        id={lembar?.jenis === 'koreksi' ? lembar.id : null}
        pemeriksa="kelola"
        tutup={() => setLembar(null)}
        segarkan={kotak.segarkan}
      />
      <LembarPutusanUbah
        id={lembar?.jenis === 'ubah' ? lembar.id : null}
        pemeriksa="kelola"
        tutup={() => setLembar(null)}
        segarkan={kotak.segarkan}
      />
      <LembarPutusanProfil id={lembar?.jenis === 'profil' ? lembar.id : null} tutup={() => setLembar(null)} segarkan={kotak.segarkan} />
    </div>
  );
}
