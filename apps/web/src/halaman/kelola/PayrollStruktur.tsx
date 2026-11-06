// Payroll salary structure screen (HRIS).
// Combines Direction A (employee list with status tabs, save & next) and
// Direction B (offer-letter form order, leave rules, personal meal rate, live simulation).

import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent } from '@/komponen/ui/card';
import { klien } from '@/lib/api';
import { useQueryAman } from '@/lib/query-aman';
import {
  muatPengaturan,
  muatPerubahanGaji,
  muatStruktur,
  muatStrukturSemua,
  simpanStruktur,
  type StrukturKaryawan,
} from '@/lib/payroll-api';
import type { Karyawan, KaryawanDetail } from '@laksamana/api';
import { DaftarKaryawanStruktur } from './struktur/DaftarKaryawanStruktur';
import { DialogKonfirmasiDirty } from './struktur/DialogKonfirmasiDirty';
import { FormSuratStruktur } from './struktur/FormSuratStruktur';
import { HeaderPenawaran } from './struktur/HeaderPenawaran';
import { PanelSimulasi } from './struktur/PanelSimulasi';
import { PerubahanGajiPanel } from './struktur/PerubahanGajiPanel';
import { RekeningStatusPanel } from './struktur/RekeningStatusPanel';
import {
  cekFormDirty,
  hitungTotalPenawaran,
  inisialisasiForm,
  susunTunjanganSimpan,
} from './struktur/helpers';
import type {
  BarisKatalogForm,
  FormStrukturData,
  KaryawanStrukturItem,
  TabKaryawan,
} from './struktur/types';

