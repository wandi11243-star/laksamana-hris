import { useState } from 'react';
import { pesanError, type LokasiAbsen } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { ambilPosisiTerbaik } from '../../lib/lokasi';
import { uraiKoordinat } from '../../lib/koordinat';
import { useQueryAman } from '../../lib/query-aman';
import { LembarBawah } from '../../komponen/LembarBawah';
import { Peta } from '../../komponen/Peta';
import { StatusAsync } from '../../komponen/StatusAsync';

interface FormLokasi {
  id?: string;
  nama: string;
  lat: string;
  lng: string;
  radius: string;
  aktif: boolean;
}

const AWAL: FormLokasi = { nama: '', lat: '', lng: '', radius: '120', aktif: true };

function keLokasi(l: LokasiAbsen): FormLokasi {
  return { id: l.id, nama: l.nama, lat: String(l.lat), lng: String(l.lng), radius: String(l.radius), aktif: l.aktif };
}

function bacaTitik(form: FormLokasi): { lat: number; lng: number } | null {
  if (form.lat.trim() === '' || form.lng.trim() === '') return null;
  const lat = Number(form.lat);
  const lng = Number(form.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

// Location editor (P4): tap or drag the pin, slide the radius with a live
// circle, jump to the current GPS fix, or paste a Maps link. The plain
// text fields stay as a fallback below the map.
function IsiFormLokasi({
  awal,
  sibuk,
  salah,
  simpan,
  batal,
}: {
  awal: FormLokasi;
  sibuk: boolean;
  salah: string;
  simpan: (form: FormLokasi) => void;
  batal: () => void;
}) {
  const [form, setForm] = useState<FormLokasi>(awal);
  const [tempel, setTempel] = useState('');
  const [salahTempel, setSalahTempel] = useState('');
  const [mencari, setMencari] = useState(false);
  const [salahPosisi, setSalahPosisi] = useState('');

  const titik = bacaTitik(form);
  const radiusN = Number(form.radius);
  const radiusTampil = Number.isFinite(radiusN) ? Math.min(2000, Math.max(30, Math.round(radiusN))) : 120;

  const pakaiPosisi = async () => {
    setMencari(true);
    setSalahPosisi('');
    try {
      const pos = await ambilPosisiTerbaik();
      setForm((f) => ({ ...f, lat: pos.lat.toFixed(6), lng: pos.lng.toFixed(6) }));
    } catch (e) {
      setSalahPosisi(e instanceof Error ? e.message : 'Lokasi tidak didapat.');
    } finally {
      setMencari(false);
    }
  };

  const taruhTempel = () => {
    const hasil = uraiKoordinat(tempel);
    if (!hasil) {
      setSalahTempel('Tautan tak dikenali. Tempel tautan Google Maps atau koordinat "lat, lng".');
      return;
    }
    setSalahTempel('');
    setForm((f) => ({ ...f, lat: String(hasil.lat), lng: String(hasil.lng) }));
  };

  const aturTitik = (lat: number, lng: number) =>
    setForm((f) => ({ ...f, lat: lat.toFixed(6), lng: lng.toFixed(6) }));

  return (
    <div className="flex flex-col gap-3">
      <Peta
        jepit={titik}
        onKetuk={aturTitik}
        onGeserJepit={aturTitik}
        lingkaran={titik ? [{ ...titik, radius: radiusTampil }] : []}
        kelasTinggi="h-56"
        label="Peta titik lokasi"
      />
      <div className="flex flex-col gap-2 md:flex-row">
        <button type="button" onClick={() => void pakaiPosisi()} disabled={mencari} className="btn btn-sekunder flex-1 disabled:opacity-60">
          {mencari ? 'Mencari…' : 'Pakai posisi saya sekarang'}
        </button>
      </div>
      {salahPosisi !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salahPosisi}</p>}
      <label className="flex flex-col gap-1 text-sm font-medium text-ink">
        Tempel tautan Google Maps atau koordinat
        <span className="flex gap-2">
          <input
            value={tempel}
            onChange={(e) => setTempel(e.target.value)}
            placeholder="https://maps.google.com/?q=-6.2,106.8"
            aria-label="Tempel tautan Google Maps atau koordinat"
            className="input-teks"
          />
          <button type="button" onClick={taruhTempel} className="btn btn-sekunder shrink-0">
            Taruh titik
          </button>
        </span>
      </label>
      {salahTempel !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salahTempel}</p>}
      <label className="flex flex-col gap-1 text-sm font-medium text-ink">
        Nama
        <input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} className="input-teks" />
      </label>
      <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Latitude
          <input value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} inputMode="decimal" className="input-teks" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-ink">
          Longitude
          <input value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} inputMode="decimal" className="input-teks" />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium text-ink">
        Radius meter (30–2000): {radiusTampil} m
        <input
          type="range"
          min={30}
          max={2000}
          step={10}
          value={radiusTampil}
          onChange={(e) => setForm({ ...form, radius: e.target.value })}
          aria-label="Radius meter"
          className="min-h-11 w-full accent-brand-yellow"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-ink">
        Radius meter (angka)
        <input type="number" min={30} max={2000} value={form.radius} onChange={(e) => setForm({ ...form, radius: e.target.value })} className="input-teks" />
      </label>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} className="h-5 w-5 accent-brand-yellow" />
        Aktif
      </label>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => simpan(form)} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
          {sibuk ? 'Menyimpan…' : 'Simpan lokasi'}
        </button>
        <button type="button" onClick={batal} className="btn btn-sekunder">
          Batal
        </button>
      </div>
    </div>
  );
}

