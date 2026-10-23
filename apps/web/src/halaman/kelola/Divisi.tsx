import { useState } from 'react';
import {
  pesanError,
  type Divisi as DivisiItem,
  type Karyawan,
  type TodayResponse,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';
import { TabHub } from '../../komponen/TabHub';
import { TAB_ORGANISASI } from '../../komponen/hubKelola';

// Division master data (ADR-0012 E4): list with headcount and heads, add,
// rename/reorder/deactivate, head assignment (several), move-everyone then
// delete. Writes are HR only; Kepala Divisi reads. `kode` is generated
// server-side and never editable, so it shows as plain info.

type Lembar = 'tambah' | 'ubah' | 'kepala' | 'pindah' | null;

function labelJenis(jenis: string): string {
  return jenis === 'shift' ? 'Shift' : 'Kantor';
}

export function Divisi() {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-divisi'], () => klien.get<DivisiItem[]>('/hris/kelola/divisi'));
  const karyawan = useQueryAman(['kelola-karyawan-aktif'], () =>
    klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'),
  { enabled: bolehTulis });
  const [fokus, setFokus] = useState<DivisiItem | null>(null);
  const [lembar, setLembar] = useState<Lembar>(null);
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('kantor');
  const [urutan, setUrutan] = useState('');
  const [aktif, setAktif] = useState(true);
  const [kepalaPilih, setKepalaPilih] = useState<string[]>([]);
  const [tujuan, setTujuan] = useState('');
  const [berlakuDari, setBerlakuDari] = useState('');
  const [yakinHapus, setYakinHapus] = useState(false);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const muatUlang = () => {
    void daftar.refetch();
  };

  const buka = (l: Lembar, d: DivisiItem | null) => {
    setFokus(d);
    setNama(d?.nama ?? '');
    setJenis(d?.jenis ?? 'kantor');
    setUrutan(d ? String(d.urutan) : '');
    setAktif(d ? d.aktif : true);
    setKepalaPilih(d ? d.kepala.map((k) => k.user_id) : []);
    setTujuan('');
    setBerlakuDari('');
    setYakinHapus(false);
    setSalah('');
    setLembar(l);
  };

  const tutup = () => {
    setLembar(null);
    setSalah('');
    setYakinHapus(false);
  };

  // Dirty snapshot vs the opened sheet: tambah compares to blanks, ubah and
  // kepala compare to the focused division, pindah to empty selections.
  const kotor =
    lembar === 'tambah'
      ? nama.trim() !== '' || jenis !== 'kantor' || urutan.trim() !== ''
      : lembar === 'ubah' && fokus
        ? nama !== (fokus.nama ?? '') ||
          jenis !== (fokus.jenis ?? 'kantor') ||
          urutan !== String(fokus.urutan) ||
          aktif !== fokus.aktif
        : lembar === 'kepala' && fokus
          ? JSON.stringify([...kepalaPilih].sort()) !==
            JSON.stringify([...fokus.kepala.map((k) => k.user_id)].sort())
          : lembar === 'pindah'
            ? tujuan !== '' || berlakuDari !== ''
            : false;
  const cegah = useTanyaBuang(lembar !== null, kotor, sibuk, tutup);

  const galatVersi = (e: unknown, baku: string) => {
    // Version conflicts ask for a reload; other 409s (divisi_berisi) name
    // a blocker the message already explains, so it shows as-is.
    if (e instanceof ApiError && e.code === 'conflict') {
      setSalah(`${e.message} Muat ulang lalu coba lagi.`);
      muatUlang();
      return;
    }
    setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : baku);
  };

  const simpanTambah = async () => {
    if (nama.trim() === '') {
      setSalah('Isi nama divisi.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.post('/hris/kelola/divisi', {
        nama: nama.trim(),
        jenis,
        ...(urutan.trim() !== '' ? { urutan: Number(urutan) } : {}),
      });
      tutup();
      setOk('Divisi tersimpan.');
      muatUlang();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menambah divisi.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanUbah = async () => {
    if (!fokus) return;
    if (nama.trim() === '') {
      setSalah('Isi nama divisi.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.patch(`/hris/kelola/divisi/${fokus.id}`, {
        nama: nama.trim(),
        jenis,
        ...(urutan.trim() !== '' ? { urutan: Number(urutan) } : {}),
        aktif,
        berubah: fokus.berubah,
      });
      tutup();
      setOk('Perubahan tersimpan.');
      muatUlang();
    } catch (e) {
      galatVersi(e, 'Gagal menyimpan perubahan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanKepala = async () => {
    if (!fokus) return;
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.put(`/hris/kelola/divisi/${fokus.id}/kepala`, { user_ids: kepalaPilih });
      tutup();
      setOk('Kepala divisi tersimpan.');
      muatUlang();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan kepala.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanPindah = async () => {
    if (!fokus) return;
    if (tujuan === '') {
      setSalah('Pilih divisi tujuan.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const hasil = await klien.post<{ dipindah: number }>(`/hris/kelola/divisi/${fokus.id}/pindahkan`, {
        ke: tujuan,
        ...(berlakuDari !== '' ? { berlaku_dari: berlakuDari } : {}),
      });
      tutup();
      setOk(`${hasil.dipindah} anggota dipindah. Divisi ini bisa dihapus bila sudah kosong dan tanpa kepala.`);
      muatUlang();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal memindah anggota.');
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async () => {
    if (!fokus) return;
    if (!yakinHapus) {
      setYakinHapus(true);
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.del(`/hris/kelola/divisi/${fokus.id}`);
      tutup();
      setFokus(null);
      setOk('Divisi dihapus.');
      muatUlang();
    } catch (e) {
      setYakinHapus(false);
      galatVersi(e, 'Gagal menghapus divisi.');
    } finally {
      setSibuk(false);
    }
  };

  const baris = daftar.data ?? [];
  const memuat = daftar.isPending || today.isPending;
  const gagal = daftar.isError || today.isError;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Divisi</h1>
        {bolehTulis && (
          <Button onClick={() => buka('tambah', null)}>Tambah divisi</Button>
        )}
      </div>
      <TabHub label="Sub-bagian organisasi" tab={TAB_ORGANISASI} />
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      {memuat || gagal ? (
        <StatusAsync
          status={memuat ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat divisi.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : baris.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada divisi.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {baris.map((d) => (
            <li key={d.id} className={cardVariants()}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{d.nama}</p>
                <span className="text-xs text-steel">{d.aktif ? 'Aktif' : 'Nonaktif'}</span>
              </div>
              <p className="mt-0.5 text-xs text-steel">
                {labelJenis(d.jenis)} · {d.anggota} anggota · Kode {d.kode}
              </p>
              <p className="mt-0.5 text-xs text-steel">
                Kepala: {d.kepala.length > 0 ? d.kepala.map((k) => k.nama).join(', ') : '-'}
              </p>
              {bolehTulis && (
                <div className="mt-2 grid grid-cols-2 gap-2 md:flex md:flex-wrap">
                  <Button variant="outline" onClick={() => buka('ubah', d)}>
                    Ubah
                  </Button>
                  <Button variant="outline" onClick={() => buka('kepala', d)}>
                    Kepala
                  </Button>
                  <Button variant="outline" onClick={() => buka('pindah', d)}>
                    Pindahkan
                  </Button>
                  <Button
                    variant="bahaya"
                    onClick={() => {
                      // Arming is per card: switching cards always asks again.
                      if (fokus?.id !== d.id) {
                        setFokus(d);
                        setSalah('');
                        setYakinHapus(true);
                        return;
                      }
                      setSalah('');
                      void hapus();
                    }}
                    disabled={sibuk}
                  >
                    {sibuk && fokus?.id === d.id ? 'Menghapus…' : yakinHapus && fokus?.id === d.id ? 'Yakin hapus?' : 'Hapus'}
                  </Button>
                </div>
              )}
              {salah !== '' && fokus?.id === d.id && lembar === null && (
                <p role="alert" className="mt-2 text-sm font-medium text-coral-dark">{salah}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <LembarBawah pusat ukuran="ringkas" sibuk={sibuk} terbuka={lembar === 'tambah' || lembar === 'ubah'} tutup={cegah.mintaTutup} judul={lembar === 'tambah' ? 'Tambah divisi' : `Ubah ${fokus?.nama ?? ''}`}>
        <div className="flex flex-col gap-3">
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} />
          </Label>
          <Label>
            Jenis
            <NativeSelect value={jenis} onChange={(e) => setJenis(e.target.value)}>
              <option value="kantor">Kantor</option>
              <option value="shift">Shift</option>
            </NativeSelect>
          </Label>
          {lembar === 'ubah' && (
            <p className="text-xs text-steel">Jenis hanya bisa diubah saat divisi belum ada anggota dan kepala.</p>
          )}
          <Label>
            Urutan (angka, opsional)
            <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
          </Label>
          {lembar === 'ubah' && (
            <Checkbox isSelected={aktif} onChange={setAktif}>
              Aktif
            </Checkbox>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void (lembar === 'tambah' ? simpanTambah() : simpanUbah())} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : lembar === 'tambah' ? 'Simpan divisi' : 'Simpan perubahan'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      <LembarBawah pusat ukuran="ringkas" sibuk={sibuk} terbuka={lembar === 'kepala'} tutup={cegah.mintaTutup} judul={`Kepala ${fokus?.nama ?? ''}`}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-steel">Pilih karyawan aktif. Boleh lebih dari satu.</p>
          {(karyawan.data ?? []).length === 0 ? (
            <p role="status" className="text-sm text-steel">Belum ada karyawan aktif.</p>
          ) : (
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
              {(karyawan.data ?? []).map((k) => (
                <li key={k.user_id}>
                  <Checkbox
                    isSelected={kepalaPilih.includes(k.user_id)}
                    onChange={(v) => setKepalaPilih((s) => (v ? [...s, k.user_id] : s.filter((x) => x !== k.user_id)))}
                    className="rounded-xl px-2 hover:bg-surface"
                  >
                    {k.nama}
                  </Checkbox>
                </li>
              ))}
            </ul>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpanKepala()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : 'Simpan kepala'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      <LembarBawah pusat ukuran="ringkas" sibuk={sibuk} terbuka={lembar === 'pindah'} tutup={cegah.mintaTutup} judul={`Pindahkan anggota ${fokus?.nama ?? ''}`}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-steel">Semua anggota pindah sekaligus. Setelah kosong dan tanpa kepala, divisi bisa dihapus.</p>
          <Label>
            Divisi tujuan
            <NativeSelect value={tujuan} onChange={(e) => setTujuan(e.target.value)}>
              <option value="">Pilih divisi</option>
              {baris.filter((d) => d.id !== fokus?.id).map((d) => (
                <option key={d.id} value={String(d.id)}>{d.nama}</option>
              ))}
            </NativeSelect>
          </Label>
          <Label>
            Berlaku dari (opsional)
            <Input type="date" value={berlakuDari} onChange={(e) => setBerlakuDari(e.target.value)} />
          </Label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpanPindah()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Memindah…' : 'Pindahkan semua'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>
    </div>
  );
}
