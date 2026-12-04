import { useState } from 'react';
import { X } from '@phosphor-icons/react';
import { pesanError, type Divisi, type Karyawan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { StatusAsync } from '../../../komponen/StatusAsync';
import type { PropsDetailDivisi } from './kontrak';

type Editor = 'ubah' | 'kepala' | 'pindah' | 'karir' | null;
const MAKS_RINGKAS = 200;
export function DetailDivisi({ divisiId, tutup, berubah, pilihOrang }: PropsDetailDivisi) {
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-divisi-ringkas'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const karyawan = useQueryAman(['kelola-karyawan-aktif'], () =>
    klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'),
  );
  const divisi = daftar.data?.find((d) => d.id === divisiId);
  const [editor, setEditor] = useState<Editor>(null);
  const [nama, setNama] = useState('');
  const [jenis, setJenis] = useState('kantor');
  const [urutan, setUrutan] = useState('');
  const [aktif, setAktif] = useState(true);
  const [kepalaPilih, setKepalaPilih] = useState<string[]>([]);
  const [tujuan, setTujuan] = useState('');
  const [berlakuDari, setBerlakuDari] = useState('');
  const [ringkas, setRingkas] = useState('');
  const [deskripsiKarir, setDeskripsiKarir] = useState('');
  const [yakinHapus, setYakinHapus] = useState(false);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [ok, setOk] = useState('');
  const anggota = (karyawan.data ?? []).filter((k) => k.divisi?.id === divisiId);
  const buka = (mode: Editor) => {
    if (!divisi) return;
    setNama(divisi.nama);
    setJenis(divisi.jenis);
    setUrutan(String(divisi.urutan));
    setAktif(divisi.aktif);
    setKepalaPilih(divisi.kepala.map((k) => k.user_id));
    setTujuan('');
    setBerlakuDari('');
    setRingkas(divisi.karir_ringkas ?? '');
    setDeskripsiKarir(divisi.karir_deskripsi ?? '');
    setSalah('');
    setEditor(mode);
  };
  const tutupEditor = () => {
    setEditor(null);
    setSalah('');
  };
  const kotor =
    editor === 'ubah'
      ? nama !== (divisi?.nama ?? '') ||
        jenis !== (divisi?.jenis ?? 'kantor') ||
        urutan !== String(divisi?.urutan ?? '') ||
        aktif !== (divisi?.aktif ?? true)
      : editor === 'kepala'
      ? JSON.stringify([...kepalaPilih].sort()) !==
        JSON.stringify([...(divisi?.kepala.map((k) => k.user_id) ?? [])].sort())
      : editor === 'pindah'
      ? tujuan !== '' || berlakuDari !== ''
      : editor === 'karir'
      ? ringkas !== (divisi?.karir_ringkas ?? '') || deskripsiKarir !== (divisi?.karir_deskripsi ?? '')
      : false;
  const cegah = useTanyaBuang(editor !== null, kotor, sibuk, tutupEditor);
  const galatVersi = (e: unknown, baku: string) => {
    if (e instanceof ApiError && e.code === 'conflict') {
      setSalah(`${e.message} Muat ulang lalu coba lagi.`);
      void daftar.refetch();
      return;
    }
    setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : baku);
  };
  const simpan = async () => {
    if (!divisi) return;
    if (editor === 'ubah' && !nama.trim()) {
      setSalah('Isi nama divisi.');
      return;
    }
    if (editor === 'pindah' && !tujuan) {
      setSalah('Pilih divisi tujuan.');
      return;
    }
    if (editor === 'karir' && ringkas.trim().length > MAKS_RINGKAS) {
      setSalah(`Ringkasan maksimal ${MAKS_RINGKAS} karakter.`);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      if (editor === 'ubah')
        await klien.patch(`/hris/kelola/divisi/${divisi.id}`, {
          nama: nama.trim(),
          jenis,
          ...(urutan.trim() ? { urutan: Number(urutan) } : {}),
          aktif,
          berubah: divisi.berubah,
        });
      if (editor === 'karir')
        await klien.patch(`/hris/kelola/divisi/${divisi.id}`, {
          karir_ringkas: ringkas.trim() || null,
          karir_deskripsi: deskripsiKarir.trim() || null,
          berubah: divisi.berubah,
        });
      if (editor === 'kepala') await klien.put(`/hris/kelola/divisi/${divisi.id}/kepala`, { user_ids: kepalaPilih });
      if (editor === 'pindah') {
        const hasil = await klien.post<{ dipindah: number }>(`/hris/kelola/divisi/${divisi.id}/pindahkan`, {
          ke: tujuan,
          ...(berlakuDari ? { berlaku_dari: berlakuDari } : {}),
        });
        setOk(`${hasil.dipindah} anggota dipindah. Divisi ini bisa dihapus bila sudah kosong dan tanpa kepala.`);
      }
      tutupEditor();
      void daftar.refetch();
      void karyawan.refetch();
      berubah();
    } catch (e) {
      galatVersi(
        e,
        editor === 'ubah'
          ? 'Gagal menyimpan perubahan.'
          : editor === 'kepala'
          ? 'Gagal menyimpan kepala.'
          : editor === 'karir'
          ? 'Gagal menyimpan teks website karir.'
          : 'Gagal memindah anggota.',
      );
    } finally {
      setSibuk(false);
    }
  };
  const hapus = async () => {
    if (!divisi) return;
    if (!yakinHapus) {
      setYakinHapus(true);
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/hris/kelola/divisi/${divisi.id}`);
      berubah();
      tutup();
    } catch (e) {
      setYakinHapus(false);
      galatVersi(e, 'Gagal menghapus divisi.');
    } finally {
      setSibuk(false);
    }
  };
  if (daftar.isPending || today.isPending)
    return (
      <StatusAsync
        status="memuat"
        kosong={false}
        salah=""
        cobaLagi={() => void daftar.refetch()}
        offline={!navigator.onLine}
      >
        {() => null}
      </StatusAsync>
    );
  if (daftar.isError || today.isError || !divisi)
    return (
      <StatusAsync
        status="gagal"
        kosong={false}
        salah={pesanError((daftar.error as { code?: string } | null)?.code ?? '', 'Divisi tidak dapat dimuat.')}
        cobaLagi={() => void daftar.refetch()}
        offline={!navigator.onLine}
      >
        {() => null}
      </StatusAsync>
    );
  return (
    <section aria-labelledby="judul-detail-divisi" className="rounded-xl border border-hairline bg-canvas p-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-steel">Detail divisi</p>
          <h2 id="judul-detail-divisi" className="mt-1 text-ink text-lg font-bold lg:text-xl">
            {divisi.nama}
          </h2>
        </div>
        <Button variant="ghost" size="icon" aria-label="Tutup detail" onClick={tutup}>
          <X size={19} />
        </Button>
      </header>
      <dl className="mt-4 grid grid-cols-[6rem_1fr] gap-y-2 border-b border-hairline pb-4 text-sm">
        <dt className="text-steel">Jenis</dt>
        <dd>{divisi.jenis === 'shift' ? 'Shift' : 'Kantor'}</dd>
        <dt className="text-steel">Status</dt>
        <dd>{divisi.aktif ? 'Aktif' : 'Nonaktif'}</dd>
      </dl>
      <div className="border-b border-hairline py-4">
        <h3 className="text-sm font-semibold">Kepala divisi</h3>
        {divisi.kepala.length ? (
          <ul className="mt-2 space-y-2">
            {divisi.kepala.map((k) => (
              <li key={k.user_id}>
                <button
                  className={
                    'min-h-11 text-left text-sm font-medium text-ink underline-offset-2 ' +
                    'hover:underline focus-visible:outline focus-visible:outline-2 ' +
                    'focus-visible:outline-gold-deep'
                  }
                  onClick={() => pilihOrang(k.user_id)}
                >
                  {k.nama}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-steel">Belum ada kepala.</p>
        )}
      </div>
      <div className="py-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">{divisi.anggota} anggota</h3>
        </div>
        {karyawan.isPending || karyawan.isError ? (
          <StatusAsync
            status={karyawan.isPending ? 'memuat' : 'gagal'}
            kosong={false}
            salah={pesanError((karyawan.error as { code?: string } | null)?.code ?? '', 'Gagal memuat anggota divisi.')}
            cobaLagi={() => void karyawan.refetch()}
            offline={!navigator.onLine}
          >
            {() => null}
          </StatusAsync>
        ) : anggota.length === 0 ? (
          <p role="status" className="mt-2 text-sm text-steel">
            Belum ada anggota.
          </p>
        ) : (
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
            {anggota.map((k) => (
              <li key={k.user_id}>
                <button
                  onClick={() => pilihOrang(k.user_id)}
                  className={
                    'flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left ' +
                    'hover:bg-surface focus-visible:outline focus-visible:outline-2 ' +
                    'focus-visible:outline-gold-deep'
                  }
                >
                  <span
                    aria-hidden
                    className="grid h-9 w-9 place-items-center rounded-full bg-surface text-xs font-semibold"
                  >
                    {k.nama
                      .split(/\s+/)
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <span className="text-sm font-medium">{k.nama}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="border-t border-hairline py-4">
        <h3 className="text-sm font-semibold">Website karir</h3>
        {divisi.karir_ringkas || divisi.karir_deskripsi ? (
          <dl className="mt-2 grid gap-2 text-sm">
            <div>
              <dt className="text-steel">Ringkasan</dt>
              <dd className="break-words text-ink">{divisi.karir_ringkas || 'Belum diisi.'}</dd>
            </div>
            <div>
              <dt className="text-steel">Tentang divisi</dt>
              <dd className="line-clamp-4 whitespace-pre-wrap break-words text-ink">
                {divisi.karir_deskripsi || 'Belum diisi.'}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-steel">
            Belum diisi. Divisi tampil di website karir tanpa keterangan.
          </p>
        )}
      </div>
      {ok && (
        <p role="status" className="border-t border-hairline py-3 text-sm text-moss-dark">
          {ok}
        </p>
      )}
      {salah && (
        <p role="alert" className="border-t border-hairline py-3 text-sm text-coral-dark">
          {salah}
        </p>
      )}
      {bolehTulis && (
        <div className="flex flex-col gap-2 border-t border-hairline pt-4">
          <Button onClick={() => buka('ubah')}>Ubah divisi</Button>
          <Button variant="outline" onClick={() => buka('kepala')}>
            Atur kepala
          </Button>
          <Button variant="outline" onClick={() => buka('pindah')}>
            Pindahkan anggota
          </Button>
          <Button variant="outline" onClick={() => buka('karir')}>
            Isi untuk website karir
          </Button>
          {divisi.anggota === 0 ? (
            <Button variant="bahaya" disabled={sibuk} onClick={() => void hapus()}>
              {yakinHapus ? 'Yakin hapus?' : 'Hapus divisi'}
            </Button>
          ) : (
            <p className="text-center text-sm text-coral-dark">Hapus hanya jika divisi kosong</p>
          )}
        </div>
      )}
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={editor === 'ubah'}
        tutup={cegah.mintaTutup}
        judul={`Ubah ${divisi.nama}`}
      >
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
          <p className="text-xs text-steel">Jenis hanya bisa diubah saat divisi belum memiliki anggota atau kepala.</p>
          <Label>
            Urutan (angka, opsional)
            <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
          </Label>
          <Checkbox isSelected={aktif} onChange={setAktif}>
            Aktif
          </Checkbox>
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <Button onClick={() => void simpan()} disabled={sibuk}>
            {sibuk ? 'Menyimpan…' : 'Simpan perubahan'}
          </Button>
          <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
            Batal
          </Button>
        </div>
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={editor === 'kepala'}
        tutup={cegah.mintaTutup}
        judul={`Kepala ${divisi.nama}`}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-steel">Pilih karyawan aktif. Boleh lebih dari satu.</p>
          {karyawan.isPending || karyawan.isError ? (
            <StatusAsync
              status={karyawan.isPending ? 'memuat' : 'gagal'}
              kosong={false}
              salah="Gagal memuat karyawan aktif."
              cobaLagi={() => void karyawan.refetch()}
              offline={!navigator.onLine}
            >
              {() => null}
            </StatusAsync>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {karyawan.data?.map((k) => (
                <li key={k.user_id}>
                  <Checkbox
                    isSelected={kepalaPilih.includes(k.user_id)}
                    onChange={(v) => setKepalaPilih((s) => (v ? [...s, k.user_id] : s.filter((x) => x !== k.user_id)))}
                  >
                    {k.nama}
                  </Checkbox>
                </li>
              ))}
            </ul>
          )}
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <Button onClick={() => void simpan()} disabled={sibuk}>
            Simpan kepala
          </Button>
          <Button variant="outline" onClick={cegah.mintaTutup}>
            Batal
          </Button>
        </div>
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={editor === 'pindah'}
        tutup={cegah.mintaTutup}
        judul={`Pindahkan anggota ${divisi.nama}`}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-steel">
            Semua anggota pindah sekaligus. Jabatan dan atasan tetap mengikuti data masing-masing.
          </p>
          <Label>
            Divisi tujuan
            <NativeSelect value={tujuan} onChange={(e) => setTujuan(e.target.value)}>
              <option value="">Pilih divisi</option>
              {daftar.data
                ?.filter((d) => d.aktif && d.id !== divisi.id)
                .map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.nama}
                  </option>
                ))}
            </NativeSelect>
          </Label>
          <Label>
            Berlaku dari (opsional)
            <Input type="date" value={berlakuDari} onChange={(e) => setBerlakuDari(e.target.value)} />
          </Label>
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <Button onClick={() => void simpan()} disabled={sibuk}>
            {sibuk ? 'Memindah…' : 'Pindahkan semua'}
          </Button>
          <Button variant="outline" onClick={cegah.mintaTutup}>
            Batal
          </Button>
        </div>
      </LembarBawah>
      <LembarBawah
        pusat
        ukuran="ringkas"
        sibuk={sibuk}
        terbuka={editor === 'karir'}
        tutup={cegah.mintaTutup}
        judul={`Website karir: ${divisi.nama}`}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-steel">
            Tampil di kotak divisi dan halaman lowongan pada website karir.
          </p>
          <Label>
            Ringkasan untuk website karir
            <Textarea
              rows={2}
              maxLength={MAKS_RINGKAS}
              value={ringkas}
              onChange={(e) => setRingkas(e.target.value)}
              placeholder="Satu kalimat tentang divisi ini"
            />
          </Label>
          <p className="text-xs text-steel">
            {ringkas.length} dari {MAKS_RINGKAS} karakter
          </p>
          <Label>
            Tentang divisi
            <Textarea
              rows={6}
              value={deskripsiKarir}
              onChange={(e) => setDeskripsiKarir(e.target.value)}
            />
          </Label>
          <p className="text-xs text-steel">
            Awali baris dengan “- ” untuk butir, kosongkan satu baris untuk paragraf baru.
          </p>
          {salah && (
            <p role="alert" className="text-sm text-coral-dark">
              {salah}
            </p>
          )}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <Button onClick={() => void simpan()} disabled={sibuk}>
            {sibuk ? 'Menyimpan…' : 'Simpan teks website'}
          </Button>
          <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
            Batal
          </Button>
        </div>
      </LembarBawah>
    </section>
  );
}
