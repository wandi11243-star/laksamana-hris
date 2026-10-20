import { useState } from 'react';
import {
  pesanError,
  type Divisi,
  type Shift,
  type TodayResponse,
} from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { LembarBawah } from '../../komponen/LembarBawah';
import { StatusAsync } from '../../komponen/StatusAsync';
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
      setSalah('Warna harus #RRGGBB.');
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
          <button type="button" onClick={() => buka('tambah', null)} className="btn btn-primer">
            Tambah shift
          </button>
        )}
      </div>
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
        <p role="status" className="kartu text-sm text-steel">Belum ada shift.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {baris.map((s) => (
            <li key={s.kode} className="kartu">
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
                    <button type="button" onClick={() => void nonaktifkan(s)} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
                      {sibuk ? 'Memproses…' : 'Nonaktifkan'}
                    </button>
                    <button type="button" onClick={() => setTawarNonaktif('')} className="btn btn-sekunder">
                      Batal
                    </button>
                  </div>
                </div>
              ) : (
                bolehTulis && (
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => buka('ubah', s)} className="btn btn-sekunder flex-1 md:flex-none">
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => void hapus(s)}
                      disabled={sibuk}
                      className="btn btn-sekunder flex-1 text-coral-dark disabled:opacity-60 md:flex-none"
                    >
                      {yakinHapus === s.kode ? 'Yakin hapus?' : 'Hapus'}
                    </button>
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}

      <LembarBawah terbuka={lembar !== null} tutup={tutup} judul={lembar === 'tambah' ? 'Tambah shift' : `Ubah ${fokus?.nama ?? ''}`}>
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Nama
            <input value={nama} onChange={(e) => setNama(e.target.value)} maxLength={32} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Warna
            <span className="flex items-center gap-2">
              <input
                type="color"
                value={/^#[0-9A-Fa-f]{6}$/.test(warna) ? warna : '#7A756B'}
                onChange={(e) => setWarna(e.target.value)}
                aria-label="Pilih warna"
                className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-hairline-soft bg-canvas"
              />
              <input value={warna} onChange={(e) => setWarna(e.target.value)} aria-label="Warna heksadesimal" placeholder="#RRGGBB" className="input-teks" />
            </span>
          </label>
          {!(fokus != null && KUNCI.includes(fokus.kode)) && (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-ink">Blok jam ({blok.length} dari 3)</legend>
                {blok.map((b, i) => (
                  <div key={i} className="flex items-end gap-2">
                    <label className="flex flex-1 flex-col gap-1 text-sm text-ink">
                      Mulai {i + 1}
                      <input type="time" value={b.mulai} onChange={(e) => aturBlok(i, 'mulai', e.target.value)} className="input-teks" />
                    </label>
                    <label className="flex flex-1 flex-col gap-1 text-sm text-ink">
                      Selesai {i + 1}
                      <input type="time" value={b.selesai} onChange={(e) => aturBlok(i, 'selesai', e.target.value)} className="input-teks" />
                    </label>
                    {blok.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setBlok((list) => list.filter((_, j) => j !== i))}
                        aria-label={`Hapus blok ${i + 1}`}
                        className="btn btn-sekunder min-h-11 shrink-0 px-3"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                ))}
                {blok.length < 3 && (
                  <button type="button" onClick={() => setBlok((list) => [...list, { mulai: '', selesai: '' }])} className="btn btn-sekunder self-start">
                    Tambah blok
                  </button>
                )}
                <p className="text-xs text-steel">Blok berurutan dan tidak bertumpuk; hanya blok terakhir boleh lewat tengah malam.</p>
              </fieldset>
              <fieldset className="flex flex-col gap-1">
                <legend className="text-sm font-medium text-ink">Divisi shift (kosong = semua)</legend>
                {divisiShift.length === 0 ? (
                  <p className="text-xs text-steel">Belum ada divisi shift.</p>
                ) : (
                  <ul className="flex max-h-44 flex-col gap-1 overflow-y-auto">
                    {divisiShift.map((d) => (
                      <li key={d.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-2 text-sm text-ink hover:bg-canvas">
                          <input
                            type="checkbox"
                            checked={divisiPilih.includes(d.kode)}
                            onChange={(e) => setDivisiPilih((s) => (e.target.checked ? [...s, d.kode] : s.filter((v) => v !== d.kode)))}
                            className="h-5 w-5 accent-brand-yellow"
                          />
                          {d.nama} ({d.kode})
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </fieldset>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={libur} onChange={(e) => setLibur(e.target.checked)} className="h-5 w-5 accent-brand-yellow" />
                Hari libur (tanpa jam)
              </label>
            </>
          )}
          {(fokus == null || KUNCI.includes(fokus.kode)) && lembar === 'ubah' && (
            <p className="text-xs text-steel">Shift terkunci: hanya nama, warna dan urutan yang bisa diubah.</p>
          )}
          {lembar === 'ubah' && (
            <>
              <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                Urutan (angka)
                <input type="number" value={urutan} onChange={(e) => setUrutan(e.target.value)} className="input-teks" />
              </label>
              {!(fokus != null && KUNCI.includes(fokus.kode)) && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                  <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} className="h-5 w-5 accent-brand-yellow" />
                  Aktif
                </label>
              )}
            </>
          )}
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => void simpan()} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
              {sibuk ? 'Menyimpan…' : lembar === 'tambah' ? 'Simpan shift' : 'Simpan perubahan'}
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
