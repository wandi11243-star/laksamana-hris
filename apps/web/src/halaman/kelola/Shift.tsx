import { useState } from 'react';
import {
  pesanError,
  type Divisi,
  type Shift,
} from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Card, cardVariants } from '@/komponen/ui/card';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Switch } from '@/komponen/ui/switch';
import { ApiError, klien } from '../../lib/api';
import { formatDurasi } from '../../lib/durasi';
import { useQueryAman } from '../../lib/query-aman';
import { useToday } from '../../lib/today';
import { KonfirmasiBuang, useTanyaBuang } from '../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';
import { TabNavRoster } from '../../komponen/TabNavRoster';
import { validasiBlok, validasiWarna, type BlokForm } from './shift-blok';
import { ShiftParttimeBagian } from './ShiftParttime';

// Shift master data (ADR-0012 J1-J4): list with color sample and per-block
// hours, add/edit with 1-3 validated blocks, shift-division scoping, libur,
// and delete with a deactivate fallback. Locked shifts (OFF/IZIN/CUTI/LAIN)
// only rename, recolor and reorder. Writes are HR only.

type Lembar = 'tambah' | 'ubah' | null;
type Bentuk = 'rentang' | 'blok';

// Default flexible work time: 9 hours, as the owner set for Office.
const JAM_FLEKSIBEL = '9';

const KUNCI = ['OFF', 'IZIN', 'CUTI', 'LAIN'];

function jamTampil(blok: Array<{ mulai: string; selesai: string }>): string {
  const ganti = (j: string): string => j.replace(':', '.');
  return blok.map((b) => `${ganti(b.mulai)}–${ganti(b.selesai)}`).join(' · ');
}

function aturanTampil(s: Shift): string {
  const t = s.toleransi != null ? ` · Toleransi telat ${s.toleransi} menit` : '';
  return s.fleksibel_menit ? `${t} · Fleksibel ${formatDurasi(s.fleksibel_menit)}` : t;
}

