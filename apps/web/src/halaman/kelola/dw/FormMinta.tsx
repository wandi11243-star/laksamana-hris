import { useEffect, useState } from 'react';
import { pesanError, type DwOverview, type DwPermintaan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import {
  bentrokOrangJam, biayaSatuOrangDw, catatanWajibDw, divisiKuasaDw, kandidatDw, labelDivisiDw,
  pilihanPosisiDw, rupiahDw,
} from '../../../lib/dw';
import { hariIniWib } from '../../../lib/tanggal-wib';
import { KolomWaktu } from './KolomWaktu';

// Ask for DW by count ("butuh berapa orang"). A head asks for their own
// divisions, HRD for any. Keterangan is mandatory for everyone but HRD.
// Names ticked here are only suggestions: HRD still decides who comes.

const KOSONG = { divisi: '', tgl: '', m: '', s: '', posisi: '', jumlah: '1', catatan: '' };

export function FormMinta({
  terbuka, tutup, data, awal, tglAwal, selesai,
}: {
  terbuka: boolean;
  tutup: () => void;
  data: DwOverview;
  /** The request being edited; absent when adding. */
  awal?: DwPermintaan;
  /** Date picked in the calendar; a past one falls back to today. */
  tglAwal?: string;
  selesai: (pesan: string) => void;
}) {
  const [f, setF] = useState(KOSONG);
  const [usulan, setUsulan] = useState<string[]>([]);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const { peran, setting, pekerja, ajuan } = data;
  const kuasa = divisiKuasaDw(peran, setting);
  const hrd = peran.hrd === 1;

  useEffect(() => {
    if (!terbuka) return;
    setSalah('');
    if (awal) {
      setF({ divisi: awal.divisi, tgl: awal.tgl, m: awal.m, s: awal.s, posisi: awal.posisi, jumlah: String(awal.jumlah), catatan: awal.catatan });
      setUsulan(awal.usulan);
      return;
    }
    const jam = setting?.jam?.[0];
    const divisi = kuasa[0] ?? '';
    setF({
      divisi, tgl: tglAwal && tglAwal > hariIniWib() ? tglAwal : hariIniWib(), m: jam?.m ?? '16:00', s: jam?.s ?? '23:00',
      posisi: pilihanPosisiDw(setting, [divisi])[0] ?? '', jumlah: '1', catatan: '',
    });
    setUsulan([]);
    // The division list only changes with the role, so the open event is the trigger.
  }, [terbuka, awal]);

  const ubah = (k: keyof typeof KOSONG, v: string) => setF((s) => ({ ...s, [k]: v }));
  const gantiDivisi = (d: string) => {
    setF((s) => ({ ...s, divisi: d, posisi: pilihanPosisiDw(setting, [d])[0] ?? '' }));
    setUsulan([]);
  };
  const jumlah = Number(f.jumlah);
  const posisi = [...new Set([...pilihanPosisiDw(setting, [f.divisi]), ...(f.posisi ? [f.posisi] : [])])];
  const calon = kandidatDw(pekerja, f.divisi, f.posisi);

  const kirim = async () => {
    if (f.divisi === '') return setSalah('Divisi wajib diisi');
    if (f.tgl === '') return setSalah('Tanggal permintaan wajib diisi');
    if (f.m === '' || f.s === '') return setSalah('Jam mulai dan jam selesai wajib diisi');
    if (!awal && f.tgl < hariIniWib()) return setSalah('Tanggal ini sudah lewat dan tidak bisa diajukan lagi.');
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 30) return setSalah('Jumlah orang harus antara 1 dan 30');
    if (catatanWajibDw(peran) && f.catatan.trim() === '') return setSalah('Isi dulu keterangannya.');
    setSibuk(true);
    setSalah('');
    try {
      const badan = { divisi: f.divisi, tgl: f.tgl, m: f.m, s: f.s, posisi: f.posisi, jumlah, catatan: f.catatan.trim(), usulan: usulan.slice(0, jumlah) };
      const r = awal
        ? await klien.put<{ bentrok?: { nama?: string }[] }>(`/dw/requests/${encodeURIComponent(awal.id)}`, badan)
        : await klien.post<{ bentrok?: { nama?: string }[] }>('/dw/requests', badan);
      const lewat = r.bentrok ?? [];
      selesai(
        `${awal ? 'Permintaan diubah' : 'Permintaan terkirim'} dan menunggu HRD.${lewat.length > 0 ? ` Usulan dilewati karena bentrok: ${lewat.map((b) => b.nama ?? '?').join(', ')}.` : ''}`,
      );
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal mengirim permintaan.');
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
      judul={awal ? 'Ubah permintaan DW' : 'Minta DW'}
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void kirim()} disabled={sibuk || kuasa.length === 0}>{sibuk ? 'Menyimpan…' : awal ? 'Simpan' : 'Kirim permintaan'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {kuasa.length === 0 && <p role="status" className="text-sm text-steel">Akun ini bukan kepala divisi, jadi belum bisa meminta DW.</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Label>
            Divisi
            <NativeSelect value={f.divisi} onChange={(e) => gantiDivisi(e.target.value)}>
              {[...new Set([...kuasa, ...(f.divisi ? [f.divisi] : [])])].map((d) => <option key={d} value={d}>{labelDivisiDw(d)}</option>)}
            </NativeSelect>
          </Label>
          <Label>
            Posisi
            <NativeSelect value={f.posisi} onChange={(e) => ubah('posisi', e.target.value)}>
              {posisi.map((p) => <option key={p} value={p}>{p}</option>)}
            </NativeSelect>
          </Label>
          <Label>
            Butuh berapa orang
            <Input type="number" min={1} max={30} value={f.jumlah} onChange={(e) => ubah('jumlah', e.target.value)} />
          </Label>
        </div>
        <KolomWaktu tgl={f.tgl} m={f.m} s={f.s} setting={setting} ubah={ubah} />
        <Label>
          Keterangan{catatanWajibDw(peran) ? '' : ' (opsional)'}
          <Textarea value={f.catatan} maxLength={255} rows={2} onChange={(e) => ubah('catatan', e.target.value)} placeholder="Mis. ada event reservasi 80 orang" />
        </Label>
        {hrd && f.posisi !== '' && Number(setting?.tarif?.[f.posisi]) > 0 && (
          <p className="text-sm text-slate">
            Perkiraan biaya {rupiahDw(biayaSatuOrangDw(setting, f.posisi, f.m, f.s) * Math.max(1, jumlah || 1))}.
          </p>
        )}
        {calon.length > 0 && (
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-medium text-ink">Sudah tahu orangnya? (usulan)</legend>
            <p className="text-xs text-steel">HRD tetap yang menentukan. Maksimal sebanyak jumlah yang dibutuhkan.</p>
            <ul className="grid grid-cols-1 gap-x-3 sm:grid-cols-2">
              {calon.map((p) => {
                const b = f.tgl && f.m && f.s ? bentrokOrangJam(ajuan, p.id, f.tgl, f.m, f.s) : null;
                const penuh = !usulan.includes(p.id) && usulan.length >= Math.max(1, jumlah || 1);
                return (
                  <li key={p.id}>
                    <Checkbox
                      isDisabled={b !== null || penuh}
                      isSelected={usulan.includes(p.id)}
                      onChange={(on) => setUsulan((s) => (on ? [...s, p.id] : s.filter((x) => x !== p.id)))}
                    >
                      {p.nama}{b ? ` · bentrok ${b.m}–${b.s}` : ''}
                    </Checkbox>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}

