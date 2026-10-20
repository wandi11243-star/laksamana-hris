import { useState } from 'react';
import {
  pesanError,
  type Divisi,
  type Jabatan as JabatanItem,
  type JabatanResponse,
  type LevelJabatan,
  type TodayResponse,
} from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';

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
            <button type="button" onClick={() => bukaLevel('tambah-level', null)} className="btn btn-sekunder">
              Tambah level
            </button>
            <button type="button" onClick={() => bukaJabatan('tambah-jabatan', null, '')} className="btn btn-primer">
              Tambah jabatan
            </button>
          </div>
        )}
      </div>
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
        <p role="status" className="kartu text-sm text-steel">Belum ada level dan jabatan.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {tingkat.map((lv) => (
            <section key={lv.id} aria-label={`Level ${lv.nama}`} className="kartu">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-medium tracking-tight text-ink">
                  {lv.nama}
                  {!lv.aktif && <span className="ml-2 text-xs font-normal text-steel">Nonaktif</span>}
                </h2>
                {bolehTulis && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => bukaJabatan('tambah-jabatan', null, String(lv.id))} className="btn btn-sekunder">
                      Tambah jabatan
                    </button>
                    <button type="button" onClick={() => bukaLevel('ubah-level', lv)} className="btn btn-sekunder">
                      Ubah level
                    </button>
                    <button
                      type="button"
                      onClick={() => void hapusLevel(lv)}
                      disabled={sibuk}
                      className="btn btn-sekunder text-coral-dark disabled:opacity-60"
                    >
                      {yakinHapusLevel === String(lv.id) ? 'Yakin hapus?' : 'Hapus level'}
                    </button>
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
                              <button type="button" onClick={() => bukaJabatan('ubah-jabatan', j, '')} className="btn btn-sekunder">
                                Ubah
                              </button>
                              <button
                                type="button"
                                onClick={() => void hapusJabatan(j)}
                                disabled={sibuk}
                                className="btn btn-sekunder text-coral-dark disabled:opacity-60"
                              >
                                {yakinHapusJabatan === String(j.id) ? 'Yakin hapus?' : 'Hapus'}
                              </button>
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
            <section aria-label="Jabatan tanpa level" className="kartu">
              <h2 className="text-base font-medium tracking-tight text-ink">Tanpa level</h2>
              <ul className="mt-2 flex flex-col divide-y divide-hairline-soft">
                {tanpaLevel.map((j) => (
                  <li key={j.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-ink">{j.nama}</p>
                      {bolehTulis && (
                        <button type="button" onClick={() => bukaJabatan('ubah-jabatan', j, '')} className="btn btn-sekunder">
                          Ubah
                        </button>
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
        terbuka={lembar === 'tambah-jabatan' || lembar === 'ubah-jabatan'}
        tutup={tutup}
        judul={lembar === 'tambah-jabatan' ? 'Tambah jabatan' : `Ubah ${fokusJabatan?.nama ?? ''}`}
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Nama
            <input value={nama} onChange={(e) => setNama(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Level
            <select value={levelId} onChange={(e) => setLevelId(e.target.value)} className="input-teks">
              <option value="">Pilih level</option>
              {tingkat.map((lv) => (
                <option key={lv.id} value={String(lv.id)}>{lv.nama}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Divisi (opsional)
            <select value={divisiId} onChange={(e) => setDivisiId(e.target.value)} className="input-teks">
              <option value="">Semua divisi</option>
              {(divisi.data ?? []).map((d) => (
                <option key={d.id} value={String(d.id)}>{d.nama}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Urutan (angka, opsional)
            <input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} className="input-teks" />
          </label>
          {lembar === 'ubah-jabatan' && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} className="h-5 w-5 accent-brand-yellow" />
              Aktif
            </label>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => void simpanJabatan()} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
              {sibuk ? 'Menyimpan…' : lembar === 'tambah-jabatan' ? 'Simpan jabatan' : 'Simpan perubahan'}
            </button>
            <button type="button" onClick={tutup} className="btn btn-sekunder">
              Batal
            </button>
          </div>
        </div>
      </LembarBawah>

      <LembarBawah
        terbuka={lembar === 'tambah-level' || lembar === 'ubah-level'}
        tutup={tutup}
        judul={lembar === 'tambah-level' ? 'Tambah level' : `Ubah ${fokusLevel?.nama ?? ''}`}
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Nama
            <input value={nama} onChange={(e) => setNama(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Urutan (angka, opsional)
            <input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} className="input-teks" />
          </label>
          {lembar === 'ubah-level' && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} className="h-5 w-5 accent-brand-yellow" />
              Aktif
            </label>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => void simpanLevel()} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
              {sibuk ? 'Menyimpan…' : lembar === 'tambah-level' ? 'Simpan level' : 'Simpan perubahan'}
            </button>
            <button type="button" onClick={tutup} className="btn btn-sekunder">
              Batal
            </button>
          </div>
        </div>
      </LembarBawah>
    </div>
  );
}
