import { useEffect, useState } from 'react';
import { pesanError, type PengumumanDetail, type PengumumanRingkas } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { CardTitle, cardVariants } from '@/komponen/ui/card';
import { Textarea } from '@/komponen/ui/textarea';
import { Input } from '@/komponen/ui/input';
import { Checkbox } from '@/komponen/ui/checkbox';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Label } from '@/komponen/ui/label';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { queryClient } from '../lib/query';

interface OpsiPengumuman {
  bolehAturHak?: boolean;
  global?: boolean;
  divisi: { id: string; nama: string }[];
  pengguna?: { id: string; nama: string }[];
  grant?: { user_id: string; nama: string; semua_divisi: boolean; divisi_ids: string[] }[];
}

const waktu = (value: string | null) => value ? new Date(value).toLocaleString('id-ID') : 'Belum terbit';

export function Pengumuman() {
  const daftar = useQueryAman(['pengumuman-kelola'], () => klien.get<PengumumanRingkas[]>('/hris/pengumuman?kelola=1'));
  const opsi = useQueryAman(['pengumuman-opsi'], () => klien.get<OpsiPengumuman>('/hris/pengumuman/options'));
  const [pilihan, setPilihan] = useState<string | null>(null);
  const [judul, setJudul] = useState('');
  const [isi, setIsi] = useState('');
  const [semua, setSemua] = useState(false);
  const [divisiIds, setDivisiIds] = useState<string[]>([]);
  const [userId, setUserId] = useState('');
  const [grantSemua, setGrantSemua] = useState(false);
  const [grantIds, setGrantIds] = useState<string[]>([]);
  const [galat, setGalat] = useState('');
  const [pesan, setPesan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const detail = useQueryAman(['pengumuman-edit', pilihan ?? ''], () =>
    klien.get<PengumumanDetail>(`/hris/pengumuman/${pilihan}?kelola=1`), { enabled: pilihan !== null },
  );
  const admin = opsi.data?.bolehAturHak === true;
  const bolehGlobal = opsi.data?.global === true || admin;
  const detailData = pilihan !== null && detail.data?.id === pilihan ? detail.data : null;
  const berubahForm = detailData !== null && (judul !== detailData.judul || isi !== detailData.isi || semua !== detailData.semua
    || [...divisiIds].sort().join(',') !== [...detailData.divisi_ids].sort().join(','));

  useEffect(() => {
    if (detail.data && detail.data.id === pilihan) {
      setJudul(detail.data.judul);
      setIsi(detail.data.isi);
      setSemua(detail.data.semua);
      setDivisiIds(detail.data.divisi_ids);
    }
  }, [detail.data, pilihan]);

  const reset = (pesanAkhir = '') => {
    setPilihan(null);
    setJudul('');
    setIsi('');
    setSemua(false);
    setDivisiIds(opsi.data?.divisi[0] ? [opsi.data.divisi[0].id] : []);
    setGalat('');
    setPesan(pesanAkhir);
  };

  const muatUlang = async () => {
    await daftar.refetch();
    await opsi.refetch();
    await queryClient.invalidateQueries({ queryKey: ['pengumuman'] });
  };

  const simpan = async () => {
    setGalat('');
    setPesan('');
    const target = { judul: judul.trim(), isi: isi.trim(), semua, divisi_ids: semua ? [] : divisiIds };
    setSibuk(true);
    try {
      if (pilihan === null) {
        const baru = await klien.post<PengumumanDetail>('/hris/pengumuman', target);
        setPilihan(baru.id);
        setPesan('Draf tersimpan. Periksa kembali sebelum diterbitkan.');
      } else {
        await klien.patch(`/hris/pengumuman/${pilihan}`, { ...target, berubah: detailData?.berubah });
        setPesan('Perubahan pengumuman tersimpan.');
      }
      await muatUlang();
      if (pilihan !== null) await detail.refetch();
    } catch (e) {
      setGalat(pesanError((e as { code?: string }).code ?? '', 'Draf tidak dapat disimpan. Muat ulang lalu coba lagi.'));
    } finally { setSibuk(false); }
  };

  const aksi = async (jenis: 'publish' | 'archive') => {
    if (!pilihan || !detailData || berubahForm) return;
    setGalat('');
    setPesan('');
    setSibuk(true);
    try {
      await klien.post(`/hris/pengumuman/${pilihan}/${jenis}`, { berubah: detailData.berubah });
      setPesan(jenis === 'publish' ? 'Pengumuman sudah diterbitkan.' : 'Pengumuman sudah diarsipkan.');
      await muatUlang();
      if (jenis === 'archive') reset('Pengumuman sudah diarsipkan.');
      else await detail.refetch();
    } catch (e) {
      setGalat(pesanError((e as { code?: string }).code ?? '', 'Tindakan tidak berhasil. Muat ulang lalu coba lagi.'));
    } finally { setSibuk(false); }
  };

  const simpanHak = async () => {
    setGalat('');
    setPesan('');
    setSibuk(true);
    try {
      await klien.put('/hris/pengumuman/grant', { user_id: userId, semua_divisi: grantSemua, divisi_ids: grantSemua ? [] : grantIds });
      setPesan('Hak mengelola pengumuman sudah diberikan.');
      setUserId('');
      await opsi.refetch();
    } catch (e) {
      setGalat(pesanError((e as { code?: string }).code ?? '', 'Hak tidak dapat disimpan.'));
    } finally { setSibuk(false); }
  };

  const cabutHak = async (id: string) => {
    setGalat('');
    setSibuk(true);
    try {
      await klien.del(`/hris/pengumuman/grant/${encodeURIComponent(id)}`);
      setPesan('Hak mengelola sudah dicabut.');
      await opsi.refetch();
    } catch (e) {
      setGalat(pesanError((e as { code?: string }).code ?? '', 'Hak tidak dapat dicabut.'));
    } finally { setSibuk(false); }
  };

  const pilihDivisi = (id: string, checked: boolean) => setDivisiIds((before) =>
    checked ? [...new Set([...before, id])] : before.filter((value) => value !== id),
  );
  const tidakDiubah = detailData?.status === 'archived';
  const labelPenerima = (jenis: 'semua' | 'divisi', dipilih: boolean) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
      <input type="radio" name="penerima" checked={dipilih} disabled={tidakDiubah} onChange={() => setSemua(jenis === 'semua')} />
      {jenis === 'semua' ? 'Semua kru' : 'Pilih divisi'}
    </label>
  );

  if (daftar.isPending || opsi.isPending) return <p role="status" className="text-sm text-steel">Memuat pengumuman…</p>;
  if (daftar.isError || opsi.isError) return <section className={cardVariants()}><p role="alert" className="text-sm text-coral-dark">{pesanError((daftar.error as { code?: string } | null)?.code ?? (opsi.error as { code?: string } | null)?.code ?? '', 'Akses atau daftar pengumuman tidak tersedia.')}</p><Button variant="outline" className="mt-3" onClick={() => { void daftar.refetch(); void opsi.refetch(); }}>Coba lagi</Button></section>;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-steel">Beranda kru</p><h1 className="text-2xl font-semibold tracking-tight text-ink">Pengumuman</h1></div>
        <Button onClick={reset}>Tulis pengumuman</Button>
      </header>

      {(galat !== '' || pesan !== '') && <p role={galat ? 'alert' : 'status'} className={`rounded-lg border p-3 text-sm ${galat ? 'border-coral-dark/30 text-coral-dark' : 'border-hairline text-moss-dark'}`}>{galat || pesan}</p>}

      <section className={cardVariants()}>
        <CardTitle>{pilihan === null ? 'Pengumuman Anda' : detailData?.judul ?? 'Memuat pengumuman'}</CardTitle>
        {daftar.data?.length ? <ul className="mt-3 divide-y divide-hairline-soft">
          {daftar.data.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <button type="button" onClick={() => { setPilihan(p.id); setGalat(''); }} className="min-h-11 min-w-0 flex-1 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue">
              <span className="block whitespace-normal break-words text-sm font-medium text-ink [overflow-wrap:anywhere]">{p.judul}</span>
              <span className="mt-0.5 block text-xs text-steel">{p.status === 'published' ? `Terbit ${waktu(p.published_at)}` : p.status === 'draft' ? 'Draf' : 'Diarsipkan'}</span>
            </button>
            <span className="rounded-md bg-surface px-2 py-1 text-xs text-steel">{p.semua ? 'Semua kru' : p.divisi_nama.join(', ')}</span>
          </li>)}
        </ul> : <p role="status" className="mt-3 text-sm text-steel">Belum ada pengumuman yang Anda kelola.</p>}
      </section>

      {(pilihan === null || detailData !== null || detail.isError) && (
        <section className={cardVariants()}>
          <CardTitle>{pilihan === null ? 'Tulis draf' : detailData?.status === 'draft' ? 'Sunting draf' : detailData?.status === 'published' ? 'Sunting pengumuman' : 'Rincian pengumuman'}</CardTitle>
          {pilihan !== null && detail.isError ? <div className="mt-3 flex flex-wrap items-center gap-3"><p role="alert" className="text-sm text-coral-dark">Pengumuman tidak dapat dimuat.</p><Button variant="outline" size="sm" onClick={() => void detail.refetch()}>Coba lagi</Button></div> : pilihan !== null && !detailData ? <p role="status" className="mt-3 text-sm text-steel">Memuat pengumuman…</p> : <div className="mt-4 flex flex-col gap-4">
            <Label className="gap-1.5" htmlFor="pengumuman-judul">Judul
              <Input id="pengumuman-judul" value={judul} maxLength={180} onChange={(e) => setJudul(e.currentTarget.value)} disabled={tidakDiubah} />
            </Label>
            <Label className="gap-1.5" htmlFor="pengumuman-isi">Isi pengumuman
              <Textarea id="pengumuman-isi" value={isi} maxLength={20000} onChange={(e) => setIsi(e.currentTarget.value)} disabled={tidakDiubah} />
            </Label>
            <fieldset disabled={tidakDiubah} className="flex flex-col gap-2 text-sm text-ink">
              <legend className="mb-1 font-medium">Penerima</legend>
              {bolehGlobal && labelPenerima('semua', semua)}
              {labelPenerima('divisi', !semua)}
              {!semua && <div className="grid gap-1 border-l-2 border-hairline pl-3">
                {opsi.data.divisi.map((d) => <Checkbox key={d.id} isSelected={divisiIds.includes(d.id)} isDisabled={tidakDiubah} onChange={(checked) => pilihDivisi(d.id, checked)}>{d.nama}</Checkbox>)}
                {opsi.data.divisi.length === 0 && <p className="text-sm text-steel">Belum ada divisi yang dapat dipilih.</p>}
              </div>}
            </fieldset>
            {detailData && <div className="text-xs text-steel">Penulis: {detailData.author_name}{detailData.published_at && ` · Terbit ${waktu(detailData.published_at)}`}{detailData.updated_at && detailData.published_at && Date.parse(detailData.updated_at) > Date.parse(detailData.published_at) && ` · Diperbarui ${waktu(detailData.updated_at)}`}</div>}
            <div className="flex flex-wrap gap-2">
              {(!detailData || detailData.status !== 'archived') && <Button isDisabled={sibuk || !judul.trim() || !isi.trim() || (!semua && divisiIds.length === 0)} onClick={() => void simpan()}>{pilihan === null ? 'Simpan draf' : 'Simpan perubahan'}</Button>}
              {detailData?.status === 'draft' && <Button variant="kuning" isDisabled={sibuk || berubahForm} onClick={() => void aksi('publish')}>Terbitkan sekarang</Button>}
              {detailData && detailData.status !== 'archived' && <Button variant="bahaya" isDisabled={sibuk || berubahForm} onClick={() => void aksi('archive')}>Arsipkan</Button>}
              {pilihan !== null && <Button variant="outline" isDisabled={sibuk} onClick={reset}>Tutup pengumuman</Button>}
            </div>
          </div>}
        </section>
      )}

      {admin && <section className={cardVariants()}>
        <CardTitle>Hak pengelola pengumuman</CardTitle>
        <p className="mt-1 text-sm text-steel">Hak ini hanya berlaku untuk pengumuman. Hak ini tidak membuka menu Kelola HRIS.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Label className="gap-1.5">Pilih karyawan
            <NativeSelect value={userId} onChange={(e) => setUserId(e.currentTarget.value)}>
              <option value="">Pilih nama</option>{opsi.data.pengguna?.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
            </NativeSelect>
          </Label>
          <Checkbox className="self-end" isSelected={grantSemua} onChange={(value) => setGrantSemua(value)}>Semua divisi</Checkbox>
        </div>
        {!grantSemua && <div className="mt-3 grid gap-1 sm:grid-cols-2">{opsi.data.divisi.map((d) => <Checkbox key={d.id} isSelected={grantIds.includes(d.id)} onChange={(checked) => setGrantIds((before) => checked ? [...new Set([...before, d.id])] : before.filter((x) => x !== d.id))}>{d.nama}</Checkbox>)}</div>}
        <Button className="mt-3" isDisabled={sibuk || !userId || (!grantSemua && grantIds.length === 0)} onClick={() => void simpanHak()}>Berikan hak</Button>
        {!!opsi.data.grant?.length && <ul className="mt-4 divide-y divide-hairline-soft border-t border-hairline-soft">{opsi.data.grant.map((g) => <li key={g.user_id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span>{g.nama} · {g.semua_divisi ? 'semua divisi' : (g.divisi_ids.map((id) => opsi.data.divisi.find((d) => d.id === id)?.nama ?? id).join(', '))}</span><Button variant="bahaya" size="sm" isDisabled={sibuk} onClick={() => void cabutHak(g.user_id)}>Cabut hak</Button></li>)}</ul>}
      </section>}
    </div>
  );
}
