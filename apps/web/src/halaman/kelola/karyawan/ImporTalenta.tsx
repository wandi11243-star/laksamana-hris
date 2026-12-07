import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { pesanError, type Karyawan } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Checkbox } from '@/komponen/ui/checkbox';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { hariIniWib } from '../../../lib/tanggal-wib';
import {
  bacaTalenta, kunciUsulan, ringkas, susunHasil, susunPermintaan,
  type BarisTalenta, type HasilBaris, type Usulan,
} from './impor-talenta';
import { KUNCI_KARYAWAN } from './kontrak';
import { dukungProfilTambahan } from './profil-tambahan';

// Karyawan → Impor dari Talenta. The Talenta employee export is read in the
// browser, matched to active Karyawan by email then name, and shown as a
// preview: empty fields are ticked, fields that hold another value are shown
// unticked. Nothing is saved until HR presses Simpan; then each person gets
// one PATCH with only the ticked fields, one after another.

interface Hasil {
  berhasil: number;
  gagal: { nama: string; pesan: string }[];
}

interface Props {
  terbuka: boolean;
  tutup: () => void;
  selesai: () => void;
}

const KUNCI_DAFTAR = ['impor-talenta-karyawan'];

async function bacaBerkas(file: File): Promise<unknown[][]> {
  // SheetJS stays out of the first load: it is fetched when a file is chosen.
  const XLSX = await import('xlsx');
  const buku = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const nama = buku.SheetNames[0];
  const lembar = nama ? buku.Sheets[nama] : undefined;
  if (!lembar) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(lembar, { header: 1, raw: true, defval: '' });
}

