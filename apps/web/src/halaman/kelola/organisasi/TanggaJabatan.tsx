import { useState } from 'react';
import { Pencil, Plus } from '@phosphor-icons/react';
import { pesanError, type Divisi, type JabatanResponse, type LevelJabatan, type TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { StatusAsync } from '../../../komponen/StatusAsync';
import type { PropsTanggaJabatan } from './kontrak';

type Editor = 'jabatan' | 'level' | null;
export function TanggaJabatan({ terpilih, pilih, berubah }: PropsTanggaJabatan) {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const [editor, setEditor] = useState<Editor>(null);
  const [levelFokus, setLevelFokus] = useState<LevelJabatan | null>(null);
  const [nama, setNama] = useState('');
  const [levelId, setLevelId] = useState('');
  const [divisiId, setDivisiId] = useState('');
  const [urutan, setUrutan] = useState('');
  const [aktif, setAktif] = useState(true);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [yakinHapusLevel, setYakinHapusLevel] = useState(false);
  const buka = (mode: Editor, lv?: LevelJabatan) => {
    setEditor(mode);
    setLevelFokus(lv ?? null);
    setNama(lv?.nama ?? '');
    setLevelId(lv ? String(lv.id) : '');
    setDivisiId('');
    setUrutan(lv ? String(lv.urutan) : '');
    setAktif(lv?.aktif ?? true);
    setYakinHapusLevel(false);
    setSalah('');
  };
  const tutup = () => {
    setEditor(null);
    setSalah('');
  };
  const kotor =
    editor === 'level' && levelFokus
      ? nama !== levelFokus.nama || urutan !== String(levelFokus.urutan) || aktif !== levelFokus.aktif
      : editor !== null
      ? nama.trim() !== '' || levelId !== '' || divisiId !== '' || urutan.trim() !== ''
      : false;
  const cegah = useTanyaBuang(editor !== null, kotor, sibuk, tutup);
  const levels = [...(daftar.data?.level ?? [])].sort((a, b) => b.urutan - a.urutan || a.nama.localeCompare(b.nama));
  const jobs = daftar.data?.jabatan ?? [];
  const simpan = async () => {
    if (!nama.trim()) {
      setSalah(editor === 'level' ? 'Isi nama level.' : 'Isi nama jabatan.');
      return;
    }
    if (editor === 'jabatan' && !levelId) {
      setSalah('Pilih level.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      if (editor === 'level')
        await klien.post('/hris/kelola/jabatan-level', {
          nama: nama.trim(),
          ...(urutan.trim() ? { urutan: Number(urutan) } : {}),
        });
      else
        await klien.post('/hris/kelola/jabatan', {
          nama: nama.trim(),
          level_id: levelId,
          ...(divisiId ? { divisi_id: divisiId } : {}),
          ...(urutan.trim() ? { urutan: Number(urutan) } : {}),
        });
      tutup();
      void daftar.refetch();
      berubah();
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : editor === 'level'
          ? 'Gagal menyimpan level.'
          : 'Gagal menyimpan jabatan.',
      );
    } finally {
      setSibuk(false);
    }
  };
  const ubahLevel = async () => {
    if (!levelFokus || !nama.trim()) {
      setSalah('Isi nama level.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.patch(`/hris/kelola/jabatan-level/${levelFokus.id}`, {
        nama: nama.trim(),
        ...(urutan.trim() ? { urutan: Number(urutan) } : {}),
        aktif,
        berubah: levelFokus.berubah,
      });
      tutup();
      void daftar.refetch();
      berubah();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'conflict') {
        setSalah(`${e.message} Muat ulang lalu coba lagi.`);
        void daftar.refetch();
      } else setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan level.');
    } finally {
      setSibuk(false);
    }
  };
  const hapusLevel = async () => {
    if (!levelFokus) return;
    if (!yakinHapusLevel) {
      setYakinHapusLevel(true);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/hris/kelola/jabatan-level/${levelFokus.id}`);
      tutup();
      void daftar.refetch();
      berubah();
    } catch (e) {
      setYakinHapusLevel(false);
      if (e instanceof ApiError && e.code === 'conflict') {
        setSalah(`${e.message} Muat ulang lalu coba lagi.`);
        void daftar.refetch();
      } else setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus level.');
    } finally {
      setSibuk(false);
    }
  };
  if (daftar.isPending || today.isPending || divisi.isPending || daftar.isError || today.isError || divisi.isError)
    return (
      <section className="border-t border-hairline pt-3">
        <h2 className="px-3 text-base font-semibold">Jabatan</h2>
        <StatusAsync
          status={daftar.isPending || today.isPending || divisi.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={pesanError((daftar.error as { code?: string } | null)?.code ?? '', 'Gagal memuat jabatan.')}
          cobaLagi={() => void daftar.refetch()}
          offline={!navigator.onLine}
        >
          {() => null}
        </StatusAsync>
      </section>
    );
  return (
    <section aria-labelledby="judul-tangga" className="border-t border-hairline pt-3">
      <div className="flex min-h-11 items-center justify-between gap-2 px-3">
        <h2 id="judul-tangga" className="text-base font-semibold">
          Jabatan
        </h2>
        {bolehTulis && (
          <div className="flex">
            <Button variant="ghost" size="icon" aria-label="Tambah jabatan" onClick={() => buka('jabatan')}>
              <Plus size={19} />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Tambah level" onClick={() => buka('level')}>
              <Plus size={19} weight="bold" />
            </Button>
          </div>
        )}
      </div>
      {levels.length === 0 && jobs.length === 0 ? (
        <p role="status" className="px-3 py-3 text-sm text-steel">
          Belum ada level dan jabatan.
        </p>
      ) : (
        <div className="space-y-3 px-3 py-2">
          {levels.map((lv, index) => {
            const list = jobs.filter((j) => j.level_id === lv.id);
            return (
              <section key={lv.id} aria-label={`Level ${lv.nama}`} className="relative">
                <div className="flex items-center gap-2">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-semibold ${
                      index === 0 ? 'border-yellow-deep bg-yellow-light' : 'border-hairline-strong bg-surface'
                    }`}
                  >
                    {levels.length - index}
                  </span>
                  <h3 className="min-w-0 flex-1 text-sm font-semibold">{lv.nama}</h3>
                  {bolehTulis && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Ubah level ${lv.nama}`}
                      onClick={() => buka('level', lv)}
                    >
                      <Pencil size={17} />
                    </Button>
                  )}
                </div>
                <div className="ml-10 mt-1 flex flex-wrap gap-1.5">
                  {list.map((j) => (
                    <button
                      type="button"
                      key={j.id}
                      aria-pressed={terpilih === j.id}
                      onClick={() => pilih(terpilih === j.id ? null : { id: j.id, nama: j.nama })}
                      className={
                        'min-h-9 rounded-md px-2.5 text-left text-xs font-medium focus-visible:outline ' +
                        'focus-visible:outline-2 focus-visible:outline-brand-blue ' +
                        (terpilih === j.id
                          ? 'bg-brand-yellow text-ink ring-1 ring-yellow-deep'
                          : 'bg-surface text-charcoal hover:bg-yellow-light')
                      }
                    >
                      {j.nama} · {j.dipakai}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          {jobs.some((j) => j.level_id == null) && (
            <section aria-label="Tanpa level">
              <h3 className="text-sm font-semibold">Tanpa level</h3>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {jobs
                  .filter((j) => j.level_id == null)
                  .map((j) => (
                    <button
                      key={j.id}
                      aria-pressed={terpilih === j.id}
                      onClick={() => pilih(terpilih === j.id ? null : { id: j.id, nama: j.nama })}
                      className="min-h-9 rounded-md bg-surface px-2.5 text-xs font-medium"
                    >
                      {j.nama} · {j.dipakai}
                    </button>
                  ))}
              </div>
            </section>
          )}
        </div>
      )}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={editor !== null}
        tutup={cegah.mintaTutup}
        judul={editor === 'level' ? (levelFokus ? `Ubah ${levelFokus.nama}` : 'Tambah level') : 'Tambah jabatan'}
      >
        <div className="flex flex-col gap-3">
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} />
          </Label>
          {editor === 'jabatan' && (
            <>
              <Label>
                Level
                <NativeSelect value={levelId} onChange={(e) => setLevelId(e.target.value)}>
                  <option value="">Pilih level</option>
                  {[...(daftar.data?.level ?? [])]
                    .sort((a, b) => a.urutan - b.urutan)
                    .map((lv) => (
                      <option key={lv.id} value={String(lv.id)}>
                        {lv.nama}
                      </option>
                    ))}
                </NativeSelect>
              </Label>
              <Label>
                Divisi (opsional)
                <NativeSelect value={divisiId} onChange={(e) => setDivisiId(e.target.value)}>
                  <option value="">Semua divisi</option>
                  {divisi.data?.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.nama}
                    </option>
                  ))}
                </NativeSelect>
              </Label>
            </>
          )}
          <Label>
            Urutan (angka, opsional)
            <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
          </Label>
          {editor === 'level' && levelFokus && (
            <Checkbox isSelected={aktif} onChange={setAktif}>
              Aktif
            </Checkbox>
          )}
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <Button disabled={sibuk} onClick={() => void (editor === 'level' && levelFokus ? ubahLevel() : simpan())}>
            {sibuk
              ? 'Menyimpan…'
              : editor === 'level'
              ? levelFokus
                ? 'Simpan perubahan'
                : 'Simpan level'
              : 'Simpan jabatan'}
          </Button>
          {editor === 'level' && levelFokus && (
            <Button variant="bahaya" disabled={sibuk} onClick={() => void hapusLevel()}>
              {yakinHapusLevel ? 'Yakin hapus level?' : 'Hapus level'}
            </Button>
          )}
          <Button variant="outline" onClick={cegah.mintaTutup}>
            Batal
          </Button>
        </div>
      </LembarBawah>
    </section>
  );
}
