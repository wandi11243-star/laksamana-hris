import { useEffect, useState } from 'react';
import { ChatCircleText, Globe, InstagramLogo, ShieldCheck } from '@phosphor-icons/react';
import type { Lowongan, PersetujuanKarirSetting } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { Textarea } from '@/komponen/ui/textarea';
import { KartuPertanyaan } from './KartuPertanyaan';
import { NativeSelect } from '@/komponen/ui/native-select';
import { useQueryAman } from '../../../lib/query-aman';
import { klien } from '../../../lib/api';

export const INSTAGRAM_BAWAAN = 'https://instagram.com/laksamanamuda.id';

export interface DataKarir {
  karirPersetujuan?: PersetujuanKarirSetting;
  karirKontakHr?: string;
  karirInstagram?: string;
  // Stored by the API as a plain lowongan id (older shape: {lowongan_id}).
  karirPoolDw?: string | { lowongan_id: string | null } | null;
}

type Simpan = (data: Record<string, unknown>) => Promise<void>;

// "Website karir" group of Pengaturan Rekrutmen: consent text shown to
// applicants, the HR contact for withdrawal requests, and the Instagram link
// for the empty vacancy page.
export function GrupWebsiteKarir({
  data,
  simpan,
  sibuk,
  bolehUbah,
}: {
  data: DataKarir | undefined;
  simpan: Simpan;
  sibuk: boolean;
  bolehUbah: boolean;
}) {
  const persetujuan = data?.karirPersetujuan;
  const lowongan = useQueryAman(['kelola-lowongan-semua'], () => klien.get<Lowongan[]>('/hris/lowongan?tutup=1'));
  const poolRaw = data?.karirPoolDw;
  const poolId = typeof poolRaw === 'string' ? poolRaw : poolRaw?.lowongan_id ?? null;
  const poolChoices = (Array.isArray(lowongan.data) ? lowongan.data : []).filter((item) => item.jenis_kerja === 'PEKERJA_HARIAN' && item.status === 'BUKA');
  const kontak = data?.karirKontakHr ?? '';
  const instagram = data?.karirInstagram || INSTAGRAM_BAWAAN;
  return (
    <section
      id="website-karir"
      aria-labelledby="judul-website-karir"
      className="flex scroll-mt-20 flex-col gap-4"
    >
      <div className="border-b border-hairline-soft pb-2">
        <div className="flex items-center gap-2 text-ink">
          <Globe size={20} weight="bold" aria-hidden />
          <h2
            id="judul-website-karir"
            className="text-base font-semibold tracking-tight text-ink"
          >
            Website karir
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-steel">
          Teks persetujuan pelamar, kontak HR, dan tautan Instagram di website
          karir.
        </p>
      </div>

      <KartuPertanyaan
        tata="tumpuk"
        tint="bg-mint-light"
        ikon={<Globe size={20} weight="bold" />}
        judul="Lowongan untuk pendaftaran pekerja harian"
        jawab={poolChoices.find((item) => item.id === poolId)?.posisi ?? (poolId ? 'Lowongan tidak tersedia' : 'Tidak ada')}
        efek="Pelamar pekerja harian dapat mendaftar kapan saja melalui lowongan ini."
        bisaUbah={bolehUbah}
        alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah lowongan pendaftaran."
        isi={<div className="max-w-md"><label className="flex flex-col gap-1 text-sm font-medium text-ink">Lowongan pendaftaran pekerja harian<NativeSelect aria-label="Lowongan untuk pendaftaran pekerja harian" value={poolId ?? ''} disabled={!bolehUbah || sibuk || lowongan.isPending || lowongan.isError} onChange={(event) => void simpan({ karirPoolDw: event.target.value || null })}><option value="">Tidak ada</option>{poolChoices.map((item) => <option key={item.id} value={item.id}>{item.posisi}</option>)}</NativeSelect></label>{lowongan.isError && <p role="alert" className="mt-2 text-sm text-coral-dark">Daftar lowongan tidak dapat dimuat.</p>}</div>}
      />
      <KartuPertanyaan
        tata="tumpuk"
        tint="bg-lilac-light"
        ikon={<ShieldCheck size={20} weight="bold" />}
        judul="Teks persetujuan pelamar"
        jawab={
          persetujuan
            ? `Versi ${persetujuan.versi} sedang dipakai di formulir`
            : 'Belum dimuat'
        }
        efek="Setiap pelamar menyimpan salinan teks yang ia setujui, lengkap dengan nomor versinya."
        bisaUbah={bolehUbah}
        alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah teks persetujuan."
        isi={
          persetujuan ? (
            <EditorPersetujuan
              key={persetujuan.versi}
              nilai={persetujuan}
              simpan={simpan}
              sibuk={sibuk}
              bolehUbah={bolehUbah}
            />
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <KartuPertanyaan
          tata="tumpuk"
          tint="bg-mint-light"
          ikon={<ChatCircleText size={20} weight="bold" />}
          judul="Kontak HR di website"
          jawab={kontak || 'Belum diatur'}
          efek="Tampil untuk pelamar yang ingin menarik persetujuan atau meminta datanya dihapus. HR yang memprosesnya lewat Hapus Kandidat."
          bisaUbah={bolehUbah}
          alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah kontak."
          isi={
            <EditorTeks
              label="Kontak HR di website"
              placeholder="Mis. WhatsApp 0812-3456-7890"
              nilai={kontak}
              simpan={(v) => simpan({ karirKontakHr: v })}
              sibuk={sibuk}
              bolehUbah={bolehUbah}
            />
          }
        />
        <KartuPertanyaan
          tata="tumpuk"
          tint="bg-yellow-light"
          ikon={<InstagramLogo size={20} weight="bold" />}
          judul="Link Instagram"
          jawab={instagram}
          efek="Tampil sebagai ajakan follow saat tidak ada lowongan yang dibuka."
          bisaUbah={bolehUbah}
          alasanTerkunci="Hanya Admin Modul HRIS yang dapat mengubah link."
          isi={
            <EditorTeks
              label="Link Instagram"
              placeholder={INSTAGRAM_BAWAAN}
              nilai={data?.karirInstagram ?? ''}
              jenis="url"
              cek={(v) =>
                v === '' || /^https?:\/\/\S+$/.test(v)
                  ? ''
                  : 'Link harus diawali http:// atau https://.'
              }
              simpan={(v) => simpan({ karirInstagram: v })}
              sibuk={sibuk}
              bolehUbah={bolehUbah}
            />
          }
        />
      </div>
    </section>
  );
}

function EditorPersetujuan({
  nilai,
  simpan,
  sibuk,
  bolehUbah,
}: {
  nilai: PersetujuanKarirSetting;
  simpan: Simpan;
  sibuk: boolean;
  bolehUbah: boolean;
}) {
  const [rekrutmen, setRekrutmen] = useState(nilai.rekrutmen);
  const [simpanTeks, setSimpanTeks] = useState(nilai.simpan);
  const berubah =
    rekrutmen.trim() !== nilai.rekrutmen.trim() ||
    simpanTeks.trim() !== nilai.simpan.trim();
  const lengkap = rekrutmen.trim() !== '' && simpanTeks.trim() !== '';
  return (
    <div className="flex flex-col gap-4">
      <Label>
        Persetujuan proses rekrutmen (wajib dicentang pelamar)
        <Textarea
          rows={5}
          value={rekrutmen}
          disabled={!bolehUbah}
          onChange={(e) => setRekrutmen(e.target.value)}
        />
      </Label>
      <Label>
        Persetujuan simpan data untuk lowongan berikutnya (pilihan pelamar)
        <Textarea
          rows={5}
          value={simpanTeks}
          disabled={!bolehUbah}
          onChange={(e) => setSimpanTeks(e.target.value)}
        />
      </Label>
      {berubah && (
        <p
          role="note"
          className="rounded-xl bg-surface-yellow p-3 text-sm text-ink"
        >
          Menyimpan teks yang berbeda menaikkan versi dari {nilai.versi} ke{' '}
          {nilai.versi + 1}. Formulir yang sedang dibuka pelamar akan meminta
          mereka membaca teks baru dulu.
        </p>
      )}
      <div>
        <Button
          disabled={!bolehUbah || sibuk || !berubah || !lengkap}
          onClick={() =>
            void simpan({
              karirPersetujuan: {
                versi: nilai.versi,
                rekrutmen: rekrutmen.trim(),
                simpan: simpanTeks.trim(),
              },
            })
          }
        >
          Simpan teks persetujuan
        </Button>
      </div>
    </div>
  );
}

function EditorTeks({
  label,
  placeholder,
  nilai,
  jenis = 'text',
  cek,
  simpan,
  sibuk,
  bolehUbah,
}: {
  label: string;
  placeholder: string;
  nilai: string;
  jenis?: 'text' | 'url';
  cek?: (v: string) => string;
  simpan: (v: string) => Promise<void>;
  sibuk: boolean;
  bolehUbah: boolean;
}) {
  const [teks, setTeks] = useState(nilai);
  useEffect(() => setTeks(nilai), [nilai]);
  const galat = cek?.(teks.trim()) ?? '';
  return (
    <div className="flex flex-col gap-2">
      <div className="flex max-w-md flex-col gap-2 sm:flex-row">
        <Input
          aria-label={label}
          type={jenis}
          value={teks}
          disabled={!bolehUbah}
          onChange={(e) => setTeks(e.target.value)}
          placeholder={placeholder}
          aria-invalid={galat ? true : undefined}
        />
        <Button
          variant="outline"
          disabled={!bolehUbah || sibuk || teks.trim() === nilai || galat !== ''}
          onClick={() => void simpan(teks.trim())}
        >
          Simpan
        </Button>
      </div>
      {galat && (
        <p role="alert" className="text-sm text-coral-dark">
          {galat}
        </p>
      )}
    </div>
  );
}
