import { useState } from 'react';
import {
  pesanError,
  type Divisi,
  type Jabatan as JabatanItem,
  type JabatanResponse,
  type LevelJabatan,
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

// Position master data (ADR-0012 E6): positions grouped under their level,
// plus level add/rename/reorder/delete. Writes are HR only; Kepala Divisi
// reads. Deletes refuse with 409 while in use, naming the blocker.

type Lembar = 'tambah-jabatan' | 'ubah-jabatan' | 'tambah-level' | 'ubah-level' | null;

export function Jabatan() {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const [lembar, setLembar] = useState<Lembar>(null);
  const [fokusJabatan, setFokusJabatan] = useState<JabatanItem | null>(null);
  const [fokusLevel, setFokusLevel] = useState<LevelJabatan | null>(null);
  const [nama, setNama] = useState('');
  const [levelId, setLevelId] = useState('');
  const [divisiId, setDivisiId] = useState('');
  const [urutan, setUrutan] = useState('');
  const [aktif, setAktif] = useState(true);
  const [yakinHapusJabatan, setYakinHapusJabatan] = useState('');
  const [yakinHapusLevel, setYakinHapusLevel] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const muatUlang = () => {
    void daftar.refetch();
  };

  const bukaJabatan = (l: 'tambah-jabatan' | 'ubah-jabatan', j: JabatanItem | null, tingkat: string) => {
    setFokusJabatan(j);
    setNama(j?.nama ?? '');
    setLevelId(j ? String(j.level_id ?? '') : tingkat);
    setDivisiId(j?.divisi_id != null ? String(j.divisi_id) : '');
    setUrutan(j ? String(j.urutan) : '');
    setAktif(j ? j.aktif : true);
    setYakinHapusJabatan('');
    setSalah('');
    setLembar(l);
  };

  const bukaLevel = (l: 'tambah-level' | 'ubah-level', lv: LevelJabatan | null) => {
    setFokusLevel(lv);
    setNama(lv?.nama ?? '');
    setUrutan(lv ? String(lv.urutan) : '');
    setAktif(lv ? lv.aktif : true);
    setYakinHapusLevel('');
    setSalah('');
    setLembar(l);
  };

  const tutup = () => {
    setLembar(null);
    setSalah('');
  };

  // Snapshot guard: tambah compares to blanks, ubah compares to the focused
  // row, so closing a touched form asks before discarding.
  const kotorJabatan =
    lembar === 'tambah-jabatan'
      ? nama.trim() !== '' || levelId !== '' || divisiId !== '' || urutan.trim() !== ''
      : lembar === 'ubah-jabatan' && fokusJabatan
        ? nama !== (fokusJabatan.nama ?? '') ||
          levelId !== String(fokusJabatan.level_id ?? '') ||
          divisiId !== (fokusJabatan.divisi_id != null ? String(fokusJabatan.divisi_id) : '') ||
          urutan !== String(fokusJabatan.urutan) ||
          aktif !== fokusJabatan.aktif
        : false;
  const kotorLevel =
    lembar === 'tambah-level'
      ? nama.trim() !== '' || urutan.trim() !== ''
      : lembar === 'ubah-level' && fokusLevel
        ? nama !== (fokusLevel.nama ?? '') ||
          urutan !== String(fokusLevel.urutan) ||
          aktif !== fokusLevel.aktif
        : false;
  const kotor = kotorJabatan || kotorLevel;
  const cegah = useTanyaBuang(lembar !== null, kotor, sibuk, tutup);

  const galatVersi = (e: unknown, baku: string) => {
    // Version conflicts ask for a reload; other 409s (jabatan_dipakai,
    // level_dipakai) name a blocker the message already explains.
    if (e instanceof ApiError && e.code === 'conflict') {
      setSalah(`${e.message} Muat ulang lalu coba lagi.`);
      muatUlang();
      return;
    }
    setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : baku);
  };

  const angkaUrutan = (): number | undefined => (urutan.trim() === '' ? undefined : Number(urutan));

  const simpanJabatan = async () => {
    if (nama.trim() === '') {
      setSalah('Isi nama jabatan.');
      return;
    }
    if (levelId === '') {
      setSalah('Pilih level.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const body = {
        nama: nama.trim(),
        level_id: levelId,
        ...(divisiId !== '' ? { divisi_id: divisiId } : {}),
        ...(angkaUrutan() !== undefined ? { urutan: angkaUrutan() } : {}),
        ...(lembar === 'ubah-jabatan' && fokusJabatan ? { aktif, berubah: fokusJabatan.berubah } : {}),
      };
      if (lembar === 'tambah-jabatan') {
        await klien.post('/hris/kelola/jabatan', body);
        setOk('Jabatan tersimpan.');
      } else if (fokusJabatan) {
        await klien.patch(`/hris/kelola/jabatan/${fokusJabatan.id}`, body);
        setOk('Perubahan tersimpan.');
      }
      tutup();
      muatUlang();
    } catch (e) {
      galatVersi(e, 'Gagal menyimpan jabatan.');
    } finally {
      setSibuk(false);
    }
  };

  const hapusJabatan = async (j: JabatanItem) => {
    if (yakinHapusJabatan !== String(j.id)) {
      setYakinHapusJabatan(String(j.id));
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.del(`/hris/kelola/jabatan/${j.id}`);
      setYakinHapusJabatan('');
      setOk('Jabatan dihapus.');
      muatUlang();
    } catch (e) {
      setYakinHapusJabatan('');
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus jabatan.');
    } finally {
      setSibuk(false);
    }
  };

  const simpanLevel = async () => {
    if (nama.trim() === '') {
      setSalah('Isi nama level.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      if (lembar === 'tambah-level') {
        await klien.post('/hris/kelola/jabatan-level', {
          nama: nama.trim(),
          ...(angkaUrutan() !== undefined ? { urutan: angkaUrutan() } : {}),
        });
        setOk('Level tersimpan.');
      } else if (fokusLevel) {
        await klien.patch(`/hris/kelola/jabatan-level/${fokusLevel.id}`, {
          nama: nama.trim(),
          ...(angkaUrutan() !== undefined ? { urutan: angkaUrutan() } : {}),
          aktif,
          berubah: fokusLevel.berubah,
        });
        setOk('Perubahan tersimpan.');
      }
      tutup();
      muatUlang();
    } catch (e) {
      galatVersi(e, 'Gagal menyimpan level.');
    } finally {
      setSibuk(false);
    }
  };

  const hapusLevel = async (lv: LevelJabatan) => {
    if (yakinHapusLevel !== String(lv.id)) {
      setYakinHapusLevel(String(lv.id));
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.del(`/hris/kelola/jabatan-level/${lv.id}`);
      setYakinHapusLevel('');
      setOk('Level dihapus.');
      muatUlang();
    } catch (e) {
      setYakinHapusLevel('');
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus level.');
    } finally {
      setSibuk(false);
    }
  };

  const tingkat = [...(daftar.data?.level ?? [])].sort((a, b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama));
  const jabatanSemua = daftar.data?.jabatan ?? [];
  const tanpaLevel = jabatanSemua.filter((j) => j.level_id == null);
  const namaDivisi = (id: number | null): string => {
    if (id == null) return '';
    return (divisi.data ?? []).find((d) => d.id === id)?.nama ?? '';
  };

  const memuat = daftar.isPending || today.isPending;
  const gagal = daftar.isError || today.isError;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Jabatan</h1>
        {bolehTulis && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => bukaLevel('tambah-level', null)}>
              Tambah level
            </Button>
            <Button onClick={() => bukaJabatan('tambah-jabatan', null, '')}>Tambah jabatan</Button>
          </div>
        )}
      </div>
      <TabHub label="Sub-bagian organisasi" tab={TAB_ORGANISASI} />
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {salah !== '' && lembar === null && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}

      {memuat || gagal ? (
        <StatusAsync
          status={memuat ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat jabatan.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : tingkat.length === 0 && tanpaLevel.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada level dan jabatan.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {tingkat.map((lv) => (
            <section key={lv.id} aria-label={`Level ${lv.nama}`} className={cardVariants()}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-medium tracking-tight text-ink">
                  {lv.nama}
                  {!lv.aktif && <span className="ml-2 text-xs font-normal text-steel">Nonaktif</span>}
                </h2>
                {bolehTulis && (
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => bukaJabatan('tambah-jabatan', null, String(lv.id))}>
                      Tambah jabatan
                    </Button>
                    <Button variant="outline" onClick={() => bukaLevel('ubah-level', lv)}>
                      Ubah level
                    </Button>
                    <Button variant="bahaya" onClick={() => void hapusLevel(lv)} disabled={sibuk}>
                      {yakinHapusLevel === String(lv.id) ? 'Yakin hapus?' : 'Hapus level'}
                    </Button>
                  </div>
                )}
              </div>
              {jabatanSemua.filter((j) => j.level_id === lv.id).length === 0 ? (
                <p className="mt-1 text-sm text-steel">Belum ada jabatan di level ini.</p>
              ) : (
                <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
                  {jabatanSemua
                    .filter((j) => j.level_id === lv.id)
                    .map((j) => (
                      <li key={j.id} className="py-2 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink">
                              {j.nama}
                              {!j.aktif && <span className="ml-2 text-xs font-normal text-steel">Nonaktif</span>}
                            </p>
                            <p className="text-xs text-steel">
                              {[namaDivisi(j.divisi_id), `Urutan ${j.urutan}`].filter((v) => v !== '').join(' · ')}
                            </p>
                          </div>
                          {bolehTulis && (
                            <div className="flex shrink-0 gap-2">
                              <Button variant="outline" onClick={() => bukaJabatan('ubah-jabatan', j, '')}>
                                Ubah
                              </Button>
                              <Button variant="bahaya" onClick={() => void hapusJabatan(j)} disabled={sibuk}>
                                {yakinHapusJabatan === String(j.id) ? 'Yakin hapus?' : 'Hapus'}
                              </Button>
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          ))}
          {tanpaLevel.length > 0 && (
            <section aria-label="Jabatan tanpa level" className={cardVariants()}>
              <h2 className="text-base font-medium tracking-tight text-ink">Tanpa level</h2>
              <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
                {tanpaLevel.map((j) => (
                  <li key={j.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-ink">{j.nama}</p>
                      {bolehTulis && (
                        <Button variant="outline" onClick={() => bukaJabatan('ubah-jabatan', j, '')}>
                          Ubah
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={lembar === 'tambah-jabatan' || lembar === 'ubah-jabatan'}
        tutup={cegah.mintaTutup}
        judul={lembar === 'tambah-jabatan' ? 'Tambah jabatan' : `Ubah ${fokusJabatan?.nama ?? ''}`}
      >
        <div className="flex flex-col gap-3">
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} />
          </Label>
          <Label>
            Level
            <NativeSelect value={levelId} onChange={(e) => setLevelId(e.target.value)}>
              <option value="">Pilih level</option>
              {tingkat.map((lv) => (
                <option key={lv.id} value={String(lv.id)}>{lv.nama}</option>
              ))}
            </NativeSelect>
          </Label>
          <Label>
            Divisi (opsional)
            <NativeSelect value={divisiId} onChange={(e) => setDivisiId(e.target.value)}>
              <option value="">Semua divisi</option>
              {(divisi.data ?? []).map((d) => (
                <option key={d.id} value={String(d.id)}>{d.nama}</option>
              ))}
            </NativeSelect>
          </Label>
          <Label>
            Urutan (angka, opsional)
            <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
          </Label>
          {lembar === 'ubah-jabatan' && (
            <Checkbox isSelected={aktif} onChange={setAktif}>
              Aktif
            </Checkbox>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpanJabatan()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : lembar === 'tambah-jabatan' ? 'Simpan jabatan' : 'Simpan perubahan'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
              Batal
            </Button>
          </div>
        </div>
      </LembarBawah>

      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={lembar === 'tambah-level' || lembar === 'ubah-level'}
        tutup={cegah.mintaTutup}
        judul={lembar === 'tambah-level' ? 'Tambah level' : `Ubah ${fokusLevel?.nama ?? ''}`}
      >
        <div className="flex flex-col gap-3">
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} />
          </Label>
          <Label>
            Urutan (angka, opsional)
            <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
          </Label>
          {lembar === 'ubah-level' && (
            <Checkbox isSelected={aktif} onChange={setAktif}>
              Aktif
            </Checkbox>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpanLevel()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : lembar === 'tambah-level' ? 'Simpan level' : 'Simpan perubahan'}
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
