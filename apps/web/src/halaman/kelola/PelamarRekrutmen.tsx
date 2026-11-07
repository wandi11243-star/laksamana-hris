import { useState } from 'react';
import { pesanError, type Lowongan, type Pelamar, type TahapPelamar } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/komponen/ui/toggle-group';
import { ApiError, klien } from '../../lib/api';
import { useQueryAman } from '../../lib/query-aman';
import { labelStatusRekrutmen } from './rekrutmen-status';

const BERIKUTNYA: Partial<Record<TahapPelamar, TahapPelamar>> = {
  BARU: 'DISARING',
  DISARING: 'INTERVIEW',
  INTERVIEW: 'DITAWARI',
  DITAWARI: 'DITERIMA',
};

// Applicant management keeps the existing CV upload, stage, and screening flow.
// CVs are documents (PDF/DOCX/TXT), not photos.
export function PelamarRekrutmen() {
  const lowongan = useQueryAman(['kelola-lowongan'], () => klien.get<Lowongan[]>('/hris/lowongan'));
  const [lowonganAktif, setLowonganAktif] = useState('');
  const pelamar = useQueryAman(['kelola-pelamar', lowonganAktif], () =>
    klien.get<Pelamar[]>(`/hris/pelamar?lowongan=${encodeURIComponent(lowonganAktif)}`),
    { enabled: lowonganAktif !== '' });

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
    }, `Status pelamar diperbarui: ${labelStatusRekrutmen(ke)}.`);

  const tapis = (p: Pelamar) =>
    kirim(async () => {
      await klien.post(`/hris/pelamar/${p.id}/screen`, {});
      void pelamar.refetch();
    }, 'Saran AI tersimpan.');

  const hapus = (p: Pelamar) =>
    kirim(async () => {
      await klien.del(`/hris/pelamar/${p.id}`);
      void pelamar.refetch();
    }, 'Pelamar dihapus.');

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Pelamar</h1>
      {salah !== '' && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {ok !== '' && <p role="status" className="text-sm font-medium text-moss-dark">{ok}</p>}

      <section aria-label="Lowongan dan pelamar" className={cardVariants()}>
        <CardTitle>Lowongan dan pelamar</CardTitle>
        {(lowongan.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-steel">Belum ada lowongan terbuka.</p>
        ) : (
          <ToggleGroup
            aria-label="Lowongan"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={lowonganAktif === '' ? [] : [lowonganAktif]}
            onSelectionChange={(k) => {
              const v = [...k][0];
              if (v !== undefined) setLowonganAktif(String(v));
            }}
            className="mt-2 overflow-x-auto"
          >
            {(lowongan.data ?? []).map((l) => (
              <ToggleGroupItem key={l.id} id={l.id} className="shrink-0">
                {l.posisi} ({l.pelamar})
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        {lowonganAktif !== '' && (
          <div className="mt-3 flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <Label>
                Nama pelamar
                <Input value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} />
              </Label>
              <Label>
                Berkas CV (PDF/DOCX/TXT)
                <Input type="file" accept=".pdf,.docx,.txt" onChange={(e) => void unggah(e.target.files?.[0])} className="text-sm" />
              </Label>
            </div>
            {pelamar.isPending || pelamar.isError ? (
              <p className="text-sm text-steel">{pelamar.isPending ? 'Memuat…' : 'Gagal memuat pelamar.'}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(pelamar.data ?? []).map((p) => (
                  <li key={p.id} className="rounded-xl bg-surface p-3 text-sm text-ink">
                    <p className="font-semibold">{p.nama} · {labelStatusRekrutmen(p.tahap)}</p>
                    {p.skrining && <p className="text-xs text-steel">AI {p.skrining.skor}: {p.skrining.ringkasan}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {BERIKUTNYA[p.tahap] && (
                        <Button disabled={sibuk} onClick={() => void tahap(p, BERIKUTNYA[p.tahap] as TahapPelamar)}>
                          Lanjut ke {labelStatusRekrutmen(BERIKUTNYA[p.tahap] as TahapPelamar)}
                        </Button>
                      )}
                      <Button variant="outline" disabled={sibuk} onClick={() => void tapis(p)}>
                        Tapis AI
                      </Button>
                      <Button variant="bahaya" disabled={sibuk} onClick={() => void hapus(p)}>
                        Hapus
                      </Button>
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