export function Shift() {
  const today = useToday();
  const bolehTulis = today.data?.lingkup === 'semua';
  const daftar = useQueryAman(['kelola-shift'], () => klien.get<Shift[]>('/hris/kelola/shift'));
  const divisi = useQueryAman(['kelola-divisi'], () => klien.get<Divisi[]>('/hris/kelola/divisi'));
  const [lembar, setLembar] = useState<Lembar>(null);
  const [fokus, setFokus] = useState<Shift | null>(null);
  const [nama, setNama] = useState('');
  const [warna, setWarna] = useState('#7A756B');
  const [blok, setBlok] = useState<BlokForm[]>([{ mulai: '', selesai: '' }]);
  const [bentuk, setBentuk] = useState<Bentuk>('rentang');
  const [divisiPilih, setDivisiPilih] = useState<string[]>([]);
  const [libur, setLibur] = useState(false);
  const [urutan, setUrutan] = useState('');
  const [aktif, setAktif] = useState(true);
  const [toleransi, setToleransi] = useState('');
  const [fleksibel, setFleksibel] = useState(false);
  const [jamFleksibel, setJamFleksibel] = useState(JAM_FLEKSIBEL);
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
    setBentuk(s && s.blok.length >= 2 ? 'blok' : 'rentang');
    setDivisiPilih(s?.divisi ?? []);
    setLibur(s?.libur ?? false);
    setUrutan(s ? String(s.urutan) : '');
    setAktif(s ? s.aktif : true);
    setToleransi(s?.toleransi != null ? String(s.toleransi) : '');
    setFleksibel(Boolean(s?.fleksibel_menit));
    setJamFleksibel(s?.fleksibel_menit ? String(s.fleksibel_menit / 60) : JAM_FLEKSIBEL);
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
        libur || urutan.trim() !== '' || !aktif || toleransi.trim() !== '' || fleksibel
      : lembar === 'ubah' && fokus
        ? nama !== (fokus.nama ?? '') ||
          warna !== (fokus.warna ?? '#7A756B') ||
          JSON.stringify(blok) !== JSON.stringify(blokAwal(fokus)) ||
          bentuk !== (fokus.blok.length >= 2 ? 'blok' : 'rentang') ||
          JSON.stringify([...divisiPilih].sort()) !== JSON.stringify([...(fokus.divisi ?? [])].sort()) ||
          libur !== fokus.libur ||
          urutan !== String(fokus.urutan) ||
          aktif !== fokus.aktif ||
          toleransi !== (fokus.toleransi != null ? String(fokus.toleransi) : '') ||
          fleksibel !== Boolean(fokus.fleksibel_menit) ||
          (fleksibel && Number(jamFleksibel) * 60 !== fokus.fleksibel_menit)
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
    if (!terkunci && bentuk === 'blok' && blok.filter((b) => b.mulai !== '' || b.selesai !== '').length < 2) {
      setSalah('Jadwal beberapa blok perlu sedikitnya dua blok dengan jam lengkap.');
      return;
    }
    const galatBlok = terkunci ? null : validasiBlok(blok.filter((b) => b.mulai !== '' || b.selesai !== ''), libur);
    if (galatBlok) {
      setSalah(galatBlok);
      return;
    }
    const tol = toleransi.trim() === '' ? null : Number(toleransi);
    if (tol !== null && (!Number.isInteger(tol) || tol < 0 || tol > 120)) {
      setSalah('Toleransi telat harus angka 0 sampai 120 menit.');
      return;
    }
    const pakaiFleksibel = fleksibel && bentuk === 'rentang' && !libur;
    const menitFleksibel = Math.round(Number(jamFleksibel) * 60);
    if (pakaiFleksibel && !(menitFleksibel >= 60 && menitFleksibel <= 900)) {
      setSalah('Lama kerja fleksibel harus 1 sampai 15 jam.');
      return;
    }
    const aturan = { toleransi: libur ? null : tol, fleksibel_menit: pakaiFleksibel ? menitFleksibel : null };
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
          ...aturan,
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
            ...aturan,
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
  const splitBelumLengkap = baris.filter((s) => s.aktif && `${s.kode} ${s.nama}`.toUpperCase().includes('SPLIT') && s.blok.length < 2);

  return (
    <div className="flex flex-col gap-4">
      <TabNavRoster aktifId="shift" />
      <div className="flex items-center justify-between gap-2">
        <h1 className="judul-halaman text-ink">Shift</h1>
        {bolehTulis && (
          <Button onClick={() => buka('tambah', null)}>Tambah shift</Button>
        )}
      </div>
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
      {salah !== '' && lembar === null && tawarNonaktif === '' && (
        <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>
      )}
      {splitBelumLengkap.length > 0 && (
        <section role="alert" className="rounded-xl border border-yellow-dark/30 bg-surface-yellow p-3">
          <p className="text-sm font-medium text-ink">
            Shift SPLIT belum punya 2 blok. Kru akan tercatat satu shift panjang {splitBelumLengkap[0]?.mulai}–{splitBelumLengkap[0]?.selesai}. Atur jam Blok 1 dan Blok 2.
          </p>
          <Button variant="outline" className="mt-2" onClick={() => buka('ubah', splitBelumLengkap[0] ?? null)}>
            Atur {splitBelumLengkap[0]?.kode}
          </Button>
        </section>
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
                {!s.libur && s.blok.length >= 2 && ' · Beberapa blok'}
                {!s.libur && s.kode === 'SPLIT' && s.blok.length < 2 && ' · Belum diatur sebagai beberapa blok'}
                {` · ${s.divisi.length === 0 ? 'Semua divisi' : s.divisi.join(', ')}`}
                {!s.libur && aturanTampil(s)}
                {s.terkunci ? ' · Terkunci' : ''}
              </p>
              {s.aktif && `${s.kode} ${s.nama}`.toUpperCase().includes('SPLIT') && s.blok.length < 2 && (
                <p role="note" className="mt-2 text-sm font-medium text-yellow-dark">
                  Jam blok split belum diatur. Kru tercatat satu shift panjang.
                </p>
              )}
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

      <ShiftParttimeBagian />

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
                <legend className="text-sm font-medium text-ink">Bentuk jadwal</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant={bentuk === 'rentang' ? 'default' : 'outline'}
                    onClick={() => {
                      setBentuk('rentang');
                      setBlok((lama) => [lama[0] ?? { mulai: '', selesai: '' }]);
                    }}
                    aria-pressed={bentuk === 'rentang'}
                  >Satu rentang</Button>
                  <Button
                    type="button"
                    variant={bentuk === 'blok' ? 'default' : 'outline'}
                    onClick={() => {
                      setBentuk('blok');
                      setBlok((lama) => lama.length >= 2 ? lama : [...lama, { mulai: '', selesai: '' }]);
                    }}
                    aria-pressed={bentuk === 'blok'}
                  >Beberapa blok</Button>
                </div>
                {fokus?.kode === 'SPLIT' && fokus.blok.length < 2 && (
                  <p className="rounded-lg border border-yellow-dark/30 bg-yellow-light px-3 py-2 text-sm text-ink">
                    SPLIT ini masih tersimpan sebagai satu rentang ({fokus.mulai}–{fokus.selesai}). Jadwal belum memakai pasangan masuk/pulang per blok. Pilih “Beberapa blok” dan isi jam yang ditetapkan HR; jam lama tidak dipecah otomatis.
                  </p>
                )}
                {bentuk === 'blok' && (
                  <p className="text-xs text-steel">Setiap blok perlu absen masuk dan pulang. Durasi kerja dijumlah tanpa jeda; jam pulang awal/akhir yang belum diisi tidak akan tersimpan.</p>
                )}
              </fieldset>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-ink">
                  {bentuk === 'rentang' ? 'Jam kerja' : `Blok kerja (${blok.length} dari 3)`}
                </legend>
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
                {bentuk === 'blok' && blok.length < 3 && (
                  <Button variant="outline" onClick={() => setBlok((list) => [...list, { mulai: '', selesai: '' }])} className="self-start">
                    Tambah blok
                  </Button>
                )}
                {bentuk === 'blok' && <p className="text-xs text-steel">Blok 1 → jeda → Blok 2. Jeda tidak dihitung sebagai durasi kerja. Blok harus berurutan dan tidak bertumpuk; hanya blok terakhir boleh melewati tengah malam.</p>}
              </fieldset>
              {!libur && (
                <Label>
                  Toleransi telat (menit)
                  <Input type="number" min={0} max={120} value={toleransi} onChange={(e) => setToleransi(e.target.value)} aria-describedby="ket-toleransi" />
                  <span id="ket-toleransi" className="text-xs font-normal text-steel">Kosongkan untuk memakai toleransi umum di Pengaturan. Isi 0 kalau tidak ada toleransi.</span>
                </Label>
              )}
              {!libur && bentuk === 'rentang' && (
                <div className="flex flex-col gap-2">
                  <Switch isSelected={fleksibel} onChange={setFleksibel} aria-describedby="ket-fleksibel">
                    Aktifkan jam fleksibel
                  </Switch>
                  {fleksibel && (
                    <Label>
                      Lama kerja dari absen masuk (jam)
                      <Input type="number" min={1} max={15} step={0.5} value={jamFleksibel} onChange={(e) => setJamFleksibel(e.target.value)} />
                    </Label>
                  )}
                  <p id="ket-fleksibel" className="text-xs text-steel">
                    {fleksibel
                      ? 'Aktif: datang lebih awal boleh pulang lebih cepat. Datang lewat jam masuk wajib catatan, tanpa persetujuan. Jam pulang dihitung dari absen masuk, dan tidak telat kalau lama kerjanya terpenuhi.'
                      : 'Tidak aktif: telat dan jam pulang mengikuti jam shift.'}
                  </p>
                </div>
              )}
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