export function ImporTalenta({ terbuka, tutup, selesai }: Props) {
  const qc = useQueryClient();
  const [namaBerkas, setNamaBerkas] = useState('');
  const [baris, setBaris] = useState<BarisTalenta[]>([]);
  const [galat, setGalat] = useState('');
  const [membaca, setMembaca] = useState(false);
  // HR's ticks over each line's default (empty fields on, differing ones off).
  const [pilihan, setPilihan] = useState<Record<string, boolean>>({});
  const [timpa, setTimpa] = useState(false);
  const [semua, setSemua] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [maju, setMaju] = useState({ selesai: 0, total: 0 });
  const [hasilSimpan, setHasilSimpan] = useState<Hasil | null>(null);

  const daftar = useQueryAman(
    KUNCI_DAFTAR,
    () => klien.get<Karyawan[]>('/hris/kelola/karyawan?status=aktif'),
    { enabled: terbuka, staleTime: 0 },
  );
  // The list only carries personal data for Pengelola; without it every field would look empty.
  const dukungTambahan = !!daftar.data?.some(dukungProfilTambahan);
  const tanpaDataPribadi = !!daftar.data && daftar.data.length > 0 && daftar.data.every((k) => k.email === undefined);

  const hasil = useMemo<HasilBaris[]>(
    () => (daftar.data && !tanpaDataPribadi ? susunHasil(baris, daftar.data, hariIniWib()) : []),
    [baris, daftar.data, tanpaDataPribadi],
  );
  const dipilih = (u: Usulan, k: Karyawan): boolean => pilihan[kunciUsulan(k.user_id, u.field)] ?? (u.jenis === 'isi' || timpa);
  const permintaan = useMemo(() => susunPermintaan(hasil, dipilih), [hasil, pilihan, timpa]);
  const jumlah = ringkas(hasil);
  const terlihat = hasil.filter((h) => h.status === 'cocok' && (semua || h.usulan.length > 0 || h.dilewati.length > 0));
  const tidakCocok = hasil.filter((h) => h.status !== 'cocok');
  const totalField = permintaan.reduce((n, p) => n + p.fields.length, 0);

  const reset = () => {
    setNamaBerkas('');
    setBaris([]);
    setGalat('');
    setPilihan({});
    setTimpa(false);
    setSemua(false);
    setHasilSimpan(null);
    setMaju({ selesai: 0, total: 0 });
  };

  const pilihBerkas = async (file?: File) => {
    if (!file) return;
    setGalat('');
    setPilihan({});
    setBaris([]);
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setGalat('Pilih berkas .xlsx dari ekspor data karyawan Talenta.');
      return;
    }
    setMembaca(true);
    try {
      const hasilBaca = bacaTalenta(await bacaBerkas(file));
      setNamaBerkas(file.name);
      if (hasilBaca.galat) setGalat(hasilBaca.galat);
      else setBaris(hasilBaca.baris);
    } catch {
      setGalat('Berkas tidak dapat dibaca. Pastikan ini berkas .xlsx yang utuh.');
    } finally {
      setMembaca(false);
    }
  };

  const simpan = async () => {
    if (permintaan.length === 0) {
      setGalat('Centang setidaknya satu isian.');
      return;
    }
    setSibuk(true);
    setGalat('');
    setMaju({ selesai: 0, total: permintaan.length });
    const gagal: Hasil['gagal'] = [];
    let berhasil = 0;
    for (const p of permintaan) {
      try {
        await klien.patch(`/hris/kelola/karyawan/${p.karyawan.user_id}`, p.body);
        berhasil += 1;
      } catch (e) {
        gagal.push({
          nama: p.karyawan.nama,
          pesan: e instanceof ApiError
            ? (e.code === 'conflict' ? 'Datanya berubah di tempat lain. Buka impor lagi lalu ulangi.' : pesanError(e.code, e.message))
            : 'Gagal menyimpan.',
        });
      }
      setMaju((m) => ({ ...m, selesai: m.selesai + 1 }));
    }
    setSibuk(false);
    setHasilSimpan({ berhasil, gagal });
    void qc.invalidateQueries({ queryKey: [...KUNCI_KARYAWAN.daftar] });
    void qc.invalidateQueries({ queryKey: KUNCI_DAFTAR });
  };

  const tutupLembar = () => {
    if (hasilSimpan) selesai();
    reset();
    tutup();
  };

  const kaki = hasilSimpan ? (
    <div className="flex justify-end">
      <Button onClick={tutupLembar}>Selesai</Button>
    </div>
  ) : (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
      {sibuk && <p aria-live="polite" className="text-sm text-steel sm:mr-auto">Menyimpan {maju.selesai} dari {maju.total} orang…</p>}
      <Button variant="outline" onClick={tutupLembar} disabled={sibuk}>Batal</Button>
      <Button onClick={() => void simpan()} disabled={sibuk || permintaan.length === 0}>
        {sibuk ? 'Menyimpan…' : permintaan.length === 0 ? 'Simpan' : `Simpan ${totalField} isian (${permintaan.length} orang)`}
      </Button>
    </div>
  );

  return (
    <LembarBawah pusat ukuran="lebar" terbuka={terbuka} tutup={tutupLembar} judul="Impor dari Talenta" sibuk={sibuk} kaki={kaki}>
      <div className="flex flex-col gap-4">
        {hasilSimpan ? (
          <div role="status" className="flex flex-col gap-3">
            <p className="text-base font-semibold text-ink">
              {hasilSimpan.berhasil} orang diperbarui{hasilSimpan.gagal.length > 0 ? `, ${hasilSimpan.gagal.length} gagal.` : '.'}
            </p>
            {hasilSimpan.gagal.length > 0 && (
              <ul className="flex flex-col gap-2 text-sm">
                {hasilSimpan.gagal.map((g) => (
                  <li key={g.nama} className="rounded-xl border border-hairline p-3">
                    <span className="font-medium text-ink">{g.nama}</span>
                    <span className="block text-coral-dark">{g.pesan}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-hairline bg-surface-soft p-3 text-sm text-steel">
              <p>
                Pilih berkas ekspor data karyawan dari Talenta (.xlsx). Berkas dibaca di peramban ini dan tidak ada yang disimpan sebelum kamu menekan Simpan.
              </p>
              <p className="mt-1">
                Dicocokkan lewat email, lalu nama lengkap. Yang diisi: tanggal lahir, jenis kelamin, alamat, NIK, tanggal gabung, atasan
                {dukungTambahan ? ', tempat lahir, agama, status nikah, golongan darah, alamat KTP, dan nomor BPJS' : ''}. Isian yang sudah terisi tidak diubah kecuali kamu mencentangnya.
              </p>
              {daftar.data && !dukungTambahan && !tanpaDataPribadi && (
                <p className="mt-1">Server ini belum menyiapkan kolom data pribadi tambahan (tempat lahir, agama, status nikah, golongan darah, alamat KTP, BPJS), jadi bagian itu dilewati.</p>
              )}
            </div>

            <Label>
              Berkas Talenta
              <Input type="file" accept=".xlsx" onChange={(e) => void pilihBerkas(e.target.files?.[0])} disabled={sibuk} />
            </Label>
            {membaca && <p aria-live="polite" className="text-sm text-steel">Membaca berkas…</p>}
            {galat && <p role="alert" className="text-sm font-medium text-coral-dark">{galat}</p>}
            {daftar.isError && <p role="alert" className="text-sm font-medium text-coral-dark">Daftar karyawan belum dapat dimuat. Tutup lalu buka lagi.</p>}
            {tanpaDataPribadi && <p role="alert" className="text-sm font-medium text-coral-dark">Impor hanya untuk Pengelola HRIS, karena memerlukan data pribadi karyawan.</p>}

            {baris.length > 0 && daftar.isPending && <p aria-live="polite" className="text-sm text-steel">Memuat daftar karyawan…</p>}

            {hasil.length > 0 && (
              <>
                <p aria-live="polite" className="text-sm text-steel">
                  {namaBerkas}: {jumlah.total} baris, {jumlah.cocok} cocok dengan karyawan, {jumlah.berubah} punya isian untuk diperbarui
                  {jumlah.sudahSama > 0 ? `, ${jumlah.sudahSama} sudah sama` : ''}
                  {jumlah.tidakAda + jumlah.ganda > 0 ? `, ${jumlah.tidakAda + jumlah.ganda} tidak dicocokkan` : ''}.
                </p>
                <div className="flex flex-wrap gap-x-6">
                  <Checkbox isSelected={timpa} onChange={(v) => { setTimpa(v); setPilihan({}); }}>Ganti juga isian yang sudah terisi dan berbeda</Checkbox>
                  <Checkbox isSelected={semua} onChange={setSemua}>Tampilkan yang sudah sama</Checkbox>
                </div>

                {terlihat.length === 0 ? (
                  <p className="rounded-xl border border-hairline p-3 text-sm text-steel">Tidak ada isian yang perlu diperbarui. Data karyawan sudah sama dengan berkas.</p>
                ) : (
                  <ul className="flex max-h-[44dvh] flex-col gap-2 overflow-auto" aria-label="Perubahan per karyawan">
                    {terlihat.map((h) => (
                      <li key={h.karyawan!.user_id} className="rounded-xl border border-hairline p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{h.karyawan!.nama}</span>
                          <Badge variant="netral">cocok lewat {h.cara}</Badge>
                          {h.usulan.length === 0 && h.dilewati.length === 0 && <Badge variant="sukses">Sudah sama</Badge>}
                        </div>
                        {h.usulan.length > 0 && (
                          <ul className="mt-1 flex flex-col">
                            {h.usulan.map((u) => (
                              <li key={u.field} className="flex flex-col sm:flex-row sm:items-center sm:gap-3">
                                <Checkbox
                                  isSelected={dipilih(u, h.karyawan!)}
                                  onChange={(v) => setPilihan((p) => ({ ...p, [kunciUsulan(h.karyawan!.user_id, u.field)]: v }))}
                                  aria-label={`${h.karyawan!.nama}: ${u.label}`}
                                  className="sm:w-52"
                                >
                                  <span className="font-medium">{u.label}</span>
                                </Checkbox>
                                <span className="pl-8 text-sm text-steel sm:pl-0">
                                  {u.jenis === 'beda' ? <><span className="line-through">{u.teksLama}</span>{' → '}</> : null}
                                  <span className="text-ink">{u.teksBaru}</span>
                                  {u.jenis === 'beda' && <Badge variant="tunggu" className="ml-2">Beda</Badge>}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {h.dilewati.map((d) => (
                          <p key={d.field} className="mt-1 text-sm text-yellow-dark">
                            {d.label} dilewati: {d.alasan}.
                          </p>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}

                {tidakCocok.length > 0 && (
                  <details className="rounded-xl border border-hairline p-3 text-sm">
                    <summary className="cursor-pointer font-medium text-ink">{tidakCocok.length} baris tidak dicocokkan dengan karyawan</summary>
                    <ul className="mt-2 flex flex-col gap-1 text-steel">
                      {tidakCocok.map((h) => (
                        <li key={h.sumber.baris}>
                          {h.sumber.nama} <span className="text-xs">(baris {h.sumber.baris}, {h.status === 'ganda' ? 'ada beberapa karyawan dengan email atau nama yang sama' : 'tidak ada di karyawan aktif'})</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </>
        )}
      </div>
    </LembarBawah>
  );
}
