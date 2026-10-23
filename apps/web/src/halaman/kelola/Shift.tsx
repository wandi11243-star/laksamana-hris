import { useState } from 'react';
import {
  pesanError,
  type Divisi,
  type Shift,
  type TodayResponse,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';
import { TabHub } from '../../komponen/TabHub';
import { TAB_JADWAL } from '../../komponen/hubKelola';
import { validasiBlok, validasiWarna, type BlokForm } from './shift-blok';

// Shift master data (ADR-0012 J1-J4): list with color sample and per-block
// hours, add/edit with 1-3 validated blocks, shift-division scoping, libur,
// and delete with a deactivate fallback. Locked shifts (OFF/IZIN/CUTI/LAIN)
// only rename, recolor and reorder. Writes are HR only.

type Lembar = 'tambah' | 'ubah' | null;

const KUNCI = ['OFF', 'IZIN', 'CUTI', 'LAIN'];

function jamTampil(blok: Array<{ mulai: string; selesai: string }>): string {
  const ganti = (j: string): string => j.replace(':', '.');
  return blok.map((b) => `${ganti(b.mulai)}–${ganti(b.selesai)}`).join(' · ');
}

export function Shift() {
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-shift'], () => klien.get<Shift[]>('/hris/kelola/shift'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const [lembar, setLembar] = useState<Lembar>(null);
  const [fokus, setFokus] = useState<Shift | null>(null);
  const [nama, setNama] = useState('');
  const [warna, setWarna] = useState('#7A756B');
  const [blok, setBlok] = useState<BlokForm[]>([{ mulai: '', selesai: '' }]);
  const [divisiPilih, setDivisiPilih] = useState<string[]>([]);
  const [libur, setLibur] = useState(false);
  const [urutan, setUrutan] = useState('');
  const [aktif, setAktif] = useState(true);
  const [yakinHapus, setYakinHapus] = useState('');
  const [tawarNonaktif, setTawarNonaktif] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const divisiShift = (divisi.data ?? []).filter((d) => d.jenis === 'shift');

  const muatUlang = () => {
    void daftar.refetch();
  };

  const buka = (l: Lembar, s: Shift | null) => {
    setFokus(s);
    setNama(s?.nama ?? '');
    setWarna(s?.warna ?? '#7A756B');
    setBlok(s && s.blok.length > 0 ? s.blok.map((b) => ({ mulai: b.mulai, selesai: b.selesai })) : [{ mulai: '', selesai: '' }]);
    setDivisiPilih(s?.divisi ?? []);
    setLibur(s?.libur ?? false);
    setUrutan(s ? String(s.urutan) : '');
    setAktif(s ? s.aktif : true);
    setYakinHapus('');
    setTawarNonaktif('');
    setSalah('');
    setLembar(l);
  };

  const tutup = () => {
    setLembar(null);
    setSalah('');
  };

  // Dirty check against the snapshot taken in buka(): tambah compares to
  // blanks, ubah compares every editable field including SPLIT blocks.
  const blokAwal = (s: Shift | null): BlokForm[] =>
    s && s.blok.length > 0 ? s.blok.map((b) => ({ mulai: b.mulai, selesai: b.selesai })) : [{ mulai: '', selesai: '' }];
  const kotor =
    lembar === 'tambah'
      ? nama.trim() !== '' ||
        warna !== '#7A756B' ||
        blok.some((b) => b.mulai !== '' || b.selesai !== '') ||
        divisiPilih.length > 0 ||
        libur || urutan.trim() !== '' || !aktif
      : lembar === 'ubah' && fokus
        ? nama !== (fokus.nama ?? '') ||
          warna !== (fokus.warna ?? '#7A756B') ||
          JSON.stringify(blok) !== JSON.stringify(blokAwal(fokus)) ||
          JSON.stringify([...divisiPilih].sort()) !== JSON.stringify([...(fokus.divisi ?? [])].sort()) ||
          libur !== fokus.libur ||
          urutan !== String(fokus.urutan) ||
          aktif !== fokus.aktif
        : false;
  const cegah = useTanyaBuang(lembar !== null, kotor, sibuk, tutup);

  const galatVersi = (e: unknown, baku: string) => {
    if (e instanceof ApiError && e.code === 'conflict') {
      setSalah(`${e.message} Muat ulang lalu coba lagi.`);
      muatUlang();
      return;
    }
    setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : baku);
  };

  const aturBlok = (i: number, k: keyof BlokForm, v: string) =>
    setBlok((b) => b.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const simpan = async () => {
    const terkunci = fokus != null && KUNCI.includes(fokus.kode);
    if (nama.trim() === '') {
      setSalah('Isi nama shift.');
      return;
    }
    if (!validasiWarna(warna)) {
      setSalah('Warna harus format #RRGGBB, mis. #8B6914.');
      return;
    }
    const galatBlok = terkunci ? null : validasiBlok(blok.filter((b) => b.mulai !== '' || b.selesai !== ''), libur);
    if (galatBlok) {
      setSalah(galatBlok);
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const isi = blok.filter((b) => b.mulai !== '' || b.selesai !== '');
      if (lembar === 'tambah') {
        await klien.post('/hris/kelola/shift', {
          nama: nama.trim(),
          warna: warna.trim(),
          libur,
          ...(!libur ? { blok: isi } : {}),
          ...(divisiPilih.length > 0 ? { divisi: divisiPilih } : {}),
        });
        setOk('Shift tersimpan.');
      } else if (fokus) {
        await klien.patch(`/hris/kelola/shift/${fokus.kode}`, terkunci
          ? {
            nama: nama.trim(),
            warna: warna.trim(),
            ...(urutan.trim() !== '' ? { urutan: Number(urutan) } : {}),
          }
          : {
            nama: nama.trim(),
            warna: warna.trim(),
            libur,
            blok: libur ? [] : isi,
            divisi: divisiPilih,
            ...(urutan.trim() !== '' ? { urutan: Number(urutan) } : {}),
            aktif,
          });
        setOk('Perubahan tersimpan.');
      }
      tutup();
      muatUlang();
    } catch (e) {
      galatVersi(e, 'Gagal menyimpan shift.');
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async (s: Shift) => {
    if (yakinHapus !== s.kode) {
      setYakinHapus(s.kode);
      setTawarNonaktif('');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.del(`/hris/kelola/shift/${s.kode}`);
      setYakinHapus('');
      setTawarNonaktif('');
      setOk('Shift dihapus.');
      muatUlang();
    } catch (e) {
      setYakinHapus('');
      if (e instanceof ApiError && e.code === 'shift_dipakai') {
        // Used shifts cannot be deleted; deactivation keeps history intact.
        setTawarNonaktif(s.kode);
        setSalah(e.message);
        return;
      }
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menghapus shift.');
    } finally {
      setSibuk(false);
    }
  };

  const nonaktifkan = async (s: Shift) => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await klien.patch(`/hris/kelola/shift/${s.kode}`, { aktif: false });
      setTawarNonaktif('');
      setOk('Shift dinonaktifkan.');
      muatUlang();
    } catch (e) {
      galatVersi(e, 'Gagal menonaktifkan shift.');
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
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Shift</h1>
        {bolehTulis && (
          <Button onClick={() => buka('tambah', null)}>Tambah shift</Button>
        )}
      </div>
      <TabHub label="Sub-bagian jadwal" tab={TAB_JADWAL} />
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {salah !== '' && lembar === null && tawarNonaktif === '' && (
        <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>
      )}

      {memuat || gagal ? (
        <StatusAsync
          status={memuat ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat shift.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : baris.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Belum ada shift.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-2">
          {baris.map((s) => (
            <li key={s.kode} className={cardVariants()}>
              <div className="flex items-center gap-2">
                <span aria-hidden className="h-6 w-6 shrink-0 rounded-md border border-hairline-soft" style={{ backgroundColor: s.warna }} />
                <p className="text-sm font-semibold text-ink">{s.nama}</p>
                <span className="ml-auto text-xs text-steel">{s.aktif ? 'Aktif' : 'Nonaktif'}</span>
              </div>
              <p className="mt-1 text-xs text-steel">
                {s.libur ? 'Libur' : s.blok.length >= 2 ? jamTampil(s.blok) : `${s.mulai}–${s.selesai}`}
                {` · ${s.divisi.length === 0 ? 'Semua divisi' : s.divisi.join(', ')}`}
                {s.terkunci ? ' · Terkunci' : ''}
              </p>
              {tawarNonaktif === s.kode ? (
                <div role="alert" className="mt-2 flex flex-col gap-2">
                  <p className="text-sm font-medium text-ink">{salah !== '' ? salah : 'Shift sudah pernah dipakai di jadwal.'}</p>
                  <div className="flex gap-2">
                    <Button onClick={() => void nonaktifkan(s)} disabled={sibuk} className="flex-1">
                      {sibuk ? 'Memproses…' : 'Nonaktifkan'}
                    </Button>
                    <Button variant="outline" onClick={() => setTawarNonaktif('')}>
                      Batal
                    </Button>
                  </div>
                </div>
              ) : (
                bolehTulis && (
                  <div className="mt-2 flex gap-2">
                    <Button variant="outline" onClick={() => buka('ubah', s)} className="flex-1 md:flex-none">
                      Ubah
                    </Button>
                    <Button variant="bahaya" onClick={() => void hapus(s)} disabled={sibuk} className="flex-1 md:flex-none">
                      {yakinHapus === s.kode ? 'Yakin hapus?' : 'Hapus'}
                    </Button>
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}

      <LembarBawah pusat ukuran="lebar" sibuk={sibuk} terbuka={lembar !== null} tutup={cegah.mintaTutup} judul={lembar === 'tambah' ? 'Tambah shift' : `Ubah ${fokus?.nama ?? ''}`}>
        <div className="flex flex-col gap-3">
          <Label>
            Nama
            <Input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={32} />
          </Label>
          <Label>
            Warna penanda
            <span className="flex items-center gap-2">
              {/* Native picker on purpose: the OS color sheet, no custom popover. */}
              <input
                type="color"
                value={/^#[0-9A-Fa-f]{6}$/.test(warna) ? warna : '#7A756B'}
                onChange={(e) => setWarna(e.target.value)}
                aria-label="Pilih warna"
                className="h-11 w-14 shrink-0 cursor-pointer rounded-lg border border-input bg-canvas"
              />
              <Input value={warna} onChange={(e) => setWarna(e.target.value)} aria-label="Warna heksadesimal" placeholder="mis. #8B6914" />
            </span>
          </Label>
          {!(fokus != null && KUNCI.includes(fokus.kode)) && (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-ink">Blok jam ({blok.length} dari 3) — isi jam masuk & pulang tiap blok</legend>
                {blok.map((b, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <Label className="flex-1 font-normal">
                      Mulai {i + 1}
                      <Input type="time" value={b.mulai} onChange={(e) => aturBlok(i, 'mulai', e.target.value)} />
                    </Label>
                    <Label className="flex-1 font-normal">
                      Selesai {i + 1}
                      <Input type="time" value={b.selesai} onChange={(e) => aturBlok(i, 'selesai', e.target.value)} />
                    </Label>
                    {blok.length > 1 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setBlok((list) => list.filter((_, j) => j !== i))}
                        aria-label={`Hapus blok ${i + 1}`}
                      >
                        Hapus
                      </Button>
                    )}
                  </div>
                ))}
                {blok.length < 3 && (
                  <Button variant="outline" onClick={() => setBlok((list) => [...list, { mulai: '', selesai: '' }])} className="self-start">
                    Tambah blok
                  </Button>
                )}
                <p className="text-xs text-steel">Blok berurutan dan tidak bertumpuk; hanya blok terakhir boleh lewat tengah malam (mis. 18:00–02:00). Contoh istirahat panjang: Blok 1 11:00–15:00, Blok 2 18:00–23:00.</p>
              </fieldset>
              <fieldset className="flex flex-col gap-1">
                <legend className="text-sm font-medium text-ink">Berlaku untuk divisi (kosong = semua divisi)</legend>
                {divisiShift.length === 0 ? (
                  <p className="text-xs text-steel">Belum ada divisi shift. Biarkan kosong = berlaku semua divisi.</p>
                ) : (
                  <ul className="flex max-h-44 flex-col gap-1 overflow-y-auto">
                    {divisiShift.map((d) => (
                      <li key={d.id}>
                        <Checkbox
                          isSelected={divisiPilih.includes(d.kode)}
                          onChange={(v) => setDivisiPilih((s) => (v ? [...s, d.kode] : s.filter((x) => x !== d.kode)))}
                          className="rounded-xl px-2 hover:bg-surface"
                        >
                          {d.nama} ({d.kode})
                        </Checkbox>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
              <Checkbox isSelected={libur} onChange={setLibur}>
                Hari libur (tidak ada jam kerja)
              </Checkbox>
            </>
          )}
          {(fokus == null || KUNCI.includes(fokus.kode)) && lembar === 'ubah' && (
            <p className="text-xs text-steel">Shift bawaan sistem (OFF/IZIN/CUTI/LAIN): hanya nama, warna, dan urutan yang bisa diubah. Jam tidak bisa diubah.</p>
          )}
          {lembar === 'ubah' && (
            <>
              <Label>
                Urutan (angka)
                <Input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} />
              </Label>
              {!(fokus != null && KUNCI.includes(fokus.kode)) && (
                <Checkbox isSelected={aktif} onChange={setAktif}>
                  Aktif
                </Checkbox>
              )}
            </>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {cegah.tanya && <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />}
          <div className="flex gap-2">
            <Button onClick={() => void simpan()} disabled={sibuk} className="flex-1">
              {sibuk ? 'Menyimpan…' : lembar === 'tambah' ? 'Simpan shift' : 'Simpan perubahan'}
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
