import { useState } from 'react';
import { pesanError, type LokasiAbsen } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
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

// HR attendance locations: GPS radius per site (server clamps 30–2000 m).
export function Lokasi() {
  const daftar = useQueryAman(['kelola-lokasi'], () => klien.get<LokasiAbsen[]>('/hris/locations'));
  const [form, setForm] = useState<FormLokasi>(AWAL);
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const isi = (l: LokasiAbsen) =>
    setForm({ id: l.id, nama: l.nama, lat: String(l.lat), lng: String(l.lng), radius: String(l.radius), aktif: l.aktif });

  const simpan = async () => {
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
      setForm(AWAL);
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
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Lokasi absen</h1>

      <section aria-label="Tambah atau ubah lokasi" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">{form.id ? 'Ubah lokasi' : 'Tambah lokasi'}</h2>
        <div className="mt-3 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Nama
            <input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} className="input-teks" />
          </label>
          <div className="grid grid-cols-2 gap-2">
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
            Radius meter (30–2000)
            <input type="number" min={30} max={2000} value={form.radius} onChange={(e) => setForm({ ...form, radius: e.target.value })} className="input-teks" />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} className="h-5 w-5 accent-brand-yellow" />
            Aktif
          </label>
          {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
          {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => void simpan()} disabled={sibuk} className="btn btn-primer flex-1 disabled:opacity-60">
              {sibuk ? 'Menyimpan…' : 'Simpan lokasi'}
            </button>
            {form.id && (
              <button type="button" onClick={() => setForm(AWAL)} className="btn btn-sekunder">
                Batal
              </button>
            )}
          </div>
        </div>
      </section>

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
              <button type="button" onClick={() => isi(l)} className="btn btn-sekunder mt-2 w-full md:w-auto">
                Ubah
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
