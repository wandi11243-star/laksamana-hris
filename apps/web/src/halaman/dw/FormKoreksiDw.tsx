import { useEffect, useState } from 'react';
import type { DwRiwayatBaris } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { PilihFotoKoreksi } from '../../komponen/FotoKoreksi';
import { LembarBawah } from '../../komponen/LembarBawah';
import { labelDivisiDw } from '../../lib/dw';
import { JUDUL_JENIS, jamPendek, jenisKoreksiBaris, kirimKoreksi, pesanKoreksi } from '../../lib/dw-riwayat';
import { labelTanggalPanjang } from '../../lib/tanggal-wib';

// The DW asks HRD to fix one shift. Which question it asks depends on the
// row: no punch-in on record -> when did you come in; punch-in without a
// clock-out -> when did you leave. HRD decides; the server's own refusals
// (locked week, request already open) show inline as they come.
export function FormKoreksiDw({
  baris, tutup, selesai,
}: {
  baris: DwRiwayatBaris | null;
  tutup: () => void;
  selesai: () => void;
}) {
  const [jam, setJam] = useState('');
  const [alasan, setAlasan] = useState('');
  const [foto, setFoto] = useState('');
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const jenis = baris ? jenisKoreksiBaris(baris) : null;

  useEffect(() => {
    setJam('');
    setAlasan('');
    setFoto('');
    setSalah('');
  }, [baris?.ajuan_id]);

  if (!baris || !baris.ajuan_id || jenis === null) {
    return <LembarBawah terbuka={false} tutup={tutup} judul="Ajukan koreksi">{null}</LembarBawah>;
  }
  const ajuanId = baris.ajuan_id;
  const labelJam = jenis === 'HADIR' ? 'Jam masuk' : 'Jam pulang';

  const kirim = async () => {
    if (jam === '') return setSalah(`${labelJam} wajib diisi.`);
    if (alasan.trim() === '') return setSalah('Tulis alasannya dulu.');
    if (foto === '') return setSalah('Lampirkan foto bukti absen.');
    setSibuk(true);
    setSalah('');
    try {
      await kirimKoreksi({
        ajuan_id: ajuanId,
        jenis,
        ...(jenis === 'HADIR' ? { jam_masuk: jam } : { jam_pulang: jam }),
        alasan: alasan.trim(),
        foto,
      });
      selesai();
    } catch (e) {
      setSalah(pesanKoreksi(e, 'Koreksi belum terkirim. Coba lagi.'));
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      terbuka
      tutup={tutup}
      sibuk={sibuk}
      judul="Ajukan koreksi"
      kaki={
        <>
          <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
          <Button onClick={() => void kirim()} disabled={sibuk}>{sibuk ? 'Mengirim…' : 'Kirim ke HR'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-semibold text-ink">{labelTanggalPanjang(baris.tgl)}</p>
          <p className="text-slate">
            Shift {jamPendek(baris.mulai)}–{jamPendek(baris.selesai)} · {labelDivisiDw(baris.divisi)}{baris.posisi ? ` · ${baris.posisi}` : ''}
          </p>
          {baris.absen?.masuk && <p className="text-slate">Tercatat masuk {jamPendek(baris.absen.masuk)}</p>}
        </div>
        <p className="rounded-xl bg-surface p-3 text-sm font-medium text-ink">{JUDUL_JENIS[jenis]}</p>
        <Label>
          {labelJam}
          <Input type="time" value={jam} onChange={(e) => setJam(e.target.value)} />
        </Label>
        <Label>
          Alasan
          <Textarea value={alasan} maxLength={255} rows={3} onChange={(e) => setAlasan(e.target.value)} placeholder="Ceritakan singkat apa yang terjadi" />
        </Label>
        <PilihFotoKoreksi key={ajuanId} foto={foto} ubah={setFoto} />
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      </div>
    </LembarBawah>
  );
}
