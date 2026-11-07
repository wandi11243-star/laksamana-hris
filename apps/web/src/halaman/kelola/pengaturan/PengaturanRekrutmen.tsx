import { useState } from 'react';
import { Check, UserPlus, UsersThree, X } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { cardVariants } from '@/komponen/ui/card';
import { PilihPengguna } from '../../../komponen/PilihPengguna';
import { ApiError, klien, pesanError } from '../../../lib/api';
import type { PenggunaResponse } from '@laksamana/api';
import { useQueryAman } from '../../../lib/query-aman';
import { useToday } from '../../../lib/today';
import { KartuPertanyaan } from './KartuPertanyaan';

interface PengaturanRekrutmenData { rekrutmenPenyetuju: string[] }

export function PengaturanRekrutmen() {
  const today = useToday();
  const query = useQueryAman(['hris-settings'], () => klien.get<PengaturanRekrutmenData>('/hris/settings'));
  const daftarPengguna = useQueryAman(['pengguna'], () => klien.get<PenggunaResponse>('/hris/pengguna'));
  const [pilihan, setPilihan] = useState('');
  const [salah, setSalah] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const penyetuju = query.data?.rekrutmenPenyetuju ?? [];
  const bolehUbah = today.data?.bolehKelola === true;

  const simpan = async (daftar: string[]) => {
    setSibuk(true); setSalah(''); setPesan('');
    try {
      await klien.put('/hris/settings', { data: { rekrutmenPenyetuju: daftar } });
      setPesan('Aturan penyetuju disimpan. Permintaan yang sedang berjalan tidak berubah.');
      void query.refetch();
    } catch (e) { setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Pengaturan belum tersimpan.'); }
    finally { setSibuk(false); }
  };

  const tambah = () => {
    if (!pilihan || penyetuju.includes(pilihan)) return;
    void simpan([...penyetuju, pilihan]);
    setPilihan('');
  };
  const hapus = (id: string) => void simpan(penyetuju.filter((uid) => uid !== id));

  return <div className="flex flex-col gap-4">
    {query.isPending ? <p role="status" className="text-sm text-steel">Memuat pengaturan…</p> : query.isError ? <p role="alert" className="text-sm text-coral-dark">Pengaturan rekrutmen belum bisa dimuat.</p> : <KartuPertanyaan
      tint="bg-lilac-light"
      ikon={<UsersThree size={20} weight="bold" />}
      judul="Siapa yang menyetujui lowongan baru?"
      jawab={penyetuju.length === 0 ? 'Cukup HR. Setelah HR memeriksa, draf lowongan langsung dibuat.' : 'HR memeriksa lebih dulu, lalu salah satu orang yang dipilih dapat menyetujui.'}
      isi={<div className="flex flex-col gap-3">
        <p className="text-sm text-steel">Berlaku juga untuk lowongan yang dibuka HR sendiri.</p>
        <div className="flex flex-wrap items-end gap-2"><div className="min-w-56 flex-1"><PilihPengguna label="Tambah penyetuju" nilai={pilihan} ubah={setPilihan} /></div><Button variant="outline" onClick={tambah} disabled={!bolehUbah || !pilihan || sibuk}><UserPlus aria-hidden size={17} />Tambah orang</Button></div>
        {penyetuju.length > 0 ? <ul className="flex flex-wrap gap-2">{penyetuju.map((uid) => { const nama = daftarPengguna.data?.pengguna.find((p) => p.id === uid)?.nama ?? 'Pengguna tidak tersedia'; return <li key={uid} className="flex min-h-11 items-center gap-2 rounded-full bg-surface px-3 text-sm text-ink"><span>{nama}</span><button type="button" aria-label={`Hapus penyetuju ${nama}`} onClick={() => hapus(uid)} disabled={!bolehUbah || sibuk} className="grid size-8 place-items-center rounded-full hover:bg-hairline-soft disabled:opacity-50"><X aria-hidden size={16} /></button></li>; })}</ul> : <p className="rounded-xl bg-surface p-3 text-sm text-steel">Belum ada orang yang ditunjuk. Keputusan HR menjadi keputusan akhir.</p>}
      </div>}
      efek="Perubahan berlaku untuk permintaan baru. Permintaan yang sedang berjalan mengikuti tahapnya saat ini."
      bisaUbah={bolehUbah}
      alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah penyetuju."
      ekstra={salah ? <p role="alert" className="mt-2 text-sm text-coral-dark">{salah}</p> : pesan ? <p role="status" className="mt-2 flex items-center gap-2 text-sm text-moss-dark"><Check aria-hidden size={16} />{pesan}</p> : null}
    />}
    {!bolehUbah && today.isSuccess && <p className={`${cardVariants()} text-sm text-steel`}>Daftar penyetuju hanya dapat diubah Admin Modul HRIS.</p>}
  </div>;
}
