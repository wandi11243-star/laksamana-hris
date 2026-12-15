import { useEffect, useState } from 'react';
import { pesanError, type DwBentrok, type DwOverview } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import { bentrokDari, catatanWajibDw, daftarCsv, divisiKuasaDw, hrdDw, labelDivisiDw, pilihanPosisiDw } from '../../../lib/dw';
import { hariIniWib, labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { KolomWaktu } from './KolomWaktu';

// Put one named worker on a shift ("saya sudah tahu orangnya"). The server
// always stores the row MENUNGGU; HRD, who is the only one to reach this sheet,
// approves it right after, so the shift counts at once. HRD may pick any date,
// past ones included, to record a shift that already happened. Anyone else is
// held to today onward, because a past row left MENUNGGU is expired by the
// server. An overlap comes back as 409 with the clashing shift: it is shown
// first, and only a second, explicit press sends `timpa` to replace it.

const KOSONG = { dwId: '', divisi: '', posisi: '', tgl: '', m: '', s: '', catatan: '' };

export function FormAjukan({
  terbuka, awal, tutup, data, selesai,
}: {
  terbuka: boolean;
  /** Worker and date to start from (the "+" in the week sheet). */
  awal?: { dwId?: string; tgl?: string } | null;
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
  const paling = hrdDw(peran) ? undefined : hariIniWib();

  useEffect(() => {
    if (!terbuka) return;
    const jam = setting?.jam?.[0];
    const p = awal?.dwId ? pekerja.find((x) => x.id === awal.dwId) : undefined;
    const divisi = p ? (daftarCsv(p.divisi).find((d) => kuasa.includes(d)) ?? '') : '';
    const sah = pilihanPosisiDw(setting, [divisi]);
    const posisiAwal = p ? (daftarCsv(p.posisi).find((x) => sah.includes(x)) ?? sah[0] ?? '') : '';
    setF({
      ...KOSONG, tgl: awal?.tgl && (hrdDw(peran) || awal.tgl >= hariIniWib()) ? awal.tgl : hariIniWib(), m: jam?.m ?? '16:00', s: jam?.s ?? '23:00',
      ...(p ? { dwId: p.id, divisi, posisi: posisiAwal } : {}),
    });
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
    if (paling && f.tgl < paling) return setSalah('Tanggal ini sudah lewat. Shift hanya bisa ditambah untuk hari ini atau sesudahnya.');
    if (catatanWajibDw(peran) && f.catatan.trim() === '') return setSalah('Isi dulu keterangannya.');
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await klien.post<{ saved?: boolean; row?: { id?: string } | null }>('/dw/assignments', { dwId: f.dwId, tgl: f.tgl, m: f.m, s: f.s, divisi: f.divisi, posisi: f.posisi, catatan: f.catatan.trim(), ...(timpa ? { timpa: true } : {}) });
      const id = hasil?.row?.id;
      if (hrdDw(peran) && id) {
        try {
          await klien.post(`/dw/assignments/${encodeURIComponent(id)}/decision`, { status: 'DISETUJUI', nota: '' });
        } catch (e) {
          return selesai(`Shift ${dipilih?.nama ?? 'DW'} tersimpan untuk ${labelTanggalPanjang(f.tgl)}, tapi belum disetujui: ${e instanceof ApiError ? pesanError(e.code, e.message) : 'coba setujui dari tab Penugasan.'}`);
        }
        return selesai(`${dipilih?.nama ?? 'DW'} dijadwalkan ${labelTanggalPanjang(f.tgl)}, ${f.m}–${f.s}.`);
      }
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
      judul="Tambah shift"
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          {bentrok ? (
            <Button variant="bahaya" onClick={() => void kirim(true)} disabled={sibuk}>Ganti shift lama</Button>
          ) : (
            <Button onClick={() => void kirim(false)} disabled={sibuk || kuasa.length === 0}>{sibuk ? 'Menyimpan…' : 'Tambah shift'}</Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {kuasa.length === 0 && <p role="status" className="text-sm text-steel">Akun ini bukan kepala divisi, jadi belum bisa menambah shift.</p>}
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
        <KolomWaktu tgl={f.tgl} m={f.m} s={f.s} setting={setting} ubah={ubah} {...(paling ? { min: paling } : {})} />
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
