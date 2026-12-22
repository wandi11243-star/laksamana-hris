import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { pesanError, type DwOverview, type DwAjuan } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError } from '../../../lib/api';
import { catatKehadiranManual, fotoKeBase64, kunciRiwayatManual } from '../../../lib/absen-manual';
import { daftarCsv, labelDivisiDw, pilihanPosisiDw } from '../../../lib/dw';
import { hariIniWib, labelTanggalPanjang } from '../../../lib/tanggal-wib';

// HRD-only: enter the attendance of a Pekerja Harian who worked but never
// punched. Every punch needs a photo, and the reason is mandatory; the entry
// shows up in that person's manual-entry history.

const KOSONG = { dwId: '', tgl: '', divisi: '', posisi: '', mulai: '', selesai: '', masuk: '', pulang: '', alasan: '' };

function IsianFoto({ label, file, ubah }: { label: string; file: File | null; ubah: (f: File | null) => void }) {
  return (
    <Label>
      {label}
      <Input type="file" accept="image/*" onChange={(e) => ubah(e.target.files?.[0] ?? null)} />
      {file && <span className="text-xs text-slate">{file.name}</span>}
    </Label>
  );
}

export function FormAbsenManual({
  terbuka, tutup, data, selesai, awalDwId, awalTgl, shift,
}: {
  terbuka: boolean;
  tutup: () => void;
  data: DwOverview;
  selesai: (pesan: string) => void;
  awalDwId?: string;
  /** Date picked in the calendar; a future one falls back to today. */
  awalTgl?: string;
  /** An existing shift whose punches are missing: person, date and hours come from it. */
  shift?: DwAjuan | null;
}) {
  const qc = useQueryClient();
  const { setting, pekerja } = data;
  const [f, setF] = useState(KOSONG);
  const [fotoMasuk, setFotoMasuk] = useState<File | null>(null);
  const [fotoPulang, setFotoPulang] = useState<File | null>(null);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const orang = pekerja.filter((p) => p.status === 'AKTIF');
  const dipilih = pekerja.find((p) => p.id === f.dwId);

  useEffect(() => {
    if (!terbuka) return;
    const jam = setting?.jam?.[0];
    setF({ ...KOSONG, tgl: awalTgl && awalTgl < hariIniWib() ? awalTgl : hariIniWib(), mulai: jam?.m ?? '16:00', selesai: jam?.s ?? '23:00' });
    setFotoMasuk(null);
    setFotoPulang(null);
    setSalah('');
    if (awalDwId) pilihOrang(awalDwId);
    if (shift) setF({ ...KOSONG, dwId: shift.dwId, tgl: shift.tgl, divisi: shift.divisi, posisi: shift.posisi, mulai: shift.m, selesai: shift.s, masuk: '', pulang: '' });
    // Resets only when the sheet opens.
  }, [terbuka]);

  const ubah = (k: keyof typeof KOSONG, v: string) => setF((s) => ({ ...s, [k]: v }));
  const pilihOrang = (id: string) => {
    const p = pekerja.find((x) => x.id === id);
    const divisi = p ? (daftarCsv(p.divisi)[0] ?? '') : '';
    const sah = pilihanPosisiDw(setting, [divisi]);
    const posisi = p ? (daftarCsv(p.posisi).find((x) => sah.includes(x)) ?? sah[0] ?? '') : '';
    setF((s) => ({ ...s, dwId: id, divisi, posisi }));
  };
  const divisiOpsi = dipilih ? daftarCsv(dipilih.divisi) : [];
  const posisiOpsi = [...new Set([...pilihanPosisiDw(setting, [f.divisi]), ...(f.posisi ? [f.posisi] : [])])];

  const kirim = async () => {
    if (f.dwId === '') return setSalah('Pilih daily worker dulu.');
    if (f.tgl === '' || f.tgl > hariIniWib()) return setSalah('Tanggal kerja wajib diisi dan tidak boleh di masa depan.');
    if (!shift && (f.divisi === '' || f.posisi === '')) return setSalah('Divisi dan posisi wajib diisi.');
    if (f.mulai === '' || f.selesai === '') return setSalah('Jam shift wajib diisi.');
    if (f.masuk === '') return setSalah('Jam masuk wajib diisi.');
    if (!fotoMasuk) return setSalah('Foto absen masuk wajib diunggah.');
    if (f.pulang !== '' && !fotoPulang) return setSalah('Foto absen pulang wajib diunggah.');
    if (f.alasan.trim() === '') return setSalah('Alasan wajib diisi.');
    setSibuk(true);
    setSalah('');
    try {
      const hasil = await catatKehadiranManual({
        dw_id: f.dwId, tgl: f.tgl, divisi: f.divisi, posisi: f.posisi, mulai: f.mulai, selesai: f.selesai,
        jam_masuk: f.masuk, foto_masuk: await fotoKeBase64(fotoMasuk),
        ...(f.pulang !== '' && fotoPulang ? { jam_pulang: f.pulang, foto_pulang: await fotoKeBase64(fotoPulang) } : {}),
        alasan: f.alasan.trim(),
        ...(shift ? { ajuan_id: shift.id } : {}),
      });
      await qc.invalidateQueries({ queryKey: kunciRiwayatManual(f.dwId) });
      selesai(`Absen ${dipilih?.nama ?? 'DW'} ${labelTanggalPanjang(f.tgl)} dicatat${hasil.telat_menit > 0 ? `, telat ${hasil.telat_menit} menit` : ''}.`);
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : e instanceof Error ? e.message : 'Gagal mencatat absen.');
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
      judul={shift ? 'Isi absen' : 'Tambah absen manual'}
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void kirim()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Simpan absen'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-slate">Untuk daily worker yang bekerja tetapi tidak sempat absen. Foto dan alasan wajib, dan tercatat di riwayat orang ini.</p>
        {shift ? (
          <p className="rounded-xl bg-surface p-3 text-sm font-semibold text-ink">
            {dipilih?.nama ?? 'DW'} · {labelTanggalPanjang(shift.tgl)} · shift {shift.m}–{shift.s} {labelDivisiDw(shift.divisi)}
          </p>
        ) : (<>
        <Label>
          Daily worker
          <NativeSelect value={f.dwId} onChange={(e) => pilihOrang(e.target.value)}>
            <option value="">Pilih daily worker</option>
            {orang.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
          </NativeSelect>
        </Label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Label>
            Tanggal kerja
            <Input type="date" max={hariIniWib()} value={f.tgl} onChange={(e) => ubah('tgl', e.target.value)} />
          </Label>
          <Label>
            Divisi
            <NativeSelect value={f.divisi} onChange={(e) => ubah('divisi', e.target.value)}>
              {divisiOpsi.map((d) => <option key={d} value={d}>{labelDivisiDw(d)}</option>)}
            </NativeSelect>
          </Label>
          <Label>
            Posisi
            <NativeSelect value={f.posisi} onChange={(e) => ubah('posisi', e.target.value)}>
              {posisiOpsi.map((p) => <option key={p} value={p}>{p}</option>)}
            </NativeSelect>
          </Label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Label>
            Shift mulai
            <Input type="time" value={f.mulai} onChange={(e) => ubah('mulai', e.target.value)} />
          </Label>
          <Label>
            Shift selesai
            <Input type="time" value={f.selesai} onChange={(e) => ubah('selesai', e.target.value)} />
          </Label>
        </div>
        </>)}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-xl bg-surface p-3">
            <Label>
              Jam masuk
              <Input type="time" value={f.masuk} onChange={(e) => ubah('masuk', e.target.value)} />
            </Label>
            <IsianFoto label="Foto absen masuk" file={fotoMasuk} ubah={setFotoMasuk} />
          </div>
          <div className="flex flex-col gap-3 rounded-xl bg-surface p-3">
            <Label>
              Jam pulang (opsional)
              <Input type="time" value={f.pulang} onChange={(e) => ubah('pulang', e.target.value)} />
            </Label>
            <IsianFoto label="Foto absen pulang" file={fotoPulang} ubah={setFotoPulang} />
          </div>
        </div>
        <Label>
          Alasan
          <Textarea value={f.alasan} maxLength={255} rows={2} onChange={(e) => ubah('alasan', e.target.value)} placeholder="Contoh: lupa absen, ponsel mati" />
        </Label>
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
