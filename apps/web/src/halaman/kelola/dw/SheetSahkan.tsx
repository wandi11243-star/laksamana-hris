import { useEffect, useState } from 'react';
import { pesanError, type DwDadakanBaris, type DwDadakanSahkanBody, type DwOverview } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError } from '../../../lib/api';
import { biayaSatuOrangDw, daftarCsv, labelDivisiDw, pilihanDivisiDw, pilihanPosisiDw, rupiahDw } from '../../../lib/dw';
import { jamDadakan, sahkanDadakan } from '../../../lib/dw-dadakan';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { StatusDw } from './lencana';

// HRD validates a dadakan day: link it to an assignment the DW already holds
// that day, or create a new approved one. The server judges clashes and
// positions; its message is shown as it comes.

type Mode = 'pakai' | 'baru';

export function SheetSahkan({
  baris, data, tutup, selesai,
}: {
  baris: DwDadakanBaris | null;
  data: DwOverview;
  tutup: () => void;
  selesai: (pesan: string) => void;
}) {
  const [mode, setMode] = useState<Mode>('baru');
  const [ajuanId, setAjuanId] = useState('');
  const [divisi, setDivisi] = useState('');
  const [posisi, setPosisi] = useState('');
  const [mulai, setMulai] = useState('');
  const [sampai, setSampai] = useState('');
  const [catatan, setCatatan] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const { setting, pekerja } = data;

  const orang = baris ? pekerja.find((p) => p.id === baris.dw_id) : undefined;
  const divisiOrang = orang ? daftarCsv(orang.divisi) : [];
  const opsiDivisi = divisiOrang.length > 0 ? divisiOrang : pilihanDivisiDw(setting);
  const opsiPosisi = [...new Set([...pilihanPosisiDw(setting, [divisi]), ...(posisi ? [posisi] : [])])];

  useEffect(() => {
    if (!baris) return;
    const ada = baris.ajuan_hari_itu;
    const p = pekerja.find((x) => x.id === baris.dw_id);
    const d = (p ? daftarCsv(p.divisi)[0] : undefined) ?? pilihanDivisiDw(setting)[0] ?? '';
    const sah = pilihanPosisiDw(setting, [d]);
    setMode(ada.length > 0 ? 'pakai' : 'baru');
    setAjuanId(ada.length === 1 ? ada[0]!.id : '');
    setDivisi(d);
    setPosisi((p ? daftarCsv(p.posisi).find((x) => sah.includes(x)) : undefined) ?? sah[0] ?? '');
    setMulai(baris.usulan.mulai);
    setSampai(baris.usulan.selesai);
    setCatatan('');
    setSalah('');
    // Resets only when another row opens.
  }, [baris?.key]);

  const gantiDivisi = (d: string) => {
    setDivisi(d);
    setPosisi(pilihanPosisiDw(setting, [d])[0] ?? '');
  };

  if (!baris) return <LembarBawah pusat terbuka={false} tutup={tutup} judul="Sahkan DW dadakan">{null}</LembarBawah>;
  const ada = baris.ajuan_hari_itu;
  const tarifAda = posisi !== '' && setting?.tarif?.[posisi] !== undefined && mulai !== '' && sampai !== '';

  const kirim = async () => {
    let body: DwDadakanSahkanBody;
    if (mode === 'pakai') {
      if (ajuanId === '') return setSalah('Pilih penugasannya dulu.');
      body = { dw_id: baris.dw_id, tgl: baris.tgl, ajuan_id: ajuanId };
    } else {
      if (divisi === '') return setSalah('Pilih divisinya dulu.');
      if (posisi === '') return setSalah('Pilih posisinya dulu.');
      if (mulai === '' || sampai === '') return setSalah('Jam mulai dan jam selesai wajib diisi.');
      body = {
        dw_id: baris.dw_id, tgl: baris.tgl, divisi, posisi, mulai, selesai: sampai,
        ...(catatan.trim() !== '' ? { catatan: catatan.trim() } : {}),
      };
    }
    setSibuk(true);
    setSalah('');
    try {
      await sahkanDadakan(body);
      selesai(`${baris.nama} disahkan untuk ${labelTanggalPanjang(baris.tgl)}.`);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengesahkan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      pusat
      terbuka
      tutup={tutup}
      sibuk={sibuk}
      judul="Sahkan DW dadakan"
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void kirim()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Sahkan'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink">
          <span className="font-semibold">{baris.nama}</span> · {labelTanggalPanjang(baris.tgl)} · {jamDadakan(baris.masuk?.jam, baris.pulang?.jam)}
        </p>
        {baris.alasan !== '' && <p className="text-sm text-slate">Alasan DW: {baris.alasan}</p>}

        {ada.length > 0 && (
          <div role="radiogroup" aria-label="Cara mengesahkan" className="flex flex-col gap-2">
            {([['pakai', 'Pakai penugasan yang ada'], ['baru', 'Buat penugasan baru']] as [Mode, string][]).map(([k, label]) => (
              <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
                <input type="radio" name="cara-sahkan" checked={mode === k} onChange={() => { setMode(k); setSalah(''); }} className="size-4 accent-current" />
                {label}
              </label>
            ))}
          </div>
        )}

        {mode === 'pakai' ? (
          <ul aria-label="Penugasan hari itu" className="flex flex-col gap-2">
            {ada.map((a) => (
              <li key={a.id}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-hairline p-3 text-sm">
                  <input type="radio" name="ajuan-sahkan" checked={ajuanId === a.id} onChange={() => setAjuanId(a.id)} className="mt-0.5 size-4 accent-current" />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold tabular-nums text-ink">{a.mulai}–{a.selesai} · {labelDivisiDw(a.divisi)}{a.posisi ? ` · ${a.posisi}` : ''}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusDw status={a.status} />
                      {a.hadir !== '' && <Badge variant="netral">{a.hadir}</Badge>}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Label>
                Divisi
                <NativeSelect value={divisi} onChange={(e) => gantiDivisi(e.target.value)}>
                  {opsiDivisi.map((d) => <option key={d} value={d}>{labelDivisiDw(d)}</option>)}
                </NativeSelect>
              </Label>
              <Label>
                Posisi
                <NativeSelect value={posisi} onChange={(e) => setPosisi(e.target.value)}>
                  {opsiPosisi.map((p) => <option key={p} value={p}>{p}</option>)}
                </NativeSelect>
              </Label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Label>
                Jam mulai
                <Input type="time" value={mulai} onChange={(e) => setMulai(e.target.value)} />
              </Label>
              <Label>
                Jam selesai
                <Input type="time" value={sampai} onChange={(e) => setSampai(e.target.value)} />
              </Label>
            </div>
            {tarifAda && (
              <p role="status" className="rounded-xl bg-surface p-3 text-sm text-ink">
                Perkiraan upah <span className="font-semibold">{rupiahDw(biayaSatuOrangDw(setting, posisi, mulai, sampai))}</span>
              </p>
            )}
            <Label>
              Catatan (opsional)
              <Textarea value={catatan} maxLength={255} rows={2} onChange={(e) => setCatatan(e.target.value)} />
            </Label>
          </div>
        )}
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