export function PayrollStruktur() {
  // Selected employee ID
  const [dimuat, setDimuat] = useState<string>('');
  const [layarMobile, setLayarMobile] = useState<'daftar' | 'detail'>('daftar');

  // Search and filter tab
  const [cari, setCari] = useState('');
  const [tabAktif, setTabAktif] = useState<TabKaryawan>('semua');

  // Form states and dirty check
  const [form, setForm] = useState<FormStrukturData | null>(null);
  const [formAwal, setFormAwal] = useState<FormStrukturData | null>(null);

  // Status and error messages
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sedangSimpan, setSedangSimpan] = useState(false);

  // Dirty navigation confirmation dialog
  const [calonPindahId, setCalonPindahId] = useState<string | null>(null);
  const [calonKembaliDaftar, setCalonKembaliDaftar] = useState(false);

  // Load HR payroll settings (catalog, bank list, tax & BPJS flags)
  const pengaturanQ = useQueryAman(['payroll-pengaturan'], muatPengaturan);

  // Load all active employees
  const karyawanQ = useQueryAman(['payroll-karyawan-aktif'], () =>
    klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'),
  );

  // Load all existing salary structures (single request for whole list)
  const strukturSemuaQ = useQueryAman(['payroll-struktur-semua'], muatStrukturSemua);

  // Map of existing structures by userId
  const petaStruktur = useMemo(() => {
    const peta = new Map<string, StrukturKaryawan>();
    for (const s of strukturSemuaQ.data ?? []) {
      peta.set(s.userId, s);
    }
    return peta;
  }, [strukturSemuaQ.data]);

  // Combined employee items with fill status
  const daftarKaryawan: KaryawanStrukturItem[] = useMemo(() => {
    const list = Array.isArray(karyawanQ.data) ? karyawanQ.data : [];
    return list.map((k) => ({
      user_id: k.user_id,
      nama: k.nama,
      divisi: k.divisi,
      jabatan: k.jabatan,
      status_kerja: k.status_kerja,
      sudahDiisi: petaStruktur.has(k.user_id),
      struktur: petaStruktur.get(k.user_id),
    }));
  }, [karyawanQ.data, petaStruktur]);

  // Filtered employee items by active tab and search query
  const daftarTampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return daftarKaryawan.filter((k) => {
      if (tabAktif === 'belum' && k.sudahDiisi) return false;
      if (tabAktif === 'sudah' && !k.sudahDiisi) return false;
      if (q !== '') {
        const cocokNama = k.nama.toLowerCase().includes(q);
        const cocokDivisi = k.divisi?.nama?.toLowerCase().includes(q) ?? false;
        const cocokJabatan = k.jabatan?.nama?.toLowerCase().includes(q) ?? false;
        const cocokId = k.user_id.toLowerCase().includes(q);
        if (!cocokNama && !cocokDivisi && !cocokJabatan && !cocokId) return false;
      }
      return true;
    });
  }, [daftarKaryawan, tabAktif, cari]);

  const jumlahSemua = daftarKaryawan.length;
  const jumlahBelum = useMemo(() => daftarKaryawan.filter((k) => !k.sudahDiisi).length, [daftarKaryawan]);
  const jumlahSudah = jumlahSemua - jumlahBelum;

  // Read deep-link ?id=... from URL on initial mount
  useEffect(() => {
    try {
      const urlId = new URLSearchParams(window.location.search).get('id')?.trim();
      if (urlId) {
        setDimuat(urlId);
        setLayarMobile('detail');
      }
    } catch {
      // Ignored in non-browser test environment
    }
  }, []);

  // Auto-select first employee on desktop if none selected yet
  useEffect(() => {
    if (!dimuat && daftarKaryawan.length > 0) {
      const target = daftarKaryawan[0];
      if (target) {
        setDimuat(target.user_id);
      }
    }
  }, [dimuat, daftarKaryawan]);

  // Load selected employee's full profile
  const karyawanDetailQ = useQueryAman(
    ['payroll-karyawan-detail', dimuat],
    () => klien.get<KaryawanDetail>(`/hris/kelola/karyawan/${encodeURIComponent(dimuat)}`),
    { enabled: Boolean(dimuat) },
  );

  // Load selected employee's current salary structure
  const strukturQ = useQueryAman(
    ['payroll-struktur-detail', dimuat],
    () => muatStruktur(dimuat),
    { enabled: Boolean(dimuat) },
  );

  // Load scheduled salary changes for selected employee
  const perubahanQ = useQueryAman(
    ['payroll-perubahan-detail', dimuat],
    () => muatPerubahanGaji(dimuat),
    { enabled: Boolean(dimuat) },
  );

  // Sync form state when loaded structure or settings change
  useEffect(() => {
    if (!dimuat) {
      setForm(null);
      setFormAwal(null);
      return;
    }

    // Wait until struktur query is resolved if neither direct data nor all-cache is present
    if (strukturQ.isPending && !strukturQ.data && !petaStruktur.has(dimuat)) {
      return;
    }

    const katalog = pengaturanQ.data?.komponenGaji ?? [];
    const bankUtama = pengaturanQ.data?.bankUtama ?? 'BCA';
    const karyawanObj =
      karyawanDetailQ.data || daftarKaryawan.find((k) => k.user_id === dimuat) || null;

    const strukturData = strukturQ.data || petaStruktur.get(dimuat);
    const initialForm = inisialisasiForm(strukturData, katalog, bankUtama, karyawanObj);
    setForm(initialForm);
    setFormAwal(initialForm);
    setSalah('');
    setOk('');
  }, [
    dimuat,
    strukturQ.isPending,
    strukturQ.data,
    petaStruktur,
    karyawanDetailQ.data,
    pengaturanQ.data?.komponenGaji,
    pengaturanQ.data?.bankUtama,
  ]);

  // Handle switching employee with dirty-check guard
  const handlePilihKaryawan = (target: KaryawanStrukturItem) => {
    if (target.user_id === dimuat) {
      setLayarMobile('detail');
      return;
    }

    if (form && formAwal && cekFormDirty(formAwal, form)) {
      setCalonPindahId(target.user_id);
      return;
    }

    setDimuat(target.user_id);
    setLayarMobile('detail');
  };

  const handleBatalPindah = () => {
    setCalonPindahId(null);
    setCalonKembaliDaftar(false);
  };

  const handleLanjutPindah = () => {
    if (calonPindahId) {
      setDimuat(calonPindahId);
      setCalonPindahId(null);
      setLayarMobile('detail');
    } else if (calonKembaliDaftar) {
      setCalonKembaliDaftar(false);
      setLayarMobile('daftar');
    }
  };

  const handleKembaliMobile = () => {
    if (form && formAwal && cekFormDirty(formAwal, form)) {
      setCalonKembaliDaftar(true);
      return;
    }
    setLayarMobile('daftar');
  };

  // Form field modifiers
  const handleUbahPokok = (pokok: number) => {
    setForm((prev) => (prev ? { ...prev, pokok } : null));
    setOk('');
  };

  const handleUbahBarisTunjangan = (index: number, patch: Partial<BarisKatalogForm>) => {
    setForm((prev) => {
      if (!prev) return null;
      const barisBaru = [...prev.tunjangan];
      if (barisBaru[index]) {
        barisBaru[index] = { ...barisBaru[index]!, ...patch };
      }
      return { ...prev, tunjangan: barisBaru };
    });
    setOk('');
  };

  const handleUbahTarifMakan = (tarifMakan: number | null) => {
    setForm((prev) => (prev ? { ...prev, tarifMakan } : null));
    setOk('');
  };

  const handleUbahMeta = (patch: Partial<FormStrukturData>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : null));
    setOk('');
  };

  // Find next unfilled employee for "Simpan & Lanjut"
  const berikutnyaBelumDiisi = useMemo(() => {
    if (!dimuat) return null;
    return daftarKaryawan.find((k) => k.user_id !== dimuat && !k.sudahDiisi) ?? null;
  }, [dimuat, daftarKaryawan]);

  // Execute save structure
  const simpan = async (lanjut: boolean = false) => {
    if (!dimuat || !form) {
      setSalah('Pilih karyawan terlebih dahulu.');
      return;
    }

    // Validation: no negative values allowed
    if (form.pokok < 0) {
      setSalah('Nominal gaji pokok tidak boleh negatif.');
      return;
    }

    for (const t of form.tunjangan) {
      if (t.nominal < 0) {
        setSalah(`Nominal tunjangan ${t.nama} tidak boleh negatif.`);
        return;
      }
    }

    if (form.tarifMakan !== null && form.tarifMakan < 0) {
      setSalah('Tarif uang makan tidak boleh negatif.');
      return;
    }

    setSedangSimpan(true);
    setSalah('');
    setOk('');

    try {
      const tunjanganKirim = susunTunjanganSimpan(
        form.tunjangan,
        form.tarifMakan,
        strukturQ.data?.tunjangan ?? [],
      );

      const hasil = await simpanStruktur(
        dimuat,
        {
          pokok: form.pokok,
          tunjangan: tunjanganKirim,
        },
        {
          bank: form.bank,
          rekening: form.rekening,
          npwp: form.npwp,
          ptkp: form.ptkp,
          probation: form.status === 'probation',
        },
      );

      // Re-initialize with saved response to reset dirty baseline
      const katalog = pengaturanQ.data?.komponenGaji ?? [];
      const bankUtama = pengaturanQ.data?.bankUtama ?? 'BCA';
      const karyawanObj =
        karyawanDetailQ.data || daftarKaryawan.find((k) => k.user_id === dimuat) || null;

      const updatedForm = inisialisasiForm(hasil, katalog, bankUtama, karyawanObj);
      setForm(updatedForm);
      setFormAwal(updatedForm);

      setOk(`Struktur gaji ${karyawanObj?.nama || dimuat} berhasil tersimpan.`);
      void strukturSemuaQ.refetch();
      void strukturQ.refetch();

      // If user clicked "Simpan & Lanjut", proceed to next unfilled employee
      if (lanjut) {
        if (berikutnyaBelumDiisi) {
          setDimuat(berikutnyaBelumDiisi.user_id);
          setOk(`Tersimpan. Melanjutkan ke ${berikutnyaBelumDiisi.nama}.`);
        } else {
          setOk('Struktur gaji tersimpan. Semua karyawan aktif kini sudah memiliki struktur gaji.');
        }
      }
    } catch (e) {
      setSalah(e instanceof Error ? e.message : 'Gagal menyimpan struktur gaji.');
    } finally {
      setSedangSimpan(false);
    }
  };

  const hariKerjaSebulan = pengaturanQ.data?.hariKerjaSebulan ?? 26;
  const pajakAktif = pengaturanQ.data?.pajakAktif === true;
  const bpjsAktif = pengaturanQ.data?.bpjsAktif === true;

  const totalHitungan = useMemo(() => {
    if (!form) return { total: 0, totalPokok: 0, totalTunjangan: 0, perkiraanMakan: 0 };
    return hitungTotalPenawaran(form.pokok, form.tunjangan, form.tarifMakan, hariKerjaSebulan);
  }, [form, hariKerjaSebulan]);

  const karyawanAktif =
    karyawanDetailQ.data || daftarKaryawan.find((k) => k.user_id === dimuat) || null;

  return (
    <div className="flex flex-col gap-4">
      {/* Dirty confirmation dialog */}
      <DialogKonfirmasiDirty
        terbuka={Boolean(calonPindahId || calonKembaliDaftar)}
        onBatal={handleBatalPindah}
        onLanjut={handleLanjutPindah}
        namaKaryawan={karyawanAktif?.nama}
      />

      {/* Global alert / status banners */}
      {salah !== '' && (
        <div
          role="alert"
          className="rounded-xl border border-coral-dark/30 bg-coral-light/25 p-3.5 text-sm font-medium text-coral-dark shadow-xs"
        >
          {salah}
        </div>
      )}
      {ok !== '' && (
        <div
          role="status"
          className="rounded-xl border border-teal-light bg-teal-light/30 p-3.5 text-sm font-medium text-moss-dark shadow-xs"
        >
          {ok}
        </div>
      )}

      {/* Main split grid: List on Left (Desktop), Detail on Right */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* Left Column: Employee list (shown always on desktop, conditionally on mobile) */}
        <div className={layarMobile === 'detail' ? 'hidden lg:block' : 'block'}>
          <DaftarKaryawanStruktur
            daftar={daftarTampil}
            terpilihId={dimuat}
            onPilih={handlePilihKaryawan}
            tabAktif={tabAktif}
            onGantiTab={setTabAktif}
            cari={cari}
            onCariChange={setCari}
            jumlahSemua={jumlahSemua}
            jumlahBelum={jumlahBelum}
            jumlahSudah={jumlahSudah}
          />
        </div>

        {/* Right Column: Salary Structure Detail */}
        <div className={layarMobile === 'daftar' ? 'hidden lg:flex flex-col gap-4' : 'flex flex-col gap-4'}>
          {karyawanAktif && form ? (
            <>
              {/* Sticky Offer Header */}
              <HeaderPenawaran
                total={totalHitungan.total}
                totalPokok={totalHitungan.totalPokok}
                totalTunjangan={totalHitungan.totalTunjangan}
                perkiraanMakan={totalHitungan.perkiraanMakan}
                tarifMakan={form.tarifMakan}
                hariKerjaSebulan={hariKerjaSebulan}
                sedangSimpan={sedangSimpan}
                onSimpan={() => void simpan(false)}
                onSimpanDanLanjut={() => void simpan(true)}
                onKembaliMobile={handleKembaliMobile}
              />

              {/* Form & Simulation Layout: side-by-side on desktop, stacked on mobile */}
              <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                {/* Offer Letter Form */}
                <div className="flex flex-col gap-4">
                  <FormSuratStruktur
                    karyawan={karyawanAktif}
                    form={form}
                    onUbahPokok={handleUbahPokok}
                    onUbahBarisTunjangan={handleUbahBarisTunjangan}
                    onUbahTarifMakan={handleUbahTarifMakan}
                    pajakAktif={pajakAktif}
                    bpjsAktif={bpjsAktif}
                    hariKerjaSebulan={hariKerjaSebulan}
                  />

                  {/* Bank, Tax & Status */}
                  <RekeningStatusPanel
                    form={form}
                    onUbahForm={handleUbahMeta}
                    daftarBank={pengaturanQ.data?.daftarBank ?? ['BCA', 'BRI', 'Mandiri', 'BNI']}
                    pajakAktif={pajakAktif}
                    statusKerjaKaryawan={karyawanAktif.status_kerja}
                  />

                  {/* Scheduled Salary Revisions */}
                  <PerubahanGajiPanel
                    userId={dimuat}
                    form={form}
                    daftarPerubahan={perubahanQ.data ?? []}
                    onSukses={(msg) => {
                      setOk(msg);
                      setSalah('');
                    }}
                    onGalat={(msg) => {
                      setSalah(msg);
                      setOk('');
                    }}
                    onRefresh={() => void perubahanQ.refetch()}
                  />
                </div>

                {/* Simulator Panel (right side on desktop, bottom on mobile) */}
                <div className="sticky top-28">
                  <PanelSimulasi
                    userId={dimuat}
                    form={form}
                    hariKerjaSebulanBawaan={hariKerjaSebulan}
                  />
                </div>
              </div>
            </>
          ) : (
            <Card>
              <CardContent className="py-16 text-center text-steel">
                {strukturQ.isPending || karyawanQ.isPending ? (
                  <p role="status">Memuat data struktur karyawan…</p>
                ) : (
                  <p>Pilih karyawan dari daftar di sebelah kiri untuk melihat atau mengisi struktur gaji.</p>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
