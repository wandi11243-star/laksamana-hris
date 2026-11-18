import { useEffect, useState } from 'react';
import type { KonversiHasil, KonversiPratinjau } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { ApiError, klien, pesanError } from '../../lib/api';
import { PinDwSekali } from '../../komponen/PinDwSekali';
import { formatHpIndonesia } from './format-hp';

export function MasukkanPool({ id, selesai }: { id: string; selesai: () => void }) {
  const [data,setData]=useState<KonversiPratinjau>(); const [salah,setSalah]=useState(''); const [hasil,setHasil]=useState<KonversiHasil>(); const [sibuk,setSibuk]=useState(false); const [pakai,setPakai]=useState(false);
  const muat=()=>klien.get<KonversiPratinjau>(`/hris/lamaran/${id}/konversi`).then(setData);
  useEffect(()=>{void muat().catch(()=>setSalah('Data konversi belum bisa dimuat.'));},[id]);
  const kirim=async(pakaiId?:string)=>{setSibuk(true);setSalah('');try{const h=await klien.post<KonversiHasil>(`/hris/lamaran/${id}/konversi`,{...(pakaiId?{pakai_dw_id:pakaiId}:{}),berubah:data?.berubah});setHasil(h);if(!h.akun)selesai();}catch(e){if(e instanceof ApiError&&e.code==='hp_dw_dipakai'){const d=e.details as {dw_mirip?:KonversiPratinjau['dw_mirip']};setData(x=>x?{...x,dw_mirip:d.dw_mirip??x.dw_mirip}:x);setSalah(e.message);}else setSalah(e instanceof ApiError?pesanError(e.code,e.message):'Belum bisa dimasukkan ke pool.');}finally{setSibuk(false);}};
  if(!data)return <p role="status">Memuat data konversi…</p>;
  if(hasil?.konversi==='SELESAI')return <div className="flex flex-col gap-3"><p role="status">{data.nama} masuk pool Pekerja Harian. Ia bisa dipilih di permintaan shift DW.</p>{hasil.akun?<><PinDwSekali nama={data.nama} hp={data.hp??undefined} login={hasil.akun.login} pin={hasil.akun.pin} /><Button className="w-full" onClick={selesai}>Selesai</Button></>:hasil.akun_galat?<p role="alert" className="text-sm text-coral-dark">Akun belum bisa dibuat: {hasil.akun_galat}. Buat dari profil DW.</p>:null}</div>;
  return <section className="flex flex-col gap-4" aria-label="Masukkan ke pool Pekerja Harian"><h3 className="text-xl font-semibold">Masukkan ke pool Pekerja Harian · {data.nama}</h3><dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 rounded-xl bg-surface p-4 text-sm"><dt>Nama</dt><dd>{data.nama}</dd><dt>HP</dt><dd>{formatHpIndonesia(data.hp)}</dd><dt>Divisi</dt><dd>{data.divisi_nama??data.divisi}</dd><dt>Domisili</dt><dd>{data.domisili??'—'}</dd><dt>Upah</dt><dd>Rp {new Intl.NumberFormat('id-ID').format(data.nominal??0)} {data.satuan==='HARI'?'per hari':data.satuan==='SHIFT'?'per shift':'per bulan'}</dd></dl>{data.dw_mirip&&<div className="rounded-xl bg-surface-yellow p-3 text-sm"><p>Nomor ini sudah terdaftar di DW atas nama {data.dw_mirip.nama}</p><p className="mt-1 text-steel">Kalau bukan orang yang sama, minta nomor lain dan ubah di data kandidat.</p><Button variant="outline" className="mt-3 w-full" disabled={sibuk} onClick={()=>{setPakai(true);void kirim(data.dw_mirip!.id);}}>Pakai data DW ini</Button></div>}{salah&&<p role="alert" className="text-sm text-coral-dark">{salah}</p>}{!pakai&&<Button className="w-full" disabled={sibuk} onClick={()=>void kirim()}>Masukkan ke pool</Button>}</section>;
}
