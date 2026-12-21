import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { KonversiHasil, KonversiPratinjau } from '@laksamana/api';
import { Button, buttonVariants } from '@/komponen/ui/button';
import { NativeSelect } from '@/komponen/ui/native-select';
import { ApiError, klien, pesanError } from '../../lib/api';
import { formatHpIndonesia } from './format-hp';
import { Input } from '@/komponen/ui/input';

const angka = (n: number) => new Intl.NumberFormat('id-ID').format(n);
const tanggal = (s: string | null) => s ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(new Date(`${s}T00:00:00+07:00`)) : '—';

export function JadikanKaryawan({ id, selesai }: { id: string; selesai: () => void }) {
  const [data, setData] = useState<KonversiPratinjau>();
  const [jabatan, setJabatan] = useState('');
  const [status, setStatus] = useState('PROBATION');
  const [mulai, setMulai] = useState('');
  const [gaji, setGaji] = useState('');
  const [pin, setPin] = useState('');
  const [akun, setAkun] = useState('');
  const [hasil, setHasil] = useState<KonversiHasil>();
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const muat = async () => {
    const d = await klien.get<KonversiPratinjau>(`/hris/lamaran/${id}/konversi`);
    setData(d); setMulai(d.tanggal_mulai ?? ''); setGaji(String(d.nominal ?? ''));
    setJabatan((v) => v || d.jabatan[0]?.id || '');
  };
  useEffect(() => { void muat().catch(() => setSalah('Data konversi belum bisa dimuat.')); }, [id]);
  const kirim = async (pakaiId = akun) => {
    if (!data || !jabatan) { setSalah('Pilih jabatan terlebih dahulu.'); return; }
    setSibuk(true); setSalah('');
    const body = { jabatan_id: jabatan, status_kerja: status, tanggal_mulai: mulai, pin, ...(pakaiId ? { pakai_user_id: pakaiId } : {}), gaji_pokok: Number(gaji.replace(/\D/g, '')), berubah: data.berubah };
    try { setHasil(await klien.post<KonversiHasil>(`/hris/lamaran/${id}/konversi`, body)); selesai(); }
    catch (e) {
      if (e instanceof ApiError && e.code === 'nama_dipakai') {
        const d = e.details as { akun_mirip?: KonversiPratinjau['akun_mirip'] };
        setData({ ...data, akun_mirip: d?.akun_mirip ?? data.akun_mirip });
        setSalah('Pilih akun yang sudah ada atau buat akun baru.');
      } else setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Karyawan belum bisa dibuat.');
    } finally { setSibuk(false); }
  };
  if (!data) return <p role="status">Memuat data konversi…</p>;
  if (hasil?.konversi === 'SELESAI') return <section className="flex flex-col gap-3" role="status"><h3 className="text-xl font-semibold">{data.nama} sudah bergabung</h3>{hasil.user_id && <Link className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} to={`/kelola/karyawan/${hasil.user_id}`}>Lihat profil karyawan</Link>}<Link className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`} to="/kelola/onboarding">Lihat onboarding</Link></section>;
  return <section className="flex flex-col gap-4" aria-label="Jadikan karyawan">
    <h3 className="text-xl font-semibold">Jadikan karyawan · {data.nama}</h3>
    <div className="rounded-xl bg-surface p-4 text-sm"><h4 className="font-semibold">Ringkasan penawaran</h4><dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1"><dt>Nama</dt><dd>{data.nama}</dd><dt>HP</dt><dd>{formatHpIndonesia(data.hp)}</dd><dt>Divisi</dt><dd>{data.divisi_nama ?? data.divisi}</dd><dt>Posisi</dt><dd>{data.posisi}</dd><dt>Mulai kerja</dt><dd>{tanggal(data.tanggal_mulai)}</dd><dt>Gaji pokok</dt><dd>Rp {angka(data.nominal ?? 0)}</dd></dl></div>
    <h4 className="font-semibold">Lengkapi data karyawan</h4>
    <label className="grid gap-1 text-sm">Jabatan<NativeSelect required value={jabatan} onChange={e => setJabatan(e.target.value)}><option value="">Pilih jabatan</option>{data.jabatan.map(j => <option key={j.id} value={j.id}>{j.nama}</option>)}</NativeSelect></label>
    <label className="grid gap-1 text-sm">Status kerja<NativeSelect value={status} onChange={e => setStatus(e.target.value)}>{['PROBATION','KONTRAK','TETAP','MAGANG'].map((s,i)=><option key={s} value={s}>{['Probation','Kontrak','Tetap','Magang'][i]}</option>)}</NativeSelect></label>
    <label className="grid gap-1 text-sm">Mulai kerja<Input type="date" value={mulai} onChange={e => setMulai(e.target.value)} /></label>
    <label className="grid gap-1 text-sm">Gaji pokok<input inputMode="numeric" value={angka(Number(gaji.replace(/\D/g,'')) || 0)} onChange={e => setGaji(e.target.value.replace(/\D/g,''))} className="min-h-11 rounded-xl border bg-canvas px-3" /></label>
    <label className="grid gap-1 text-sm">PIN awal<input value={pin} onChange={e => setPin(e.target.value)} placeholder="Kosong = 1111" className="min-h-11 rounded-xl border bg-canvas px-3" /></label>
    <p className="rounded-xl bg-sky-light p-3 text-sm">Onboarding dimulai otomatis setelah karyawan dibuat.</p>
    {data.akun_mirip.length > 0 && <fieldset className="rounded-xl bg-surface-yellow p-3"><legend className="px-1 text-sm font-medium">Ada akun bernama {data.nama}</legend>{data.akun_mirip.map(a=><label key={a.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="akun" disabled={a.sudah_karyawan} checked={akun===a.id} onChange={()=>setAkun(a.id)} />Pakai akun ini · {a.name}{a.sudah_karyawan && ' (sudah karyawan)'}</label>)}<label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="akun" checked={!akun} onChange={()=>setAkun('')} />Buat akun baru</label></fieldset>}
    {salah && <p role="alert" className="text-sm text-coral-dark">{salah}</p>}
    {hasil && hasil.konversi === 'PERLU_DILANJUTKAN' && <div className="rounded-xl border p-3"><h4 className="font-medium">Konversi perlu dilanjutkan</h4>{Object.entries(hasil.langkah).map(([k,v])=><p key={k} className="text-sm">{v.status==='ok'?'✓':'×'} {v.pesan}</p>)}<Button className="mt-3 w-full" disabled={sibuk} onClick={()=>void kirim()}>Lanjutkan</Button></div>}
    <Button className="w-full" disabled={sibuk || !jabatan} onClick={()=>void kirim()}>{hasil ? 'Lanjutkan' : 'Buat karyawan & mulai onboarding'}</Button>
  </section>;
}
