import { useEffect, useRef, useState } from 'react';
import { CalendarCheck, Coins } from '@phosphor-icons/react';
import { pesanError, type HrisSettings } from '@laksamana/api';
import { Link } from 'react-router';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Switch } from '@/komponen/ui/switch';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { AturanIzin } from '../AturanIzin';
import { KartuPertanyaan } from './KartuPertanyaan';

interface PengaturanCutiSettings {
  cutiBulananAktif?: boolean;
  cutiBulananMulai?: string;
  cutiHariPerBulan?: number;
  cutiPencairanAktif?: boolean;
  cutiBatasTerbawa?: number | null;
}

function formatBulanTahun(isoBulan: string): string {
  if (!isoBulan || !/^\d{4}-\d{2}$/.test(isoBulan)) return isoBulan;
  try {
    return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${isoBulan}-01T12:00:00Z`),
    );
  } catch {
    return isoBulan;
  }
}

type ModalCuti = 'bulanan' | 'pencairan' | null;

export function PengaturanCuti() {
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const bolehAturKomponen = today.data?.bolehAturKomponen === true;

  const q = useQueryAman(['hris-settings-cuti'], () => klien.get<HrisSettings>('/hris/settings'));

  const [modal, setModal] = useState<ModalCuti>(null);
  const [salahModal, setSalahModal] = useState('');
  const [okHalaman, setOkHalaman] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const galatRef = useRef<HTMLParagraphElement | null>(null);

  // Draft state for cutiBulanan
  const [dBulananAktif, setDBulananAktif] = useState(false);
  const [dBulananMulai, setDBulananMulai] = useState('');
  const [dHariPerBulan, setDHariPerBulan] = useState(1);
  const [sBulanan, setSBulanan] = useState({ aktif: false, mulai: '', hari: 1 });

  // Draft state for cutiPencairan
  const [dPencairanAktif, setDPencairanAktif] = useState(false);
  const [dBatasTerbawa, setDBatasTerbawa] = useState<string>('0');
  const [sPencairan, setSPencairan] = useState({ aktif: false, batas: '0' });

  useEffect(() => {
    if (salahModal !== '') galatRef.current?.focus();
  }, [salahModal]);

  const tutupModal = () => {
    setModal(null);
    setSalahModal('');
  };

  const kotor =
    modal === 'bulanan'
      ? dBulananAktif !== sBulanan.aktif ||
        dBulananMulai !== sBulanan.mulai ||
        dHariPerBulan !== sBulanan.hari
      : modal === 'pencairan'
        ? dPencairanAktif !== sPencairan.aktif ||
          dBatasTerbawa !== sPencairan.batas
        : false;

  const cegah = useTanyaBuang(modal !== null, kotor, sibuk, tutupModal);
  const konfirmasiBuang = cegah.mintaTutup;

  if (q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-ink text-lg font-bold lg:text-xl">Cuti dan izin</h2>
        <StatusAsync
          status={q.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat pengaturan cuti.') : ''}
          cobaLagi={() => q.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  const s = (q.data ?? {}) as PengaturanCutiSettings;
  const cutiBulananAktif = typeof s.cutiBulananAktif === 'boolean' ? s.cutiBulananAktif : false;
  const cutiBulananMulai = typeof s.cutiBulananMulai === 'string' ? s.cutiBulananMulai : '';
  const cutiHariPerBulan = typeof s.cutiHariPerBulan === 'number' ? s.cutiHariPerBulan : 1;

  const cutiPencairanAktif = typeof s.cutiPencairanAktif === 'boolean' ? s.cutiPencairanAktif : false;
  const cutiBatasTerbawa = typeof s.cutiBatasTerbawa === 'number' ? s.cutiBatasTerbawa : null;

  const bukaModalBulanan = () => {
    setSalahModal('');
    setDBulananAktif(cutiBulananAktif);
    setDBulananMulai(cutiBulananMulai);
    setDHariPerBulan(cutiHariPerBulan);
    setSBulanan({ aktif: cutiBulananAktif, mulai: cutiBulananMulai, hari: cutiHariPerBulan });
    setModal('bulanan');
  };

  const bukaModalPencairan = () => {
    setSalahModal('');
    setDPencairanAktif(cutiPencairanAktif);
    const batasStr = cutiBatasTerbawa !== null ? String(cutiBatasTerbawa) : '0';
    setDBatasTerbawa(batasStr);
    setSPencairan({ aktif: cutiPencairanAktif, batas: batasStr });
    setModal('pencairan');
  };

  const simpanBulanan = async () => {
    if (dBulananAktif && !dBulananMulai.trim()) {
      setSalahModal('Bulan mulai wajib diisi saat jatah cuti bulanan aktif (format YYYY-MM).');
      return;
    }
    if (dBulananAktif && !/^\d{4}-(0[1-9]|1[0-2])$/.test(dBulananMulai.trim())) {
      setSalahModal('Format bulan mulai harus YYYY-MM, contoh: 2026-11.');
      return;
    }
    if (dHariPerBulan < 1 || dHariPerBulan > 3) {
      setSalahModal('Jatah hari per bulan harus antara 1 sampai 3 hari.');
      return;
    }

    setSibuk(true);
    setSalahModal('');
    try {
      await klien.put('/hris/settings', {
        data: {
          cutiBulananAktif: dBulananAktif,
          cutiBulananMulai: dBulananAktif ? dBulananMulai.trim() : '',
          cutiHariPerBulan: dHariPerBulan,
        },
      });
      tutupModal();
      setOkHalaman('Pengaturan jatah cuti bulanan tersimpan.');
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanPencairan = async () => {
    let batasAngka: number | null = null;
    if (dPencairanAktif) {
      if (dBatasTerbawa.trim() === '') {
        setSalahModal('Batas sisa cuti terbawa wajib diisi saat pencairan aktif (0–365).');
        return;
      }
      const n = Number(dBatasTerbawa);
      if (!Number.isInteger(n) || n < 0 || n > 365) {
        setSalahModal('Batas sisa cuti terbawa harus angka bulat antara 0 sampai 365 hari.');
        return;
      }
      batasAngka = n;
    }

    setSibuk(true);
    setSalahModal('');
    try {
      await klien.put('/hris/settings', {
        data: {
          cutiPencairanAktif: dPencairanAktif,
          cutiBatasTerbawa: batasAngka,
        },
      });
      tutupModal();
      setOkHalaman('Pengaturan pencairan sisa cuti tersimpan.');
      void q.refetch();
    } catch (e) {
      setSalahModal(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan pengaturan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6 xl:max-w-none">
      <div>
        <h2 className="text-ink text-lg font-bold lg:text-xl">Cuti dan izin</h2>
        <p className="mt-1 text-sm text-steel">
          Kebijakan penambahan saldo otomatis, pencairan sisa cuti di akhir tahun, dan alur persetujuan izin.
        </p>
      </div>

      {okHalaman !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{okHalaman}</p>}

      {/* Kartu 1: Cuti Bulanan */}
      <KartuPertanyaan
        tint="bg-teal-light"
        ikon={<CalendarCheck size={20} weight="duotone" aria-hidden />}
        judul="Apakah jatah cuti bertambah otomatis tiap bulan?"
        jawab={
          <div className="flex flex-col gap-1">
            <p>
              {cutiBulananAktif ? (
                <span className="font-medium text-ink">
                  Aktif mulai {formatBulanTahun(cutiBulananMulai)} · +{cutiHariPerBulan} hari per bulan ({cutiHariPerBulan * 12} hari/tahun)
                </span>
              ) : (
                <span className="text-steel">Mati (saldo cuti tidak bertambah otomatis tiap bulan)</span>
              )}
            </p>
            <p className="text-xs text-steel">
              Karyawan Kontrak dan Tetap, setelah lulus probation, bertambah tiap tanggal 1.
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">
              {cutiBulananAktif
                ? `Otomatis +${cutiHariPerBulan} hari tiap tanggal 1 bagi kru Kontrak & Tetap lulus probation.`
                : 'Pengisian bulanan belum aktif.'}
            </p>
            <p className="mt-1 text-steel">Isi saldo awal lewat layar Saldo cuti sebelum menyalakan ini.</p>
            <Link to="/kelola/saldo" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-2`}>
              Buka Saldo cuti
            </Link>
          </div>
        }
        onUbah={bukaModalBulanan}
        bisaUbah={bolehTulis}
        alasanTerkunci="Khusus Admin HRIS"
      />

      {/* Kartu 2: Pencairan Sisa Cuti */}
      <KartuPertanyaan
        tint="bg-yellow-light"
        ikon={<Coins size={20} weight="duotone" aria-hidden />}
        judul="Apakah sisa cuti bisa dicairkan menjadi uang?"
        jawab={
          <div className="flex flex-col gap-1">
            <p>
              {cutiPencairanAktif ? (
                <span className="font-medium text-ink">
                  Aktif · Sisa di atas{' '}
                  {cutiBatasTerbawa === 0 ? '0 (seluruh sisa diusulkan)' : `${cutiBatasTerbawa} hari diusulkan dicairkan`}
                </span>
              ) : (
                <span className="text-steel">Mati (sisa cuti terbawa ke tahun berikutnya tanpa batas)</span>
              )}
            </p>
            <p className="text-xs text-steel">
              Usulan muncul di Gaji Bulanan bulan Januari, HR yang memilih, sisa yang tidak dipilih tetap ada di saldo.
            </p>
          </div>
        }
        isi={
          <div className="rounded-xl border border-hairline bg-surface p-3.5 text-[13px] text-ink">
            <p className="font-medium">
              {cutiPencairanAktif
                ? `Batas terbawa: ${cutiBatasTerbawa ?? 0} hari. Sisa di atas batas diusulkan cair di slip Januari.`
                : 'Pencairan sisa cuti mati. Seluruh sisa saldo terbawa ke tahun berikutnya.'}
            </p>
            <p className="mt-1 text-steel">
              Tidak ada sisa cuti yang hangus otomatis. Keputusan pencairan ada di tangan HR saat gaji bulan Januari.
            </p>
          </div>
        }
        onUbah={bukaModalPencairan}
        bisaUbah={bolehAturKomponen}
        alasanTerkunci="Hanya Admin Modul HRIS"
      />

      {/* Alur Persetujuan Izin (AturanIzin) */}
      <div className="mt-2 border-t border-hairline pt-6">
        <AturanIzin />
      </div>

      {/* Drawer Modal Ubah Cuti Bulanan */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'bulanan'}
        tutup={konfirmasiBuang}
        judul="Ubah Jatah Cuti Bulanan"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-xl border border-hairline bg-surface p-3.5">
            <div>
              <p className="text-sm font-semibold text-ink">Tambah jatah otomatis tiap bulan</p>
              <p className="text-xs text-steel">
                Hanya untuk karyawan Kontrak dan Tetap yang telah lulus masa probation.
              </p>
            </div>
            <Switch
              isSelected={dBulananAktif}
              onChange={setDBulananAktif}
              aria-label="Aktifkan jatah bulanan otomatis"
            />
          </div>

          {dBulananAktif && (
            <>
              <Label>
                Bulan mulai berlaku
                <Input
                  type="month"
                  value={dBulananMulai}
                  onChange={(e) => setDBulananMulai(e.target.value)}
                  placeholder="2026-11"
                />
                <span className="text-xs font-normal text-steel">
                  Bulan sebelum tanggal ini tidak akan diisi mundur otomatis.
                </span>
              </Label>

              <Label>
                Jatah cuti per bulan
                <NativeSelect
                  value={String(dHariPerBulan)}
                  onChange={(e) => setDHariPerBulan(Number(e.target.value))}
                  aria-label="Jatah cuti per bulan"
                >
                  <option value="1">1 hari per bulan (12 hari / tahun)</option>
                  <option value="2">2 hari per bulan (24 hari / tahun)</option>
                  <option value="3">3 hari per bulan (36 hari / tahun)</option>
                </NativeSelect>
              </Label>

              <div className="rounded-xl border border-yellow-deep/30 bg-surface-yellow p-3 text-xs text-ink">
                <p><strong>Penting:</strong> Pastikan saldo awal kru lama sudah diisi lewat menu Saldo cuti sebelum menyalakan setelan ini agar saldo tidak terhitung ganda.</p>
                <Link to="/kelola/saldo" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-2`}>
                  Buka Saldo cuti
                </Link>
              </div>
            </>
          )}

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanBulanan()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan setelan cuti'}
            </Button>
            <Button variant="outline" onClick={konfirmasiBuang} disabled={sibuk} className="min-h-[44px]">
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      {/* Drawer Modal Ubah Pencairan Sisa Cuti */}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={modal === 'pencairan'}
        tutup={konfirmasiBuang}
        judul="Ubah Kebijakan Pencairan Cuti"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-xl border border-hairline bg-surface p-3.5">
            <div>
              <p className="text-sm font-semibold text-ink">Aktifkan usulan pencairan sisa cuti</p>
              <p className="text-xs text-steel">
                Saat aktif, usulan pencairan muncul di Gaji Bulanan bulan Januari.
              </p>
            </div>
            <Switch
              isSelected={dPencairanAktif}
              onChange={setDPencairanAktif}
              aria-label="Aktifkan pencairan sisa cuti"
            />
          </div>

          {dPencairanAktif && (
            <Label>
              Batas hari sisa cuti terbawa ke tahun depan
              <Input
                type="number"
                min={0}
                max={365}
                value={dBatasTerbawa}
                onChange={(e) => setDBatasTerbawa(e.target.value)}
              />
              <span className="text-xs font-normal text-steel">
                Wajib diisi (0–365). Angka 0 berarti seluruh sisa cuti diusulkan untuk dicairkan. Sisa di atas batas ini
                diusulkan dicairkan dengan upah harian di slip Januari. Sisa yang tidak dipilih HR tetap ada di saldo.
              </span>
            </Label>
          )}

          {salahModal !== '' && (
            <p ref={galatRef} tabIndex={-1} role="alert" className="text-sm font-medium text-coral-dark">
              {salahModal}
            </p>
          )}

          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}

          <div className="flex gap-2 pt-2">
            <Button onClick={() => void simpanPencairan()} disabled={sibuk} className="flex-1 min-h-[44px]">
              {sibuk ? 'Menyimpan…' : 'Simpan pencairan cuti'}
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
