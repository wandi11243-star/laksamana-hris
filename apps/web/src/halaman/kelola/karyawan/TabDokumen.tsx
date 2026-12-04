import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle, Plus } from '@phosphor-icons/react';
import { pesanError, type DokumenKaryawan, type KategoriDokumen } from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { Textarea } from '@/komponen/ui/textarea';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { StatusAsync } from '../../../komponen/StatusAsync';
import { TombolBerkas } from '../../../komponen/TombolBerkas';
import { ApiError, klien } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';
import { labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { IsianBerkas } from './IsianBerkas';
import { LABEL_KATEGORI_DOKUMEN, URUTAN_KATEGORI, teksBerlaku, teksUkuran } from './kontrak-berkas';

// Dokumen tab (HR only): the personal document archive, grouped by kategori.
// Files are replaced by delete + upload; delete is soft on the server.

export const KUNCI_DOKUMEN = (userId: string) => ['kelola-dokumen', userId];

type Sheet =
  | { tipe: 'baru' }
  | { tipe: 'ubah'; dokumen: DokumenKaryawan }
  | { tipe: 'hapus'; dokumen: DokumenKaryawan };

function BadgeBerlaku({ d }: { d: DokumenKaryawan }) {
  if (d.sisa_hari === null || d.berlaku_sampai === null) return <Badge variant="netral">Tanpa batas berlaku</Badge>;
  return <Badge variant={d.sisa_hari < 0 ? 'tolak' : d.sisa_hari <= 30 ? 'tunggu' : 'netral'}>{teksBerlaku(d.sisa_hari)}</Badge>;
}

export function TabDokumen({ userId, nama }: { userId: string; nama: string }) {
  const qc = useQueryClient();
  const dokumen = useQueryAman(KUNCI_DOKUMEN(userId), () =>
    klien.get<DokumenKaryawan[]>(`/hris/kelola/karyawan/${userId}/dokumen`));
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [kabar, setKabar] = useState('');

  const selesai = (teks: string) => {
    setSheet(null);
    setKabar(teks);
    void qc.invalidateQueries({ queryKey: KUNCI_DOKUMEN(userId) });
    void qc.invalidateQueries({ queryKey: ['kelola-karyawan'] });
  };

  if (dokumen.isPending || dokumen.isError) {
    return <StatusAsync
      status={dokumen.isPending ? 'memuat' : 'gagal'} kosong={false}
      salah={dokumen.error ? pesanError((dokumen.error as { code?: string }).code ?? '', 'Dokumen belum dapat dimuat.') : ''}
      cobaLagi={() => void dokumen.refetch()} offline={!navigator.onLine}
    >{() => null}</StatusAsync>;
  }

  const daftar = Array.isArray(dokumen.data) ? dokumen.data : [];
  const kelompok = URUTAN_KATEGORI
    .map((kat) => ({ kat, isi: daftar.filter((d) => d.kategori === kat) }))
    .filter((g) => g.isi.length > 0);

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-ink text-lg font-bold lg:text-xl">Dokumen</h2>
      <Button variant="outline" onClick={() => { setKabar(''); setSheet({ tipe: 'baru' }); }}>
        <Plus aria-hidden size={18} />Unggah dokumen</Button>
    </div>
    {kabar !== '' && <p role="status" className="flex items-center gap-2 text-sm font-medium text-moss-dark">
      <CheckCircle aria-hidden size={18} />{kabar}</p>}

    {kelompok.length === 0
      ? <section aria-label="Daftar dokumen" className="rounded-xl border border-hairline bg-white p-4 shadow-sm">
        <p className="text-sm text-steel">Belum ada dokumen untuk {nama}. Unggah KTP, KK, NPWP, BPJS, ijazah, atau sertifikat.</p>
      </section>
      : kelompok.map(({ kat, isi }) => <section
        key={kat} aria-label={LABEL_KATEGORI_DOKUMEN[kat]}
        className="rounded-xl border border-hairline bg-white p-4 shadow-sm"
      >
        <h3 className="mb-3 text-base font-semibold text-ink">{LABEL_KATEGORI_DOKUMEN[kat]}</h3>
        <ul className="flex flex-col divide-y divide-hairline-soft">
          {isi.map((d) => <li key={d.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="break-words text-sm text-ink">{d.judul}</strong>
              <BadgeBerlaku d={d} />
            </div>
            <p className="text-sm text-steel">
              {d.berlaku_sampai ? `Berlaku sampai ${labelTanggalPanjang(d.berlaku_sampai)}` : 'Tidak ada tanggal berlaku'}
              {' · '}{teksUkuran(d.berkas.ukuran)}
            </p>
            {d.catatan && <p className="break-words text-sm text-steel">{d.catatan}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <TombolBerkas berkas={d.berkas} label="Lihat berkas" />
              <Button variant="outline" size="sm" aria-label={`Ubah ${d.judul}`} onClick={() => { setKabar(''); setSheet({ tipe: 'ubah', dokumen: d }); }}>Ubah</Button>
              <Button variant="bahaya" size="sm" aria-label={`Hapus ${d.judul}`} onClick={() => { setKabar(''); setSheet({ tipe: 'hapus', dokumen: d }); }}>Hapus</Button>
            </div>
          </li>)}
        </ul>
      </section>)}

    {sheet?.tipe === 'hapus' && <FormHapus key={sheet.dokumen.id} dokumen={sheet.dokumen} tutup={() => setSheet(null)} selesai={selesai} />}
    {sheet && sheet.tipe !== 'hapus' && <FormDokumen
      key={sheet.tipe === 'ubah' ? sheet.dokumen.id : 'baru'}
      userId={userId} dokumen={sheet.tipe === 'ubah' ? sheet.dokumen : null}
      tutup={() => setSheet(null)} selesai={selesai}
    />}
  </div>;
}

function FormDokumen({ userId, dokumen, tutup, selesai }: {
  userId: string;
  dokumen: DokumenKaryawan | null;
  tutup: () => void;
  selesai: (teks: string) => void;
}) {
  const awal = {
    kategori: dokumen?.kategori ?? ('KTP' as KategoriDokumen),
    judul: dokumen?.judul ?? '',
    berlaku: dokumen?.berlaku_sampai ?? '',
    catatan: dokumen?.catatan ?? '',
  };
  const [kategori, setKategori] = useState<KategoriDokumen>(awal.kategori);
  const [judul, setJudul] = useState(awal.judul);
  const [berlaku, setBerlaku] = useState(awal.berlaku);
  const [catatan, setCatatan] = useState(awal.catatan);
  const [berkas, setBerkas] = useState<File | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const [salahBerkas, setSalahBerkas] = useState('');
  const kotor = kategori !== awal.kategori || judul !== awal.judul || berlaku !== awal.berlaku
    || catatan !== awal.catatan || berkas !== null;
  const penjaga = useTanyaBuang(true, kotor, sibuk, tutup);

  const simpan = async () => {
    setSalahBerkas('');
    if (judul.trim() === '') { setSalah('Isi judul dokumen.'); return; }
    if (!dokumen && !berkas) { setSalah(''); setSalahBerkas('Pilih berkas yang akan diunggah.'); return; }
    setSibuk(true);
    setSalah('');
    try {
      if (dokumen) {
        await klien.patch(`/hris/kelola/dokumen/${dokumen.id}`, {
          kategori, judul: judul.trim(), berlaku_sampai: berlaku === '' ? null : berlaku, catatan: catatan.trim() === '' ? null : catatan.trim(),
        });
      } else if (berkas) {
        const fd = new FormData();
        fd.append('kategori', kategori);
        fd.append('judul', judul.trim());
        if (berlaku !== '') fd.append('berlaku_sampai', berlaku);
        if (catatan.trim() !== '') fd.append('catatan', catatan.trim());
        fd.append('berkas', berkas);
        await klien.post(`/hris/kelola/karyawan/${userId}/dokumen`, fd);
      }
      selesai(dokumen ? 'Dokumen diperbarui.' : 'Dokumen diunggah.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Dokumen gagal disimpan. Coba lagi.');
    } finally { setSibuk(false); }
  };

  return <LembarBawah
    pusat ukuran="lebar" terbuka tutup={penjaga.mintaTutup} sibuk={sibuk}
    judul={dokumen ? 'Ubah dokumen' : 'Unggah dokumen'}
    kaki={penjaga.tanya ? undefined : <>
      <Button variant="outline" onClick={penjaga.mintaTutup} disabled={sibuk}>Batal</Button>
      <Button onClick={() => void simpan()} disabled={sibuk}>{sibuk ? 'Menyimpan…' : dokumen ? 'Simpan perubahan' : 'Unggah'}</Button>
    </>}
  >
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Label>Kategori
          <NativeSelect value={kategori} onChange={(e) => setKategori(e.target.value as KategoriDokumen)}>
            {URUTAN_KATEGORI.map((k) => <option key={k} value={k}>{LABEL_KATEGORI_DOKUMEN[k]}</option>)}
          </NativeSelect></Label>
        <Label>Berlaku sampai (opsional)<Input type="date" value={berlaku} onChange={(e) => setBerlaku(e.target.value)} /></Label>
      </div>
      <Label>Judul<Input value={judul} maxLength={120} onChange={(e) => setJudul(e.target.value)} placeholder="Misalnya KTP elektronik" /></Label>
      <Label>Catatan (opsional)<Textarea value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} /></Label>
      {dokumen
        ? <p className="text-xs text-steel">Berkas tidak bisa diganti. Untuk mengganti, hapus dokumen ini lalu unggah ulang.</p>
        : <IsianBerkas label="Berkas" wajib bantu="PDF, JPEG, atau PNG, maksimal 10 MB." onPilih={setBerkas} salahLuar={salahBerkas} />}
      {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
      {penjaga.tanya && <KonfirmasiBuang lanjut={penjaga.lanjut} buang={penjaga.buang} />}
    </div>
  </LembarBawah>;
}

function FormHapus({ dokumen, tutup, selesai }: {
  dokumen: DokumenKaryawan;
  tutup: () => void;
  selesai: (teks: string) => void;
}) {
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const hapus = async () => {
    setSibuk(true);
    setSalah('');
    try {
      await klien.del(`/hris/kelola/dokumen/${dokumen.id}`);
      selesai('Dokumen dihapus.');
    } catch (e) {
      setSalah(e instanceof ApiError ? pesanError(e.code, e.message) : 'Dokumen gagal dihapus. Coba lagi.');
    } finally { setSibuk(false); }
  };
  return <LembarBawah
    pusat terbuka tutup={() => { if (!sibuk) tutup(); }} sibuk={sibuk} judul="Hapus dokumen?"
    kaki={<>
      <Button variant="outline" onClick={tutup} disabled={sibuk}>Batal</Button>
      <Button variant="bahaya" onClick={() => void hapus()} disabled={sibuk}>{sibuk ? 'Menghapus…' : 'Ya, hapus dokumen'}</Button>
    </>}
  >
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink">
        {dokumen.judul} ({LABEL_KATEGORI_DOKUMEN[dokumen.kategori]}) tidak akan tampil lagi di arsip.
      </p>
      {salah && <p role="alert" className="text-sm font-medium text-coral-dark">{salah}</p>}
    </div>
  </LembarBawah>;
}