// HR attendance locations: GPS radius per site (server clamps 30–2000 m).
export function Lokasi() {
  const daftar = useQueryAman(['kelola-lokasi'], () => klien.get<LokasiAbsen[]>('/hris/locations'));
  const [sheet, setSheet] = useState<{ buka: boolean; awal: FormLokasi }>({ buka: false, awal: AWAL });
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const tutup = () => {
    setSheet((s) => ({ ...s, buka: false }));
    setSalah('');
  };

  const simpan = async (form: FormLokasi) => {
    if (form.nama.trim() === '') {
      setSalah('Isi nama lokasi.');
      return;
    }
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      const body = {
        ...(form.id ? { id: form.id } : {}),
        nama: form.nama.trim(),
        lat: form.lat === '' ? undefined : Number(form.lat),
        lng: form.lng === '' ? undefined : Number(form.lng),
        radius: Number(form.radius),
        aktif: form.aktif,
      };
      if (form.id) {
        await klien.patch(`/hris/locations/${form.id}`, body);
      } else {
        await klien.post('/hris/locations', body);
      }
      tutup();
      setOk('Lokasi tersimpan.');
      void daftar.refetch();
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan lokasi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[22px] font-medium tracking-tight text-ink">Lokasi absen</h1>
        <button
          type="button"
          onClick={() => {
            setSalah('');
            setSheet({ buka: true, awal: AWAL });
          }}
          className="btn btn-primer"
        >
          Tambah lokasi
        </button>
      </div>
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      {daftar.isPending || daftar.isError ? (
        <StatusAsync
          status={daftar.isPending ? 'memuat' : 'gagal'}
          kosong={false}
          salah={daftar.error ? pesanError((daftar.error as { code?: string }).code ?? '', 'Gagal memuat lokasi.') : ''}
          cobaLagi={() => daftar.refetch()}
          offline={!navigator.onLine}
        >{() => null}</StatusAsync>
      ) : (daftar.data ?? []).length === 0 ? (
        <p role="status" className="kartu text-sm text-steel">Belum ada lokasi.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {(daftar.data ?? []).map((l) => (
            <li key={l.id} className="kartu">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{l.nama}</p>
                <span className="text-xs text-steel">{l.aktif ? 'Aktif' : 'Nonaktif'}</span>
              </div>
              <p className="text-xs text-steel">Radius {l.radius} m</p>
              <button
                type="button"
                onClick={() => {
                  setSalah('');
                  setSheet({ buka: true, awal: keLokasi(l) });
                }}
                className="btn btn-sekunder mt-2 w-full md:w-auto"
              >
                Ubah
              </button>
            </li>
          ))}
        </ul>
      )}

      <LembarBawah
        terbuka={sheet.buka}
        tutup={tutup}
        judul={sheet.awal.id ? 'Ubah lokasi' : 'Tambah lokasi'}
      >
        <IsiFormLokasi
          key={sheet.awal.id ?? 'baru'}
          awal={sheet.awal}
          sibuk={sibuk}
          salah={salah}
          simpan={(f) => void simpan(f)}
          batal={tutup}
        />
      </LembarBawah>
    </div>
  );
}
