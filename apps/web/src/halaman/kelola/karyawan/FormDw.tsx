import { useEffect, useState } from 'react';
import { pesanError, type DwOverview, type DwPekerja, type DwSimpanHasil } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { PinDwSekali } from '../../../komponen/PinDwSekali';
import { ApiError, klien } from '../../../lib/api';
import {
  ISIAN_DW_KOSONG, badanDw, isianDariPekerja, labelDivisiDw, pilihanDivisiDw, pilihanPosisiDw, type IsianDw,
} from '../../../lib/dw';

// Add or edit one DW. Same rules as the DW panel: name, phone and at least
// one division are required; the first division/position ticked is the main
// one; the bank name only counts for BANK. The server has the final say
// (taken phone number, status mapping) and its message is shown as sent.

const JENIS_BAYAR = [
  { kunci: 'BANK', label: 'Transfer Bank' },
  { kunci: 'GOPAY', label: 'GoPay' },
  { kunci: 'DANA', label: 'DANA' },
];

function Pilihan({ judul, opsi, dipilih, ubah, ket }: { judul: string; opsi: string[]; dipilih: string[]; ubah: (v: string[]) => void; ket: string }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-medium text-ink">{judul}</legend>
      <div className="grid grid-cols-2 gap-x-3">
        {opsi.map((o) => (
          <Checkbox
            key={o}
            isSelected={dipilih.includes(o)}
            onChange={(on) => ubah(on ? [...dipilih, o] : dipilih.filter((x) => x !== o))}
          >
            {labelDivisiDw(o)}
          </Checkbox>
        ))}
      </div>
      <p className="text-xs text-steel">{ket}</p>
    </fieldset>
  );
}

