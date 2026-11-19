import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Clock,
  Plus,
  Receipt,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import type { JabatanResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Badge } from '@/komponen/ui/badge';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { klien } from '../../../lib/api';
import { muatPengaturan, simpanPengaturan, type PengaturanServer } from '../../../lib/payroll-api';
import type { KategoriKlaim } from '../../../lib/payroll/pengaturan';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { StatusAsync, useDaring } from '../../../komponen/StatusAsync';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { KartuPertanyaan } from './KartuPertanyaan';

type ModalLemburKlaim = 'lembur' | 'jabatan' | 'plafon' | null;

const PERINGATAN_DRAF =
  'Perubahan pengaturan payroll akan menggugurkan persetujuan draf yang berjalan. Draf perlu disetujui ulang oleh Finance.';

const LABEL_KATEGORI: Record<KategoriKlaim, string> = {
  bbm: 'BBM',
  parkir: 'Parkir',
  atk: 'ATK',
  medis: 'Medis',
  dinas: 'Dinas',
};

const DAFTAR_KATEGORI: KategoriKlaim[] = ['bbm', 'parkir', 'atk', 'medis', 'dinas'];

export function PengaturanLemburKlaim() {
  const q = useQueryAman(['payroll-pengaturan'], muatPengaturan);
  const jabatanQ = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'));
  const daring = useDaring();
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';

  const [modal, setModal] = useState<ModalLemburKlaim>(null);
  const [salahModal, setSalahModal] = useState('');
  const [okHalaman, setOkHalaman] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const galatRef = useRef<HTMLParagraphElement | null>(null);

  // Draft state for Aturan Lembur
  const [dTarifLemburJam, setDTarifLemburJam] = useState<string>('10000');
  const [dMaksLemburJamHari, setDMaksLemburJamHari] = useState<string>('4');
  const [dOvertimeLeaveJam, setDOvertimeLeaveJam] = useState<string>('10');
  const [dOvertimeLeaveBerlakuBulan, setDOvertimeLeaveBerlakuBulan] = useState<string>('3');

  // Draft state for Jabatan Boleh Lembur
  const [dJabatanEligible, setDJabatanEligible] = useState<string[]>([]);
  const [pilihJabatan, setPilihJabatan] = useState<string>('');

  // Draft state for Plafon Klaim
  const [dPlafonKlaim, setDPlafonKlaim] = useState<Record<KategoriKlaim, number>>({
    bbm: 0,
    parkir: 200000,
    atk: 0,
    medis: 0,
    dinas: 0,
  });

  const [snapshotModal, setSnapshotModal] = useState<string | null>(null);

  const draftSekarang = () => ({
    dTarifLemburJam, dMaksLemburJamHari, dOvertimeLeaveJam, dOvertimeLeaveBerlakuBulan,
    dJabatanEligible, pilihJabatan, dPlafonKlaim,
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
        <h2 className="text-[20px] font-semibold tracking-tight text-ink">Lembur dan klaim</h2>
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

  // Open modals
  const bukaModalLembur = () => {
    setSalahModal('');
    setDTarifLemburJam(String(p.tarifLemburJam));
    setDMaksLemburJamHari(String(p.maksLemburJamHari));
    setDOvertimeLeaveJam(String(p.overtimeLeaveJam));
    setDOvertimeLeaveBerlakuBulan(String(p.overtimeLeaveBerlakuBulan));
    setModal('lembur');
  };

  const bukaModalJabatan = () => {
    setSalahModal('');
    setDJabatanEligible([...p.jabatanEligible]);
    setPilihJabatan('');
    setModal('jabatan');
  };

  const bukaModalPlafon = () => {
    setSalahModal('');
    setDPlafonKlaim({ ...p.plafonKlaim });
    setModal('plafon');
  };

  // Save Handlers
  const simpanLembur = async () => {
    const tarif = Number(dTarifLemburJam);
    const maks = Number(dMaksLemburJamHari);
    const otLeaveJam = Number(dOvertimeLeaveJam);
    const otBerlaku = Number(dOvertimeLeaveBerlakuBulan);

    if (isNaN(tarif) || tarif < 0) {
      setSalahModal('Tarif lembur tidak boleh bernilai negatif.');
      return;
    }
    if (isNaN(maks) || maks < 1) {
      setSalahModal('Maksimal lembur per hari minimal 1 jam.');
      return;
    }
    if (isNaN(otLeaveJam) || otLeaveJam < 1) {
      setSalahModal('Jam lembur untuk 1 hari off minimal 1 jam.');
      return;
    }
    if (isNaN(otBerlaku) || otBerlaku < 1) {
      setSalahModal('Masa berlaku hari off minimal 1 bulan.');
      return;
    }

    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({
        tarifLemburJam: tarif,
        maksLemburJamHari: maks,
        overtimeLeaveJam: otLeaveJam,
        overtimeLeaveBerlakuBulan: otBerlaku,
      });
      tutupModal();
      setOkHalaman(`Pengaturan aturan lembur tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan lembur.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanJabatan = async () => {
    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({
        jabatanEligible: dJabatanEligible,
      });
      tutupModal();
      setOkHalaman(`Daftar jabatan boleh lembur tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan jabatan.');
    } finally {
      setSibuk(false);
    }
  };

  const tambahJabatanBaris = () => {
    const t = pilihJabatan.trim();
    if (!t) return;
    if (dJabatanEligible.includes(t)) {
      setSalahModal(`Jabatan "${t}" sudah ada dalam daftar.`);
      return;
    }
    setSalahModal('');
    setDJabatanEligible([...dJabatanEligible, t]);
    setPilihJabatan('');
  };

  const hapusJabatanBaris = (nama: string) => {
    setDJabatanEligible(dJabatanEligible.filter((j) => j !== nama));
  };

  const simpanPlafon = async () => {
    setSibuk(true);
    setSalahModal('');
    try {
      const hasil = await simpanPengaturan({
        plafonKlaim: dPlafonKlaim,
      });
      tutupModal();
      setOkHalaman(`Pengaturan plafon klaim tersimpan (versi ${hasil.versi}).`);
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan plafon.');
    } finally {
      setSibuk(false);
    }
  };

  const masterJabatan = (jabatanQ.data?.jabatan ?? []).map((j) => j.nama);
  const sisaPilihanJabatan = masterJabatan.filter((j) => !dJabatanEligible.includes(j));

  return (
    <div className="flex max-w-3xl flex-col gap-6 xl:max-w-none">
      <div>
        <div className="flex items-center gap-2">
          <Badge variant="netral">
            {p.versi > 0 ? `Versi ${p.versi}` : 'Belum pernah disimpan'}
          </Badge>
        </div>
        <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-ink">Lembur dan klaim</h2>
        <p className="mt-1 text-sm text-steel">
          Tarif lembur per jam, batas maksimal per hari, jabatan yang berhak lembur, dan plafon klaim per bulan.
        </p>
      </div>

      {okHalaman !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{okHalaman}</p>}

      {/* 1. Aturan Lembur */}
      <KartuPertanyaan
        tint="bg-teal-light"
        ikon={<Clock size={20} weight="duotone" aria-hidden />}
        judul="Bagaimana aturan tarif dan batas jam lembur?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              Tarif: Rp{p.tarifLemburJam.toLocaleString('id-ID')}/jam · Maksimal {p.maksLemburJamHari} jam/hari
            </p>
            <p className="text-xs text-steel">
              Kompensasi off: {p.overtimeLeaveJam} jam lembur = 1 hari off (berlaku {p.overtimeLeaveBerlakuBulan} bulan).
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">
              Uang lembur dihitung: {p.tarifLemburJam.toLocaleString('id-ID')} × jam lembur yang disetujui.
            </p>
            <p className="mt-1 text-steel">
              Kru dapat memilih kompensasi hari libur pengganti jika total jam mencapai {p.overtimeLeaveJam} jam.
            </p>
          </div>
        }
        onUbah={bukaModalLembur}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* 2. Jabatan Boleh Lembur */}
      <KartuPertanyaan
        tint="bg-yellow-light"
        ikon={<Briefcase size={20} weight="duotone" aria-hidden />}
        judul="Jabatan apa saja yang boleh mengajukan lembur?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              {p.jabatanEligible.length === 0
                ? 'Semua jabatan boleh lembur (tidak ada pembatasan)'
                : `${p.jabatanEligible.length} jabatan terpilih`}
            </p>
            <p className="text-xs text-steel">
              {p.jabatanEligible.length > 0 ? p.jabatanEligible.join(', ') : 'Belum dibatasi per jabatan.'}
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">
              {p.jabatanEligible.length === 0
                ? 'Semua kru diizinkan mengajukan lembur.'
                : `Hanya kru dengan jabatan: ${p.jabatanEligible.join(', ')} yang dapat mengajukan.`}
            </p>
            <p className="mt-1 text-steel">
              Daftar kosong berarti seluruh jabatan di Organisasi berhak mengajukan form lembur.
            </p>
          </div>
        }
        onUbah={bukaModalJabatan}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* 3. Plafon Klaim */}
      <KartuPertanyaan
        tint="bg-rose-light"
        ikon={<Receipt size={20} weight="duotone" aria-hidden />}
        judul="Berapa batas plafon klaim pengeluaran per bulan?"
        jawab={
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">
              {DAFTAR_KATEGORI.map((k) => `${LABEL_KATEGORI[k]}: Rp${p.plafonKlaim[k].toLocaleString('id-ID')}`).join(' · ')}
            </p>
            <p className="text-xs text-steel">
              Plafon 0 berarti belum diatur (klaim kategori itu ditolak sampai HR mengisinya).
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {DAFTAR_KATEGORI.map((k) => (
                <div key={k} className="rounded-lg bg-canvas p-2 border border-hairline-soft">
                  <span className="text-xs text-steel block">{LABEL_KATEGORI[k]}</span>
                  <span className="font-semibold text-ink text-sm">
                    {p.plafonKlaim[k] > 0 ? `Rp${p.plafonKlaim[k].toLocaleString('id-ID')}` : 'Belum diatur'}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-steel text-xs">
              Kru tidak dapat mengajukan klaim melebihi akumulasi plafon dalam satu siklus bulan gaji.
            </p>
          </div>
        }
        onUbah={bukaModalPlafon}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* --- Modal 1: Ubah Aturan Lembur --- */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'lembur'}
        tutup={konfirmasiBuang}
        judul="Ubah Aturan Lembur"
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
            Tarif lembur per jam (Rp)
            <Input
              type="number"
              min={0}
              value={dTarifLemburJam}
              onChange={(e) => setDTarifLemburJam(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Nominal yang dibayarkan per jam lembur kru yang disetujui HR.
            </span>
          </Label>

          <Label>
            Maksimal lembur per hari (jam)
            <Input
              type="number"
              min={1}
              value={dMaksLemburJamHari}
              onChange={(e) => setDMaksLemburJamHari(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Batas pengajuan lembur yang dapat diajukan kru dalam satu hari kerja.
            </span>
          </Label>

          <Label>
            Jam lembur untuk 1 hari libur pengganti (off)
            <Input
              type="number"
              min={1}
              value={dOvertimeLeaveJam}
              onChange={(e) => setDOvertimeLeaveJam(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Akumulasi jam lembur yang dapat ditukarkan menjadi 1 hari libur.
            </span>
          </Label>

          <Label>
            Masa berlaku hari off (bulan)
            <Input
              type="number"
              min={1}
              value={dOvertimeLeaveBerlakuBulan}
              onChange={(e) => setDOvertimeLeaveBerlakuBulan(e.target.value)}
            />
            <span className="text-xs font-normal text-steel">
              Batas waktu kru menggunakan hak hari libur pengganti sebelum hangus.
            </span>
          </Label>

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanLembur()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan aturan lembur'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      {/* --- Modal 2: Jabatan Boleh Lembur (List Add/Remove per row) --- */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'jabatan'}
        tutup={konfirmasiBuang}
        judul="Ubah Jabatan Boleh Lembur"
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
            <span className="text-sm font-semibold text-ink">Daftar jabatan yang berhak lembur</span>
            <p className="text-xs text-steel">
              Kosong berarti seluruh jabatan diizinkan mengajukan lembur.
            </p>

            {dJabatanEligible.length === 0 ? (
              <div className="rounded-xl border border-dashed border-hairline p-3 text-center text-xs text-steel">
                Belum ada batasan: semua jabatan boleh lembur.
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {dJabatanEligible.map((j) => (
                  <li
                    key={j}
                    className="flex items-center justify-between rounded-xl border border-hairline bg-surface px-3 py-2 text-sm text-ink"
                  >
                    <span className="font-medium">{j}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => hapusJabatanBaris(j)}
                      aria-label={`Hapus jabatan ${j}`}
                      className="text-destructive hover:bg-destructive/10"
                    >
                      <Trash size={16} aria-hidden />
                      Hapus
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 flex gap-2">
              {sisaPilihanJabatan.length > 0 ? (
                <NativeSelect
                  value={pilihJabatan}
                  onChange={(e) => setPilihJabatan(e.target.value)}
                  aria-label="Pilih jabatan dari Organisasi"
                  className="flex-1"
                >
                  <option value="">Pilih jabatan...</option>
                  {sisaPilihanJabatan.map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </NativeSelect>
              ) : (
                <Input
                  value={pilihJabatan}
                  onChange={(e) => setPilihJabatan(e.target.value)}
                  placeholder="Ketik nama jabatan..."
                  className="flex-1"
                />
              )}
              <Button
                variant="outline"
                onClick={tambahJabatanBaris}
                disabled={!pilihJabatan.trim()}
                className="shrink-0 gap-1"
              >
                <Plus size={16} aria-hidden />
                Tambah
              </Button>
            </div>
          </div>

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanJabatan()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan jabatan'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      {/* --- Modal 3: Plafon Klaim --- */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'plafon'}
        tutup={konfirmasiBuang}
        judul="Ubah Plafon Klaim Bulanan"
      >
        <div className="flex flex-col gap-4">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-yellow-deep/40 bg-surface-yellow p-3 text-xs text-ink"
          >
            <WarningCircle size={18} className="mt-0.5 shrink-0 text-yellow-dark" aria-hidden />
            <p>{PERINGATAN_DRAF}</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {DAFTAR_KATEGORI.map((k) => (
              <Label key={k}>
                {LABEL_KATEGORI[k]} (Rp)
                <Input
                  type="number"
                  min={0}
                  value={dPlafonKlaim[k]}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    setDPlafonKlaim({ ...dPlafonKlaim, [k]: val >= 0 ? val : 0 });
                  }}
                />
                <span className="text-xs font-normal text-steel">
                  {k === 'parkir' ? 'Acuan Rp 200.000/bln' : '0 = belum diatur (ditolak)'}
                </span>
              </Label>
            ))}
          </div>

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanPlafon()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan plafon'}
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
