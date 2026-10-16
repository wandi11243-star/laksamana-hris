import { useState } from 'react';
import { pesanError, type Lowongan, type Pelamar, type PermintaanTenaga, type TahapPelamar } from '@laksamana/api';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';

const BERIKUTNYA: Partial<Record<TahapPelamar, TahapPelamar>> = {
  BARU: 'DISARING',
  DISARING: 'INTERVIEW',
  INTERVIEW: 'DITAWARI',
  DITAWARI: 'DITERIMA',
};

// Recruitment: manpower requests (head/HR propose, HR then Owner decide),
// vacancies, applicants with CV upload, forward-only stages, AI screening
// advice (503 while AI is unconfigured). CVs are documents (PDF/DOCX/TXT),
// not photos: the file picker accepts documents only.
export function Rekrutmen() {
  const permintaan = useQueryAman(['kelola-permintaan'], () => klien.get<PermintaanTenaga[]>('/hris/permintaan'));
  const lowongan = useQueryAman(['kelola-lowongan'], () => klien.get<Lowongan[]>('/hris/lowongan'));
  const [lowonganAktif, setLowonganAktif] = useState('');
  const pelamar = useQueryAman(['kelola-pelamar', lowonganAktif], () =>
    klien.get<Pelamar[]>(`/hris/pelamar?lowongan=${encodeURIComponent(lowonganAktif)}`),
    { enabled: lowonganAktif !== '' });

  const [divisi, setDivisi] = useState('');
  const [posisi, setPosisi] = useState('');
  const [alasan, setAlasan] = useState('');
  const [namaBaru, setNamaBaru] = useState('');
  const [salah, setSalah] = useState('');
  const [ok, setOk] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kirim = async (jalan: () => Promise<unknown>, pesanOk: string) => {
    setSibuk(true);
    setSalah('');
    setOk('');
    try {
      await jalan();
      setOk(pesanOk);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan.');
    } finally {
      setSibuk(false);
    }
  };

  const ajukan = () => {
    if (divisi.trim() === '' || posisi.trim() === '') {
      setSalah('Isi divisi dan posisi.');
      return;
    }
    void kirim(async () => {
      await klien.post('/hris/permintaan', { divisi: divisi.trim(), posisi: posisi.trim(), alasan: alasan.trim() });
      setDivisi('');
      setPosisi('');
      setAlasan('');
      void permintaan.refetch();
      void lowongan.refetch();
    }, 'Kebutuhan diajukan.');
  };

  const putus = (id: string, status: string) =>
    kirim(async () => {
      await klien.post(`/hris/permintaan/${id}/decision`, { status });
      void permintaan.refetch();
      void lowongan.refetch();
    }, 'Keputusan tersimpan.');

  const unggah = async (berkas: File | undefined) => {
    if (!berkas || lowonganAktif === '' || namaBaru.trim() === '') {
      setSalah('Pilih lowongan, isi nama, dan pilih berkas PDF/DOCX/TXT.');
      return;
    }
    const base64: string = await new Promise((selesai, gagal) => {
      const baca = new FileReader();
      baca.onload = () => selesai(String(baca.result ?? '').split(',').pop() ?? '');
      baca.onerror = () => gagal(new Error('Berkas gagal dibaca.'));
      baca.readAsDataURL(berkas);
    });
    void kirim(async () => {
      await klien.post('/hris/pelamar', {
        lowongan_id: lowonganAktif, nama: namaBaru.trim(), cv: base64, cv_nama: berkas.name,
      });
      setNamaBaru('');
      void pelamar.refetch();
    }, 'Pelamar diunggah.');
  };

  const tahap = (p: Pelamar, ke: TahapPelamar) =>
    kirim(async () => {
      await klien.post(`/hris/pelamar/${p.id}/tahap`, { tahap: ke });
      void pelamar.refetch();
    }, `Pelamar ke tahap ${ke}.`);

  const tapis = (p: Pelamar) =>
    kirim(async () => {
      await klien.post(`/hris/pelamar/${p.id}/screen`, {});
      void pelamar.refetch();
    }, 'Saran AI tersimpan.');

  const hapus = (p: Pelamar) =>
    kirim(async () => {
      await klien.del(`/hris/pelamar/${p.id}`);
      void pelamar.refetch();
    }, 'Pelamar dihapus permanen.');

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Rekrutmen</h1>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-ditolak">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-valid">{ok}</p>}

      <section aria-label="Ajukan kebutuhan" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Ajukan kebutuhan</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Divisi
            <input value={divisi} onChange={(e) => setDivisi(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Posisi
            <input value={posisi} onChange={(e) => setPosisi(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Alasan
            <input value={alasan} onChange={(e) => setAlasan(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
          </label>
        </div>
        <button type="button" onClick={ajukan} disabled={sibuk} className="mt-3 min-h-11 rounded bg-emas px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          Ajukan
        </button>
        {(permintaan.data ?? []).length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {(permintaan.data ?? []).map((m) => (
              <li key={m.id} className="rounded bg-latar p-3 text-sm">
                <p className="font-semibold">{m.posisi} · {m.divisi} · {m.status}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void putus(m.id, 'DISETUJUI')} className="min-h-11 flex-1 rounded bg-valid px-3 text-sm font-semibold text-white">
                    Setujui
                  </button>
                  <button type="button" onClick={() => void putus(m.id, 'DITOLAK')} className="min-h-11 flex-1 rounded bg-ditolak px-3 text-sm font-semibold text-white">
                    Tolak
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Lowongan dan pelamar" className="rounded border border-garis bg-white p-4">
        <h2 className="font-bold">Lowongan dan pelamar</h2>
        {(lowongan.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-bisik">Belum ada lowongan terbuka.</p>
        ) : (
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {(lowongan.data ?? []).map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLowonganAktif(l.id)}
                className={`min-h-11 shrink-0 rounded border px-3 text-sm font-medium ${lowonganAktif === l.id ? 'border-emas bg-emas text-white' : 'border-garis text-emas'}`}
              >
                {l.posisi} ({l.pelamar})
              </button>
            ))}
          </div>
        )}
        {lowonganAktif !== '' && (
          <div className="mt-3 flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm font-medium">
                Nama pelamar
                <input value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} className="min-h-11 rounded border border-garis px-3 font-normal" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Berkas CV (PDF/DOCX/TXT)
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={(e) => void unggah(e.target.files?.[0])}
                  className="min-h-11 rounded border border-garis bg-white px-2 py-2 text-sm"
                />
              </label>
            </div>
            {pelamar.isPending || pelamar.isError ? (
              <p className="text-sm text-bisik">{pelamar.isPending ? 'Memuat…' : 'Gagal memuat pelamar.'}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(pelamar.data ?? []).map((p) => (
                  <li key={p.id} className="rounded bg-latar p-3 text-sm">
                    <p className="font-semibold">{p.nama} · {p.tahap}</p>
                    {p.skrining && <p className="text-xs text-bisik">AI {p.skrining.skor}: {p.skrining.ringkasan}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {BERIKUTNYA[p.tahap] && (
                        <button type="button" onClick={() => void tahap(p, BERIKUTNYA[p.tahap] as TahapPelamar)} className="min-h-11 rounded bg-emas px-3 text-sm font-semibold text-white">
                          Ke {BERIKUTNYA[p.tahap]}
                        </button>
                      )}
                      <button type="button" onClick={() => void tapis(p)} className="min-h-11 rounded border border-garis px-3 text-sm font-medium text-emas">
                        Tapis AI
                      </button>
                      <button type="button" onClick={() => void hapus(p)} className="min-h-11 rounded border border-garis px-3 text-sm font-medium text-ditolak">
                        Hapus
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
