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
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Rekrutmen</h1>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Ajukan kebutuhan" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">Ajukan kebutuhan</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Divisi
            <input value={divisi} onChange={(e) => setDivisi(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Posisi
            <input value={posisi} onChange={(e) => setPosisi(e.target.value)} className="input-teks" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-ink">
            Alasan
            <input value={alasan} onChange={(e) => setAlasan(e.target.value)} className="input-teks" />
          </label>
        </div>
        <button type="button" onClick={ajukan} disabled={sibuk} className="btn btn-primer mt-3 disabled:opacity-60">
          Ajukan
        </button>
        {(permintaan.data ?? []).length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {(permintaan.data ?? []).map((m) => (
              <li key={m.id} className="rounded-xl bg-surface p-3 text-sm text-ink">
                <p className="font-semibold">{m.posisi} · {m.divisi} · {m.status}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void putus(m.id, 'DISETUJUI')} className="btn btn-primer flex-1">
                    Setujui
                  </button>
                  <button type="button" onClick={() => void putus(m.id, 'DITOLAK')} className="btn btn-sekunder flex-1">
                    Tolak
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Lowongan dan pelamar" className="kartu">
        <h2 className="text-lg font-medium tracking-tight text-ink">Lowongan dan pelamar</h2>
        {(lowongan.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-steel">Belum ada lowongan terbuka.</p>
        ) : (
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {(lowongan.data ?? []).map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLowonganAktif(l.id)}
                className={`tab-pil shrink-0 ${lowonganAktif === l.id ? 'tab-pil-aktif' : ''}`}
              >
                {l.posisi} ({l.pelamar})
              </button>
            ))}
          </div>
        )}
        {lowonganAktif !== '' && (
          <div className="mt-3 flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                Nama pelamar
                <input value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} className="input-teks" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                Berkas CV (PDF/DOCX/TXT)
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={(e) => void unggah(e.target.files?.[0])}
                  className="input-teks text-sm"
                />
              </label>
            </div>
            {pelamar.isPending || pelamar.isError ? (
              <p className="text-sm text-steel">{pelamar.isPending ? 'Memuat…' : 'Gagal memuat pelamar.'}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(pelamar.data ?? []).map((p) => (
                  <li key={p.id} className="rounded-xl bg-surface p-3 text-sm text-ink">
                    <p className="font-semibold">{p.nama} · {p.tahap}</p>
                    {p.skrining && <p className="text-xs text-steel">AI {p.skrining.skor}: {p.skrining.ringkasan}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {BERIKUTNYA[p.tahap] && (
                        <button type="button" onClick={() => void tahap(p, BERIKUTNYA[p.tahap] as TahapPelamar)} className="btn btn-primer">
                          Ke {BERIKUTNYA[p.tahap]}
                        </button>
                      )}
                      <button type="button" onClick={() => void tapis(p)} className="btn btn-sekunder">
                        Tapis AI
                      </button>
                      <button type="button" onClick={() => void hapus(p)} className="btn btn-sekunder text-coral-dark">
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
