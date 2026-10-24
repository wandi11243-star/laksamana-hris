import { useState } from 'react';
import { X } from '@phosphor-icons/react';
import { pesanError, type Divisi, type JabatanResponse, type TodayResponse } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import type { PropsDetailJabatan } from './kontrak';

export function DetailJabatan({ jabatanId, tutup, berubah }: PropsDetailJabatan) {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-jabatan'], () => klien.get<JabatanResponse>('/hris/kelola/jabatan'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const item = daftar.data?.jabatan.find((j) => j.id === jabatanId);
  const [nama, setNama] = useState(item?.nama ?? '');
  const [levelId, setLevelId] = useState(String(item?.level_id ?? ''));
  const [divisiId, setDivisiId] = useState(String(item?.divisi_id ?? ''));
  const [urutan, setUrutan] = useState(String(item?.urutan ?? ''));
  const [aktif, setAktif] = useState(item?.aktif ?? true);
  const [namaLevel, setNamaLevel] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [yakinHapus, setYakinHapus] = useState(false);
  const [snapshotId, setSnapshotId] = useState<number | null>(null);
  if (snapshotId !== jabatanId && item) {
    setSnapshotId(jabatanId);
    setNama(item.nama);
    setLevelId(String(item.level_id ?? ''));
    setDivisiId(String(item.divisi_id ?? ''));
    setUrutan(String(item.urutan));
    setAktif(item.aktif);
    setSalah('');
    setYakinHapus(false);
  }
  const kotor =
    !!item &&
    (nama !== item.nama ||
      levelId !== String(item.level_id ?? '') ||
      divisiId !== String(item.divisi_id ?? '') ||
      urutan !== String(item.urutan) ||
      aktif !== item.aktif);
  const tutupAman = () => {
    setSalah('');
    setYakinHapus(false);
    tutup();
  };
  const cegah = useTanyaBuang(true, kotor, sibuk, tutupAman);
  const levels = [...(daftar.data?.level ?? [])].sort((a, b) => a.urutan - b.urutan || a.nama.localeCompare(b.nama));
  const level = levels.find((l) => l.id === item?.level_id);
  const versi = (e: unknown, baku: string) => {
    if (e instanceof ApiError && e.code === 'conflict') {
      setSalah(`${e.message} Muat ulang lalu coba lagi.`);
      void daftar.refetch();
      return;
    }
    setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : baku);
  };
  const simpan = async () => {
    if (!item) return;
    if (!nama.trim()) {
      setSalah('Isi nama jabatan.');
      return;
    }
    if (!levelId) {
      setSalah('Pilih level.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.patch(`/hris/kelola/jabatan/${item.id}`, {
        nama: nama.trim(),
        level_id: levelId,
        ...(divisiId ? { divisi_id: divisiId } : {}),
        ...(urutan.trim() ? { urutan: Number(urutan) } : {}),
        aktif,
        berubah: item.berubah,
      });
      berubah();
      void daftar.refetch();
    } catch (e) {
      versi(e, 'Gagal menyimpan jabatan.');
    } finally {
      setSibuk(false);
    }
  };
  const hapus = async () => {
    if (!item) return;
    if (!yakinHapus) {
      setYakinHapus(true);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/hris/kelola/jabatan/${item.id}`);
      berubah();
      tutup();
    } catch (e) {
      setYakinHapus(false);
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus jabatan.');
    } finally {
      setSibuk(false);
    }
  };
  const ubahLevel = async () => {
    if (!level) return;
    if (!namaLevel.trim()) {
      setSalah('Isi nama level.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.patch(`/hris/kelola/jabatan-level/${level.id}`, {
        nama: namaLevel.trim(),
        urutan: level.urutan,
        aktif: level.aktif,
        berubah: level.berubah,
      });
      berubah();
      void daftar.refetch();
      setNamaLevel('');
    } catch (e) {
      versi(e, 'Gagal menyimpan level.');
    } finally {
      setSibuk(false);
    }
  };
  if (daftar.isPending || today.isPending || divisi.isPending)
    return (
      <div role="status" className="rounded-xl border border-hairline p-4 text-sm text-steel">
        Memuat jabatan…
      </div>
    );
  if (daftar.isError || today.isError || divisi.isError || !item)
    return (
      <div role="alert" className="rounded-xl border border-hairline p-4 text-sm text-coral-dark">
        {'Jabatan tidak dapat dimuat. '}
        <Button variant="outline" onClick={() => void daftar.refetch()}>
          Coba lagi
        </Button>
      </div>
    );
  return (
    <section aria-labelledby="judul-detail-jabatan" className="rounded-xl border border-hairline bg-canvas p-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-steel">Ubah jabatan</p>
          <h2 id="judul-detail-jabatan" className="mt-1 text-xl font-semibold">
            {item.nama}
          </h2>
        </div>
        <Button variant="ghost" size="icon" aria-label="Tutup detail" onClick={cegah.mintaTutup}>
          <X size={19} />
        </Button>
      </header>
      <div className="mt-4 flex flex-col gap-3">
        {bolehTulis ? (
          <>
            <Label>
              Nama jabatan
              <Input value={nama} onChange={(e) => setNama(e.target.value)} />
            </Label>
            <Label>
              Level
              <NativeSelect value={levelId} onChange={(e) => setLevelId(e.target.value)}>
                <option value="">Pilih level</option>
                {levels.map((lv) => (
                  <option key={lv.id} value={String(lv.id)}>
                    {lv.urutan} · {lv.nama}
                  </option>
                ))}
              </NativeSelect>
            </Label>
            <Label>
              Divisi (opsional)
              <NativeSelect value={divisiId} onChange={(e) => setDivisiId(e.target.value)}>
                <option value="">Semua divisi</option>
                {divisi.data
                  ?.filter((d) => d.aktif)
                  .map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.nama}
                    </option>
                  ))}
              </NativeSelect>
            </Label>
            <Label>
              Urutan
              <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
            </Label>
            <Checkbox isSelected={aktif} onChange={setAktif}>
              Aktif
            </Checkbox>
            <p className="text-xs text-steel">Level tidak mengubah atasan.</p>
          </>
        ) : (
          <dl className="grid grid-cols-[6rem_1fr] gap-y-2 text-sm">
            <dt className="text-steel">Level</dt>
            <dd>{item.level ?? 'Tanpa level'}</dd>
            <dt className="text-steel">Divisi</dt>
            <dd>{divisi.data?.find((d) => d.id === item.divisi_id)?.nama ?? 'Semua divisi'}</dd>
            <dt className="text-steel">Status</dt>
            <dd>{item.aktif ? 'Aktif' : 'Nonaktif'}</dd>
          </dl>
        )}
        <p className="border-t border-hairline pt-3 text-sm">{item.dipakai} karyawan memakai jabatan ini</p>
        {salah && (
          <p role="alert" className="text-sm text-coral-dark">
            {salah}
          </p>
        )}
        {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
        {bolehTulis && (
          <>
            <Button onClick={() => void simpan()} disabled={sibuk}>
              {sibuk ? 'Menyimpan…' : 'Simpan perubahan'}
            </Button>
            <Button variant="outline" onClick={cegah.mintaTutup}>
              Batal
            </Button>
            {item.dipakai === 0 ? (
              <Button variant="bahaya" disabled={sibuk} onClick={() => void hapus()}>
                {yakinHapus ? 'Yakin hapus?' : 'Hapus jabatan'}
              </Button>
            ) : (
              <p className="text-sm text-coral-dark">Hapus hanya jika tidak dipakai.</p>
            )}
          </>
        )}
      </div>
      {bolehTulis && level && (
        <div className="mt-5 border-t border-hairline pt-4">
          <h3 className="text-base font-semibold">Pengaturan level</h3>
          <Label className="mt-3">
            Nama level
            <Input value={namaLevel} placeholder={level.nama} onChange={(e) => setNamaLevel(e.target.value)} />
          </Label>
          <Button variant="outline" className="mt-3 w-full" onClick={() => void ubahLevel()} disabled={sibuk}>
            Ubah level
          </Button>
          <p className="mt-2 text-xs text-steel">Mengubah nama level tidak mengubah atasan.</p>
        </div>
      )}
    </section>
  );
}