export function FormDw({
  terbuka, tutup, awal, setting, selesai,
}: {
  terbuka: boolean;
  tutup: () => void;
  /** The worker being edited; absent when adding. */
  awal?: DwPekerja;
  setting: DwOverview['setting'];
  /** After a saved write; `id` is the worker's id. */
  selesai: (id: string) => void;
}) {
  const [isian, setIsian] = useState<IsianDw>(ISIAN_DW_KOSONG);
  const [salah, setSalah] = useState('');
  const [sibuk, setSibuk] = useState(false);
  // A worker just added: the sheet then shows their new login and PIN (once) instead of the form.
  const [baru, setBaru] = useState<{ id: string; hasil: DwSimpanHasil; nama: string; hp: string } | null>(null);

  useEffect(() => {
    if (terbuka) {
      setIsian(awal ? isianDariPekerja(awal) : ISIAN_DW_KOSONG);
      setSalah('');
      setBaru(null);
    }
  }, [terbuka, awal]);

  const dasar = awal ? isianDariPekerja(awal) : ISIAN_DW_KOSONG;
  const kotor = baru === null && JSON.stringify(isian) !== JSON.stringify(dasar);
  const penjaga = useTanyaBuang(terbuka, kotor, sibuk, tutup);
  const ubah = <K extends keyof IsianDw>(k: K, v: IsianDw[K]) => setIsian((s) => ({ ...s, [k]: v }));

  const opsiDivisi = [...new Set([...pilihanDivisiDw(setting), ...isian.divisi])];
  const opsiPosisi = [...new Set([...pilihanPosisiDw(setting, isian.divisi), ...isian.posisi])];
  const labelNomor = isian.bayarJenis === 'BANK' ? 'Nomor rekening' : isian.bayarJenis === 'GOPAY' ? 'No. HP GoPay' : 'No. HP DANA';

  const simpan = async () => {
    if (isian.nama.trim() === '') return setSalah('Nama wajib diisi');
    if (isian.hp.trim() === '') return setSalah('No. HP wajib diisi');
    if (isian.divisi.length === 0) return setSalah('Centang minimal satu divisi');
    setSibuk(true);
    setSalah('');
    try {
      const badan = badanDw(isian, awal?.bank ?? '');
      const hasil = awal
        ? await klien.put<DwSimpanHasil>(`/dw/workers/${encodeURIComponent(awal.id)}`, badan)
        : await klien.post<DwSimpanHasil>('/dw/workers', badan);
      if (!awal && (hasil.akun || hasil.akun_galat)) {
        setBaru({ id: hasil.id, hasil, nama: badan.nama, hp: badan.hp });
        return;
      }
      selesai(hasil.id ?? awal?.id ?? '');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Gagal menyimpan data DW.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      pusat
      ukuran="lebar"
      terbuka={terbuka}
      tutup={penjaga.mintaTutup}
      sibuk={sibuk}
      judul={baru ? 'DW ditambahkan' : awal ? 'Ubah data DW' : 'Tambah DW'}
      kaki={
        baru ? (
          <Button onClick={() => selesai(baru.id)}>Selesai</Button>
        ) : penjaga.tanya ? undefined : (
          <>
            <Button variant="outline" onClick={penjaga.mintaTutup} disabled={sibuk}>Batal</Button>
            <Button onClick={() => void simpan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : awal ? 'Simpan' : 'Daftarkan'}</Button>
          </>
        )
      }
    >
      {baru ? (
        <div className="flex flex-col gap-3">
          {baru.hasil.akun ? (
            <PinDwSekali nama={baru.nama} hp={baru.hp} login={baru.hasil.akun.login} pin={baru.hasil.akun.pin} />
          ) : (
            <p role="alert" className="text-sm font-medium text-coral-dark">
              DW tersimpan, tetapi akunnya belum bisa dibuat{baru.hasil.akun_galat ? `: ${baru.hasil.akun_galat}` : ''}. Buat dari profil DW lewat tombol Buat akun.
            </p>
          )}
        </div>
      ) : (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Label>
            Nama
            <Input value={isian.nama} maxLength={120} onChange={(e) => ubah('nama', e.target.value)} />
          </Label>
          <Label>
            No. HP
            <Input type="tel" inputMode="numeric" value={isian.hp} maxLength={32} placeholder="08xxxxxxxxxx" onChange={(e) => ubah('hp', e.target.value)} />
          </Label>
        </div>
        <p className="-mt-2 text-xs text-steel">Nomor ini identitas DW. Satu nomor hanya boleh dipakai satu orang.</p>
        <Pilihan
          judul="Divisi"
          opsi={opsiDivisi}
          dipilih={isian.divisi}
          ubah={(v) => ubah('divisi', v)}
          ket="Boleh lebih dari satu. Yang pertama dicentang jadi divisi utama."
        />
        <Pilihan
          judul="Posisi"
          opsi={opsiPosisi}
          dipilih={isian.posisi}
          ubah={(v) => ubah('posisi', v)}
          ket="Pilihan mengikuti divisi yang dicentang."
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Label>
            Gender
            <NativeSelect value={isian.gender} onChange={(e) => ubah('gender', e.target.value)}>
              <option value="">–</option>
              <option value="Pria">Pria</option>
              <option value="Wanita">Wanita</option>
            </NativeSelect>
          </Label>
          <Label>
            Area tinggal
            <Input value={isian.area} maxLength={80} onChange={(e) => ubah('area', e.target.value)} />
          </Label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Label>
            Bayar lewat
            <NativeSelect value={isian.bayarJenis} onChange={(e) => ubah('bayarJenis', e.target.value)}>
              {JENIS_BAYAR.map((j) => <option key={j.kunci} value={j.kunci}>{j.label}</option>)}
            </NativeSelect>
          </Label>
          {isian.bayarJenis === 'BANK' && (
            <Label>
              Nama bank
              <Input value={isian.bayarBank} maxLength={60} onChange={(e) => ubah('bayarBank', e.target.value)} />
            </Label>
          )}
          <Label>
            {labelNomor}
            <Input inputMode="numeric" value={isian.bayarNomor} maxLength={60} onChange={(e) => ubah('bayarNomor', e.target.value)} />
          </Label>
        </div>
        <Label>
          Skill
          <Input value={isian.skill} maxLength={255} placeholder="Dipisah koma: Bar, Runner" onChange={(e) => ubah('skill', e.target.value)} />
        </Label>
        <Label>
          Status
          <NativeSelect value={isian.status} onChange={(e) => ubah('status', e.target.value)}>
            <option value="AKTIF">Aktif</option>
            <option value="NONAKTIF">Nonaktif</option>
          </NativeSelect>
        </Label>
        <Label>
          Catatan HR
          <Textarea value={isian.catatan} maxLength={255} onChange={(e) => ubah('catatan', e.target.value)} />
        </Label>
        {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
        {penjaga.tanya && <KonfirmasiBuang lanjut={penjaga.lanjut} buang={penjaga.buang} />}
      </div>
      )}
    </LembarBawah>
  );
}
