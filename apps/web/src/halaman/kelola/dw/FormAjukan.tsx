import { useEffect, useState } from 'react';
import { pesanError, type DwBentrok, type DwOverview } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import { bentrokDari, catatanWajibDw, daftarCsv, divisiKuasaDw, labelDivisiDw, pilihanPosisiDw } from '../../../lib/dw';
import { hariIniWib, labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { KolomWaktu } from './KolomWaktu';

// Ask for one named worker ("saya sudah tahu orangnya"). The row always
// lands MENUNGGU; only HRD makes it DISETUJUI. An overlap comes back as 409
// with the clashing shift: it is shown first, and only a second, explicit
// press sends `timpa` to replace it.

const KOSONG = { dwId: '', divisi: '', posisi: '', tgl: '', m: '', s: '', catatan: '' };

export function FormAjukan({
  terbuka, tutup, data, selesai,
}: {
  terbuka: boolean;
  tutup: () => void;
  data: DwOverview;
  selesai: (pesan: string) => void;
}) {
  const [f, setF] = useState(KOSONG);
  const [bentrok, setBentrok] = useState<DwBentrok | null>(null);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const { peran, setting, pekerja } = data;
  const kuasa = divisiKuasaDw(peran, setting);
  const orang = pekerja.filter((p) => p.status === 'AKTIF' && daftarCsv(p.divisi).some((d) => kuasa.includes(d)));
  const dipilih = pekerja.find((p) => p.id === f.dwId);

  useEffect(() => {
    if (!terbuka) return;
    const jam = setting?.jam?.[0];
    setF({ ...KOSONG, tgl: hariIniWib(), m: jam?.m ?? '16:00', s: jam?.s ?? '23:00' });
    setBentrok(null);
    setSalah('');
    // Resets only when the sheet opens.
  }, [terbuka]);

  const ubah = (k: keyof typeof KOSONG, v: string) => {
    setBentrok(null);
    setF((s) => ({ ...s, [k]: v }));
  };
  // Choosing a name also chooses their division and position.
  const pilihOrang = (id: string) => {
    const p = pekerja.find((x) => x.id === id);
    const divisi = p ? (daftarCsv(p.divisi).find((d) => kuasa.includes(d)) ?? '') : '';
    const sah = pilihanPosisiDw(setting, [divisi]);
    const posisi = p ? (daftarCsv(p.posisi).find((x) => sah.includes(x)) ?? sah[0] ?? '') : '';
    setBentrok(null);
    setF((s) => ({ ...s, dwId: id, divisi, posisi }));
  };
  const divisiOrang = dipilih ? daftarCsv(dipilih.divisi).filter((d) => kuasa.includes(d)) : [];
  const posisi = [...new Set([...pilihanPosisiDw(setting, [f.divisi]), ...(f.posisi ? [f.posisi] : [])])];

  const kirim = async (timpa: boolean) => {
    if (f.dwId === '') return setSalah('Pilih daily worker dulu.');
    if (f.tgl === '') return setSalah('Tanggal kerja wajib diisi.');
    if (f.m === '' || f.s === '') return setSalah('Jam mulai dan jam selesai wajib diisi');
    if (f.tgl < hariIniWib()) return setSalah('Tanggal ini sudah lewat dan tidak bisa diajukan lagi.');
    if (catatanWajibDw(peran) && f.catatan.trim() === '') return setSalah('Isi dulu keterangannya.');
    setSibuk(true);
    setSalah('');
    try {
      await klien.post('/dw/assignments', { dwId: f.dwId, tgl: f.tgl, m: f.m, s: f.s, divisi: f.divisi, posisi: f.posisi, catatan: f.catatan.trim(), ...(timpa ? { timpa: true } : {}) });
      selesai(`${dipilih?.nama ?? 'DW'} diajukan untuk ${labelTanggalPanjang(f.tgl)} dan menunggu HRD.`);
    } catch (e) {
      const b = bentrokDari(e);
      if (b) setBentrok(b);
      else setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim ajuan.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      pusat
      ukuran="lebar"
      terbuka={terbuka}
      tutup={tutup}
      sibuk={sibuk}
      judul="Ajukan DW"
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          {bentrok ? (
            <Button variant="bahaya" onClick={() => void kirim(true)} disabled={sibuk}>Ganti shift lama</Button>
          ) : (
            <Button onClick={() => void kirim(false)} disabled={sibuk || kuasa.length === 0}>{sibuk ? 'Mengirim…' : 'Ajukan'}</Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {kuasa.length === 0 && <p role="status" className="text-sm text-steel">Akun ini bukan kepala divisi, jadi belum bisa mengajukan DW.</p>}
        <Label>
          Daily worker
          <NativeSelect value={f.dwId} onChange={(e) => pilihOrang(e.target.value)}>
            <option value="">Pilih daily worker</option>
            {orang.map((p) => <option key={p.id} value={p.id}>{p.nama} · {daftarCsv(p.divisi).map(labelDivisiDw).join('/')}</option>)}
          </NativeSelect>
        </Label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Label>
            Divisi
            <NativeSelect value={f.divisi} onChange={(e) => ubah('divisi', e.target.value)}>
              {(divisiOrang.length > 0 ? divisiOrang : kuasa).map((d) => <option key={d} value={d}>{labelDivisiDw(d)}</option>)}
            </NativeSelect>
          </Label>
          <Label>
            Posisi
            <NativeSelect value={f.posisi} onChange={(e) => ubah('posisi', e.target.value)}>
              {posisi.map((p) => <option key={p} value={p}>{p}</option>)}
            </NativeSelect>
          </Label>
        </div>
        <KolomWaktu tgl={f.tgl} m={f.m} s={f.s} setting={setting} ubah={ubah} />
        <Label>
          Keterangan{catatanWajibDw(peran) ? '' : ' (opsional)'}
          <Textarea value={f.catatan} maxLength={255} rows={2} onChange={(e) => ubah('catatan', e.target.value)} />
        </Label>
        {bentrok && (
          <div role="alert" className="rounded-xl bg-yellow-light p-3 text-sm text-ink">
            <p className="font-semibold">Jam bertabrakan dengan shift lain</p>
            <p>
              {bentrok.nama ?? dipilih?.nama} sudah punya shift {bentrok.tgl ? labelTanggalPanjang(bentrok.tgl) : ''} {bentrok.m}–{bentrok.s}
              {bentrok.divisi ? ` di ${labelDivisiDw(bentrok.divisi)}` : ''}{bentrok.status ? ` (${bentrok.status.toLowerCase()})` : ''}.
              Tombol di bawah mengganti shift itu dengan yang baru.
            </p>
          </div>
        )}
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
