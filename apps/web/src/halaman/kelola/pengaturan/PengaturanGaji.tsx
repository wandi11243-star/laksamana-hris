import { useEffect, useRef, useState } from 'react';
import {
  Bank,
  CalendarDots,
  CurrencyCircleDollar,
  Hourglass,
  Plus,
  Receipt,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Switch } from '@/komponen/ui/switch';
import { muatPengaturan, simpanPengaturan, type PengaturanServer } from '../../../lib/payroll-api';
import {
  type BarisTer,
  type PengaturanPayroll,
} from '../../../lib/payroll/pengaturan';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { StatusAsync, useDaring } from '../../../komponen/StatusAsync';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { PengaturanKomponen } from '../PengaturanKomponen';
import { PengaturanPergantianGaji } from '../PengaturanPergantianGaji';
import { KartuPertanyaan } from './KartuPertanyaan';

type ModalGaji = 'hariKerja' | 'jamThr' | 'bank' | 'denda' | 'pajakBpjs' | null;

const PERINGATAN_DRAF =
  'Perubahan pengaturan payroll akan menggugurkan persetujuan draf yang berjalan. Draf perlu disetujui ulang oleh Finance.';

export function PengaturanGaji() {
  const q = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const daring = useDaring();
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';

  const [modal, setModal] = useState<ModalGaji>(null);
  const [salahModal, setSalahModal] = useState('');
  const [okHalaman, setOkHalaman] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const galatRef = useRef<HTMLParagraphElement | null>(null);

  // Draft state for Hari kerja & pembulatan
  const [dHariKerja, setDHariKerja] = useState<string>('26');
  const [dPembulatan, setDPembulatan] = useState<PengaturanPayroll['pembulatan']>('ratusan');

  // Draft state for Tarif jam & THR
  const [dPembagiJam, setDPembagiJam] = useState<string>('173');
  const [dThrHMinus, setDThrHMinus] = useState<string>('7');

  // Draft state for Bank
  const [dDaftarBank, setDDaftarBank] = useState<string[]>([]);
  const [dBankUtama, setDBankUtama] = useState<string>('');
  const [bankBaru, setBankBaru] = useState<string>('');

  // Draft state for Denda probation
  const [dDendaAktif, setDDendaAktif] = useState<boolean>(true);
  const [dTelatRupiah, setDTelatRupiah] = useState<string>('0');
  const [dAlpaRupiah, setDAlpaRupiah] = useState<string>('0');

  // Draft state for Pajak & BPJS
  const [dPajakAktif, setDPajakAktif] = useState<boolean>(false);
  const [dBpjsAktif, setDBpjsAktif] = useState<boolean>(false);
  const [dTerPerTahun, setDTerPerTahun] = useState<PengaturanPayroll['terPerTahun']>([]);
  const [dBpjsPerTahun, setDBpjsPerTahun] = useState<PengaturanPayroll['bpjsPerTahun']>([]);

  const [snapshotModal, setSnapshotModal] = useState<string | null>(null);

  const draftSekarang = () => ({
    dHariKerja, dPembulatan, dPembagiJam, dThrHMinus, dDaftarBank, dBankUtama, bankBaru,
    dDendaAktif, dTelatRupiah, dAlpaRupiah, dPajakAktif, dBpjsAktif, dTerPerTahun, dBpjsPerTahun,
  });

  // Snapshot only when a modal opens; subsequent draft edits must not reset it.
  useEffect(() => {
    if (modal === null) {
      setSnapshotModal(null);
      return;
    }
    setSnapshotModal(JSON.stringify(draftSekarang()));
  }, [modal]);

  useEffect(() => {
    if (salahModal !== '') galatRef.current?.focus();
  }, [salahModal]);

  const tutupModal = () => {
    setModal(null);
    setSalahModal('');
  };

  const kotorModal = modal !== null && snapshotModal !== null && JSON.stringify(draftSekarang()) !== snapshotModal;
  const cegah = useTanyaBuang(modal !== null, kotorModal, sibuk, tutupModal);
  const konfirmasiBuang = cegah.mintaTutup;

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-[20px] font-semibold tracking-tight text-ink">Gaji dan komponen</h2>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah="Gagal memuat pengaturan payroll."
          cobaLagi={() => q.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const p: PengaturanServer = q.data;

  // --- Open Modals ---
  const bukaModalHariKerja = () => {
    setSalahModal('');
    setDHariKerja(String(p.hariKerjaSebulan));
    setDPembulatan(p.pembulatan);
    setModal('hariKerja');
  };

  const bukaModalJamThr = () => {
    setSalahModal('');
    setDPembagiJam(String(p.pembagiJam));
    setDThrHMinus(String(p.thrHMinus));
    setModal('jamThr');
  };

  const bukaModalBank = () => {
    setSalahModal('');
    setDDaftarBank([...p.daftarBank]);
    setDBankUtama(p.bankUtama);
    setBankBaru('');
    setModal('bank');
  };

  const bukaModalDenda = () => {
    setSalahModal('');
    setDDendaAktif(p.dendaProbation.aktif);
    setDTelatRupiah(String(p.dendaProbation.telatPerKejadian));
    setDAlpaRupiah(String(p.dendaProbation.alpaPerHari));
    setModal('denda');
  };

  const bukaModalPajakBpjs = () => {
    setSalahModal('');
    setDPajakAktif(p.pajakAktif);
    setDBpjsAktif(p.bpjsAktif);
    setDTerPerTahun(JSON.parse(JSON.stringify(p.terPerTahun)));
    setDBpjsPerTahun(JSON.parse(JSON.stringify(p.bpjsPerTahun)));
    setModal('pajakBpjs');
  };

  // --- Save Handlers (Each sends ONLY its own keys) ---
  const simpanHariKerja = async () => {
    const hk = Number(dHariKerja);
    if (!Number.isInteger(hk) || hk < 1 || hk > 31) {
      setSalahModal('Hari kerja sebulan harus berupa angka bulat 1 sampai 31.');
      return;
    }
    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({ hariKerjaSebulan: hk, pembulatan: dPembulatan });
      tutupModal();
      setOkHalaman(`Pengaturan hari kerja dan pembulatan tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanJamThr = async () => {
    const pj = Number(dPembagiJam);
    const thr = Number(dThrHMinus);
    if (!Number.isFinite(pj) || pj < 1) {
      setSalahModal('Pembagi jam harus lebih besar dari 0.');
      return;
    }
    if (!Number.isInteger(thr) || thr < 0 || thr > 30) {
      setSalahModal('THR cair H- harus berupa angka 0 sampai 30 hari.');
      return;
    }
    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({ pembagiJam: pj, thrHMinus: thr });
      tutupModal();
      setOkHalaman(`Pengaturan tarif jam dan THR tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanBank = async () => {
    const bersih = dDaftarBank.map((b) => b.trim()).filter((b) => b !== '');
    if (bersih.length === 0) {
      setSalahModal('Daftar bank tidak boleh kosong. Tambahkan minimal 1 bank.');
      return;
    }
    const utama = dBankUtama.trim() || bersih[0] || '';
    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({ daftarBank: bersih, bankUtama: utama });
      tutupModal();
      setOkHalaman(`Pengaturan daftar bank tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  const tambahBankBaru = () => {
    const t = bankBaru.trim();
    if (!t) return;
    if (dDaftarBank.some((b) => b.toLowerCase() === t.toLowerCase())) {
      setSalahModal(`Bank "${t}" sudah ada dalam daftar.`);
      return;
    }
    setSalahModal('');
    const update = [...dDaftarBank, t];
    setDDaftarBank(update);
    if (!dBankUtama) setDBankUtama(t);
    setBankBaru('');
  };

  const hapusBank = (nama: string) => {
    const update = dDaftarBank.filter((b) => b !== nama);
    setDDaftarBank(update);
    if (dBankUtama === nama) {
      setDBankUtama(update[0] ?? '');
    }
  };

  const simpanDenda = async () => {
    const telat = Number(dTelatRupiah);
    const alpa = Number(dAlpaRupiah);
    if (isNaN(telat) || telat < 0 || isNaN(alpa) || alpa < 0) {
      setSalahModal('Nominal denda tidak boleh negatif.');
      return;
    }
    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({
        dendaProbation: {
          aktif: dDendaAktif,
          telatPerKejadian: telat,
          alpaPerHari: alpa,
        },
      });
      tutupModal();
      setOkHalaman(`Pengaturan denda probation tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanPajakBpjs = async () => {
    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({
        pajakAktif: dPajakAktif,
        bpjsAktif: dBpjsAktif,
        terPerTahun: dTerPerTahun,
        bpjsPerTahun: dBpjsPerTahun,
      });
      tutupModal();
      setOkHalaman(`Pengaturan Pajak dan BPJS tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6 xl:max-w-none">
      <div>
        <div className="flex items-center gap-2">
          <Badge variant="netral">
            {p.versi > 0 ? `Versi ${p.versi}` : 'Belum pernah disimpan'}
          </Badge>
        </div>
        <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-ink">Gaji dan komponen</h2>
        <p className="mt-1 text-sm text-steel">
          Katalog komponen gaji, aturan pergantian gaji di tengah bulan, hari kerja standar, denda, serta pajak dan BPJS.
        </p>
      </div>

      {okHalaman !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{okHalaman}</p>}

      {/* 1. Komponen Gaji */}
      <PengaturanKomponen />

      {/* 2. Pergantian Gaji di Tengah Bulan */}
      <PengaturanPergantianGaji />

      {/* 3. Hari Kerja dan Pembulatan */}
      <KartuPertanyaan
        tint="bg-teal-light"
        ikon={<CalendarDots size={20} weight="duotone" aria-hidden />}
        judul="Berapa hari kerja sebulan dan bagaimana pembulatan gaji?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              {p.hariKerjaSebulan} hari kerja sebulan · Pembulatan THP:{' '}
              {p.pembulatan === 'ratusan'
                ? 'Ratusan (Rp 100)'
                : p.pembulatan === 'ribu'
                  ? 'Ribu (Rp 1.000)'
                  : 'Tanpa pembulatan'}
            </p>
            <p className="text-xs text-steel">
              Periode gaji selalu tanggal 1 sampai akhir bulan kalender.
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">
              Upah harian kompensasi: (Pokok + Tunjangan Tetap) ÷ {p.hariKerjaSebulan} hari.
            </p>
            <p className="mt-1 text-steel">
              Hari kerja sebulan juga dipakai sebagai acuan perhitungan prorata untuk kru tanpa roster jadwal.
            </p>
          </div>
        }
        onUbah={bukaModalHariKerja}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* 4. Tarif Jam dan THR */}
      <KartuPertanyaan
        tint="bg-sky-light"
        ikon={<Hourglass size={20} weight="duotone" aria-hidden />}
        judul="Berapa pembagi jam kerja dan kapan THR dicairkan?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              Pembagi jam: {p.pembagiJam} jam · THR cair H-{p.thrHMinus} hari sebelum lebaran
            </p>
            <p className="text-xs text-steel">
              Pembagi jam dipakai untuk audit/validasi upah per jam, bukan tarif lembur.
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">Acuan audit jam kerja: {p.pembagiJam} jam/bulan.</p>
            <p className="mt-1 text-steel">
              THR ikut gaji bulan yang berada dalam {p.thrHMinus} hari sebelum Hari Raya.
            </p>
          </div>
        }
        onUbah={bukaModalJamThr}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* 5. Daftar Bank */}
      <KartuPertanyaan
        tint="bg-yellow-light"
        ikon={<Bank size={20} weight="duotone" aria-hidden />}
        judul="Bank apa saja yang tersedia untuk transfer gaji?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              Bank utama: <span className="font-semibold">{p.bankUtama}</span>
            </p>
            <p className="text-xs text-steel">
              {p.daftarBank.length} bank terdaftar: {p.daftarBank.join(', ')}
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">Pilihan bank pada formulir Struktur Gaji karyawan.</p>
          </div>
        }
        onUbah={bukaModalBank}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* 6. Denda Probation */}
      <KartuPertanyaan
        tint="bg-rose-light"
        ikon={<Receipt size={20} weight="duotone" aria-hidden />}
        judul="Apakah berlaku denda keterlambatan dan alpa untuk kru probation?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              {p.dendaProbation.aktif
                ? `Aktif · Telat: Rp${p.dendaProbation.telatPerKejadian.toLocaleString('id-ID')} · Alpa: Rp${p.dendaProbation.alpaPerHari.toLocaleString('id-ID')}`
                : 'Mati (tanpa denda probation)'}
            </p>
            <p className="text-xs text-steel">
              Denda hanya untuk kru probation; kru yang sudah lulus tidak dikenai denda ini.
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">
              {p.dendaProbation.aktif
                ? `Kru masa probation dipotong Rp${p.dendaProbation.telatPerKejadian.toLocaleString('id-ID')} tiap telat dan Rp${p.dendaProbation.alpaPerHari.toLocaleString('id-ID')} tiap alpa.`
                : 'Denda keterlambatan dan alpa tidak diaktifkan.'}
            </p>
            <p className="mt-1 text-steel">
              Potongan ini dihitung otomatis oleh mesin payroll dan tercantum pada slip gaji bulanan.
            </p>
          </div>
        }
        onUbah={bukaModalDenda}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* 7. Pajak dan BPJS */}
      <KartuPertanyaan
        tint="bg-surface-pricing"
        ikon={<CurrencyCircleDollar size={20} weight="duotone" aria-hidden />}
        judul="Bagaimana pengaturan perhitungan PPh 21 dan BPJS?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              PPh 21 (TER): {p.pajakAktif ? 'Aktif' : 'Mati'} · BPJS: {p.bpjsAktif ? 'Aktif' : 'Mati'}
            </p>
            <p className="text-xs text-steel">
              Saat mati, draf gaji tidak menghitung keduanya. Slip yang sudah terkunci tidak berubah.
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">
              {p.pajakAktif && p.bpjsAktif
                ? 'Pajak PPh 21 tarif TER dan iuran BPJS Ketenagakerjaan/Kesehatan aktif.'
                : p.pajakAktif
                  ? 'Hanya PPh 21 TER yang aktif. BPJS tidak dihitung.'
                  : p.bpjsAktif
                    ? 'Hanya BPJS yang aktif. PPh 21 tidak dihitung.'
                    : 'Perhitungan pajak dan BPJS dinonaktifkan di sistem.'}
            </p>
          </div>
        }
        onUbah={bukaModalPajakBpjs}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* --- Modal 1: Hari Kerja & Pembulatan --- */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'hariKerja'}
        tutup={konfirmasiBuang}
        judul="Ubah Hari Kerja & Pembulatan"
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
          >
            <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
            <p>{PERINGATAN_DRAF}</p>
          </div>

          <Label>
            Hari kerja sebulan
            <Input
              type="number"
              min={1}
              max={31}
              value={dHariKerja}
              onChange={(e) => setDHariKerja(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Dipakai untuk kru tanpa jadwal dan upah harian kompensasi cuti. Standar 26 hari.
            </span>
          </Label>

          <Label>
            Pembulatan gaji (THP)
            <NativeSelect
              value={dPembulatan}
              onChange={(e) => setDPembulatan(e.target.value as PengaturanPayroll['pembulatan'])}
              aria-label="Pembulatan gaji"
            >
              <option value="ratusan">Ratusan (Rp 100)</option>
              <option value="ribu">Ribu (Rp 1.000)</option>
              <option value="tanpa">Tanpa pembulatan</option>
            </NativeSelect>
            <span className="text-xs font-normal text-steel">
              Contoh Rp 4.500.250 dengan pembulatan ratusan menjadi Rp 4.500.300.
            </span>
          </Label>

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanHariKerja()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan setelan'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      {/* --- Modal 2: Jam & THR --- */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'jamThr'}
        tutup={konfirmasiBuang}
        judul="Ubah Tarif Jam & THR"
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
          >
            <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
            <p>{PERINGATAN_DRAF}</p>
          </div>

          <Label>
            Pembagi gaji per jam
            <Input
              type="number"
              min={1}
              value={dPembagiJam}
              onChange={(e) => setDPembagiJam(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Acuan Depnaker umumnya 173 jam/bulan. Dipakai untuk validasi/audit upah, bukan tarif bayar lembur.
            </span>
          </Label>

          <Label>
            THR cair H- (hari sebelum hari raya)
            <Input
              type="number"
              min={0}
              max={30}
              value={dThrHMinus}
              onChange={(e) => setDThrHMinus(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Batas waktu pencairan tunjangan hari raya ke karyawan. Standar 7 hari.
            </span>
          </Label>

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanJamThr()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan setelan'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      {/* --- Modal 3: Bank List (Per Row Add/Remove) --- */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'bank'}
        tutup={konfirmasiBuang}
        judul="Ubah Daftar Bank Transfer"
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
          >
            <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
            <p>{PERINGATAN_DRAF}</p>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-ink">Daftar bank yang tersedia</span>
            {dDaftarBank.length === 0 ? (
              <p className="text-xs text-steel">Belum ada bank dalam daftar.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {dDaftarBank.map((b) => (
                  <li
                    key={b}
                    className="flex items-center justify-between rounded-xl border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <span className="font-medium">{b}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => hapusBank(b)}
                      aria-label={`Hapus bank ${b}`}
                      className="text-destructive hover:bg-destructive/10"
                    >
                      <Trash size={16} aria-hidden />
                      Hapus
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-2 flex gap-2">
              <Input
                value={bankBaru}
                onChange={(e) => setBankBaru(e.target.value)}
                placeholder="Nama bank baru, mis. BSI"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    tambahBankBaru();
                  }
                }}
              />
              <Button
                variant="outline"
                onClick={tambahBankBaru}
                disabled={!bankBaru.trim()}
                className="shrink-0 gap-1"
              >
                <Plus size={16} aria-hidden />
                Tambah
              </Button>
            </div>
          </div>

          <Label>
            Bank utama (rekening operasional perusahaan)
            <NativeSelect
              value={dBankUtama}
              onChange={(e) => setDBankUtama(e.target.value)}
              aria-label="Pilih bank utama"
            >
              {dDaftarBank.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </NativeSelect>
            <span className="text-xs font-normal text-steel">
              Karyawan dengan rekening bank utama ini tidak dikenakan biaya transfer antarbank.
            </span>
          </Label>

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanBank()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan daftar bank'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      {/* --- Modal 4: Denda Probation --- */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'denda'}
        tutup={konfirmasiBuang}
        judul="Ubah Aturan Denda Probation"
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
          >
            <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
            <p>{PERINGATAN_DRAF}</p>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-hairline bg-surface p-3.5">
            <div>
              <p className="text-sm font-semibold text-ink">Aktifkan denda khusus probation</p>
              <p className="text-xs text-steel">Hanya dikenakan bagi kru dengan status kerja probation.</p>
            </div>
            <Switch
              isSelected={dDendaAktif}
              onChange={setDDendaAktif}
              aria-label="Aktifkan denda probation"
            />
          </div>

          <Label>
            Denda telat per kejadian (Rp)
            <Input
              type="number"
              min={0}
              value={dTelatRupiah}
              onChange={(e) => setDTelatRupiah(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Dikenakan setiap kali kru probation absen masuk melewati batas toleransi shift.
            </span>
          </Label>

          <Label>
            Denda alpa per hari (Rp)
            <Input
              type="number"
              min={0}
              value={dAlpaRupiah}
              onChange={(e) => setDAlpaRupiah(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Dikenakan setiap hari kerja yang tidak dihadiri tanpa keterangan izin sah.
            </span>
          </Label>

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanDenda()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan denda'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      {/* --- Modal 5: Pajak & BPJS (Lebar) --- */}
      <LembarBawah
        pusat
        ukuran="lebar"
        sibuk={sibuk}
        terbuka={modal === 'pajakBpjs'}
        tutup={konfirmasiBuang}
        judul="Ubah Sakelar Pajak dan BPJS"
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
          >
            <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
            <p>{PERINGATAN_DRAF}</p>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-hairline bg-surface p-3.5">
            <Checkbox isSelected={dPajakAktif} onChange={setDPajakAktif}>
              Hitung PPh 21 (TER bulanan)
            </Checkbox>
            <Checkbox isSelected={dBpjsAktif} onChange={setDBpjsAktif}>
              Hitung BPJS Ketenagakerjaan &amp; Kesehatan
            </Checkbox>
          </div>

          {dPajakAktif && (
            <div className="flex flex-col gap-3 rounded-xl border border-hairline p-4">
              <h3 className="font-semibold text-ink">Tabel Tarif Efektif Rata-rata (TER) PPh 21</h3>
              <p className="text-xs text-steel">
                Tabel TER mengikuti kategori PTKP (A, B, C) sesuai PP Nomor 58 Tahun 2023.
              </p>
              {dTerPerTahun.map((t, ti) => (
                <div key={ti} className="flex flex-col gap-2 rounded-lg border border-hairline-soft bg-surface/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-ink">Tahun Pajak {t.tahun}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDTerPerTahun(dTerPerTahun.filter((_, i) => i !== ti))}
                      className="text-destructive hover:bg-destructive/10"
                    >
                      <Trash size={16} aria-hidden /> Hapus tahun
                    </Button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {t.baris.map((b, bi) => (
                      <div key={bi} className="grid grid-cols-1 gap-2 md:grid-cols-[100px_1fr_120px_auto]">
                        <Label>
                          Kategori
                          <NativeSelect
                            value={b.kategori}
                            onChange={(e) => {
                              const kat = e.target.value as BarisTer['kategori'];
                              setDTerPerTahun(
                                dTerPerTahun.map((item, i) =>
                                  i === ti
                                    ? { ...item, baris: item.baris.map((row, j) => (j === bi ? { ...row, kategori: kat } : row)) }
                                    : item
                                )
                              );
                            }}
                          >
                            <option value="A">A</option>
                            <option value="B">B</option>
                            <option value="C">C</option>
                          </NativeSelect>
                        </Label>
                        <Label>
                          Penghasilan sampai (Rp)
                          <Input
                            type="number"
                            min={0}
                            value={b.penghasilanSampai}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setDTerPerTahun(
                                dTerPerTahun.map((item, i) =>
                                  i === ti
                                    ? { ...item, baris: item.baris.map((row, j) => (j === bi ? { ...row, penghasilanSampai: val } : row)) }
                                    : item
                                )
                              );
                            }}
                          />
                        </Label>
                        <Label>
                          Tarif (%)
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step="any"
                            value={b.tarifPersen}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setDTerPerTahun(
                                dTerPerTahun.map((item, i) =>
                                  i === ti
                                    ? { ...item, baris: item.baris.map((row, j) => (j === bi ? { ...row, tarifPersen: val } : row)) }
                                    : item
                                )
                              );
                            }}
                          />
                        </Label>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="self-end text-destructive"
                          onClick={() => {
                            setDTerPerTahun(
                              dTerPerTahun.map((item, i) =>
                                i === ti
                                  ? { ...item, baris: item.baris.filter((_, j) => j !== bi) }
                                  : item
                              )
                            );
                          }}
                        >
                          <Trash size={16} aria-hidden />
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-fit"
                      onClick={() => {
                        setDTerPerTahun(
                          dTerPerTahun.map((item, i) =>
                            i === ti
                              ? {
                                  ...item,
                                  baris: [
                                    ...item.baris,
                                    { kategori: 'A', penghasilanSampai: 0, tarifPersen: 0 },
                                  ],
                                }
                              : item
                          )
                        );
                      }}
                    >
                      <Plus size={16} aria-hidden /> Tambah baris tarif
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {dBpjsAktif && (
            <div className="flex flex-col gap-3 rounded-xl border border-hairline p-4">
              <h3 className="font-semibold text-ink">Tabel Tarif dan Batas Iuran BPJS</h3>
              {dBpjsPerTahun.map((t, ti) => (
                <div key={ti} className="flex flex-col gap-2 rounded-lg border border-hairline-soft bg-surface/50 p-3">
                  <span className="font-semibold text-sm text-ink">Tahun {t.tahun}</span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                    <Label>
                      Kesehatan karyawan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.kesehatanPersenKaryawan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, kesehatanPersenKaryawan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      Kesehatan perusahaan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.kesehatanPersenPerusahaan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, kesehatanPersenPerusahaan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      Batas upah kesehatan (Rp)
                      <Input
                        type="number"
                        min={0}
                        value={t.batasUpahKesehatan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, batasUpahKesehatan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      JHT karyawan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.jhtPersenKaryawan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, jhtPersenKaryawan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      JHT perusahaan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.jhtPersenPerusahaan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, jhtPersenPerusahaan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      JP karyawan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.jpPersenKaryawan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, jpPersenKaryawan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      JP perusahaan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.jpPersenPerusahaan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, jpPersenPerusahaan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      Batas upah JP (Rp)
                      <Input
                        type="number"
                        min={0}
                        value={t.batasUpahJp}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, batasUpahJp: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      JKK perusahaan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.jkkPersenPerusahaan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, jkkPersenPerusahaan: val } : item))
                          );
                        }}
                      />
                    </Label>
                    <Label>
                      JKM perusahaan (%)
                      <Input
                        type="number"
                        step="any"
                        value={t.jkmPersenPerusahaan}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setDBpjsPerTahun(
                            dBpjsPerTahun.map((item, i) => (i === ti ? { ...item, jkmPersenPerusahaan: val } : item))
                          );
                        }}
                      />
                    </Label>
                  </div>
                </div>
              ))}
            </div>
          )}

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanPajakBpjs()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan Pajak & BPJS'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>
    </div>
  );
}
