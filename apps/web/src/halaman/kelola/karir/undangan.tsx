import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, WhatsappLogo } from '@phosphor-icons/react';
import {
  buatUndanganKarir,
  cabutUndanganKarir,
  daftarUndanganKarir,
  type Lowongan,
  type StatusUndanganKarir,
  type TujuanUndanganKarir,
  type UndanganKarir,
  type UndanganKarirBaru,
} from '@laksamana/api';
import { Badge } from '@/komponen/ui/badge';
import { Button } from '@/komponen/ui/button';
import { Label } from '@/komponen/ui/label';
import { NativeSelect } from '@/komponen/ui/native-select';
import { KonfirmasiBuang, useTanyaBuang } from '../../../komponen/KonfirmasiBuang';
import { LembarBawah } from '../../../komponen/LembarBawah';
import { ApiError, klien, pesanError } from '../../../lib/api';
import { useQueryAman } from '../../../lib/query-aman';

const KUNCI_DAFTAR = 'karir-undangan';

const LABEL_TUJUAN: Record<TujuanUndanganKarir, string> = {
  LAMAR: 'Undang melamar',
  LENGKAPI: 'Lengkapi CV & persetujuan',
};

const STATUS: Record<
  StatusUndanganKarir,
  { label: string; varian: 'tunggu' | 'sukses' | 'netral' }
> = {
  MENUNGGU: { label: 'Menunggu', varian: 'tunggu' },
  TERPAKAI: { label: 'Terpakai', varian: 'sukses' },
  DICABUT: { label: 'Dicabut', varian: 'netral' },
};

function tanggal(v: number | string | null) {
  if (v == null) return '';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(v));
}

export interface RencanaUndangan {
  tujuan: TujuanUndanganKarir;
  kandidatId: string;
  nama: string;
  /** LENGKAPI points at the application the applicant should complete. */
  lamaranId?: string;
  /** LAMAR: vacancies the candidate may be invited to. */
  lowongan?: Lowongan[];
}

// One hook per screen: `mulai` opens the create dialog, `jendela` renders the
// create + one-time link dialogs, `aktif` lets the parent hide its own modal
// while either is open (the same sibling-modal pattern as the Arsip dialogs).
export function useUndanganKarir() {
  const [rencana, setRencana] = useState<RencanaUndangan | null>(null);
  const [baru, setBaru] = useState<{ nama: string; data: UndanganKarirBaru } | null>(
    null,
  );
  return {
    aktif: rencana !== null || baru !== null,
    mulai: setRencana,
    jendela: (
      <>
        {rencana && (
          <DialogBuatUndangan
            rencana={rencana}
            tutup={() => setRencana(null)}
            dibuat={(data) => {
              setBaru({ nama: rencana.nama, data });
              setRencana(null);
            }}
          />
        )}
        {baru && (
          <DialogLinkUndangan
            nama={baru.nama}
            undangan={baru.data}
            tutup={() => setBaru(null)}
          />
        )}
      </>
    ),
  };
}

function DialogBuatUndangan({
  rencana,
  tutup,
  dibuat,
}: {
  rencana: RencanaUndangan;
  tutup: () => void;
  dibuat: (u: UndanganKarirBaru) => void;
}) {
  const cache = useQueryClient();
  const [lowonganId, setLowonganId] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [salah, setSalah] = useState('');
  const lamar = rencana.tujuan === 'LAMAR';
  const buka = (rencana.lowongan ?? []).filter((l) => l.status === 'BUKA');
  const cegah = useTanyaBuang(true, lamar && lowonganId !== '', sibuk, tutup);

  const buat = async () => {
    if (lamar && !lowonganId) {
      setSalah('Pilih lowongan yang akan dilamar.');
      return;
    }
    setSibuk(true);
    setSalah('');
    try {
      const out = await buatUndanganKarir(klien, {
        tujuan: rencana.tujuan,
        kandidat_id: rencana.kandidatId,
        ...(lamar
          ? { lowongan_id: lowonganId }
          : { lamaran_id: rencana.lamaranId }),
      });
      await cache.invalidateQueries({ queryKey: [KUNCI_DAFTAR] });
      dibuat(out);
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Link undangan belum bisa dibuat. Coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  return (
    <LembarBawah
      pusat
      ukuran="ringkas"
      terbuka
      tutup={cegah.mintaTutup}
      judul={lamar ? 'Undang melamar' : 'Minta lengkapi CV & persetujuan'}
      sibuk={sibuk}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-steel">
          {lamar
            ? `${rencana.nama} akan menerima link pribadi untuk melamar satu lowongan. Link hanya bisa dipakai sekali.`
            : `${rencana.nama} akan menerima link pribadi untuk mengunggah CV dan memberi persetujuan pada lamaran ini. Link hanya bisa dipakai sekali.`}
        </p>
        {lamar && (
          <Label>
            Lowongan
            <NativeSelect
              value={lowonganId}
              onChange={(e) => setLowonganId(e.target.value)}
            >
              <option value="">Pilih lowongan</option>
              {buka.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.posisi}
                  {l.divisi_nama ? ` · ${l.divisi_nama}` : ''}
                </option>
              ))}
            </NativeSelect>
          </Label>
        )}
        {lamar && buka.length === 0 && (
          <p className="rounded-xl bg-surface p-3 text-sm text-steel">
            Belum ada lowongan yang dibuka. Terbitkan lowongan dulu.
          </p>
        )}
        <p className="text-xs text-steel">
          Link lama untuk pasangan ini otomatis dicabut saat link baru dibuat.
        </p>
        {salah && (
          <p role="alert" className="text-sm text-coral-dark">
            {salah}
          </p>
        )}
        {cegah.tanya && (
          <KonfirmasiBuang lanjut={cegah.lanjut} buang={cegah.buang} />
        )}
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            onClick={() => void buat()}
            disabled={sibuk || (lamar && buka.length === 0)}
          >
            {sibuk ? 'Membuat…' : 'Buat link undangan'}
          </Button>
          <Button variant="outline" onClick={cegah.mintaTutup} disabled={sibuk}>
            Batal
          </Button>
        </div>
      </div>
    </LembarBawah>
  );
}

// The server returns the full link once; after this dialog closes only the
// hash exists. Closing before copying or sending asks first.
function DialogLinkUndangan({
  nama,
  undangan,
  tutup,
}: {
  nama: string;
  undangan: UndanganKarirBaru;
  tutup: () => void;
}) {
  const [dipakai, setDipakai] = useState(false);
  const [pesan, setPesan] = useState('');
  const [salah, setSalah] = useState('');
  const cegah = useTanyaBuang(true, !dipakai, false, tutup);

  const salin = async () => {
    setPesan('');
    setSalah('');
    try {
      await navigator.clipboard.writeText(undangan.url);
      setDipakai(true);
      setPesan('Link disalin.');
    } catch {
      setSalah('Link belum bisa disalin. Salin manual dari kotak di atas.');
    }
  };

  return (
    <LembarBawah
      pusat
      ukuran="ringkas"
      terbuka
      tutup={cegah.mintaTutup}
      judul={`Link untuk ${nama}`}
    >
      <div className="flex flex-col gap-4">
        <p className="rounded-xl bg-surface-yellow p-3 text-sm text-ink">
          Link ini hanya tampil sekarang. Setelah jendela ini ditutup, link
          tidak bisa dilihat lagi. Buat link baru bila perlu.
        </p>
        <div>
          <p className="text-xs text-steel">Link undangan</p>
          <p className="mt-1 break-all rounded-xl border border-hairline p-3 text-sm text-ink select-all">
            {undangan.url}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" className="sm:flex-1" onClick={() => void salin()}>
            <Copy aria-hidden size={17} />
            Salin link
          </Button>
          <Button asChild className="sm:flex-1">
            <a
              href={undangan.wa_url}
              target="_blank"
              rel="noopener"
              onClick={() => setDipakai(true)}
            >
              <WhatsappLogo aria-hidden size={17} />
              Kirim lewat WA
            </a>
          </Button>
        </div>
        {pesan && (
          <p role="status" className="text-sm text-moss-dark">
            {pesan}
          </p>
        )}
        {salah && (
          <p role="alert" className="text-sm text-coral-dark">
            {salah}
          </p>
        )}
        {cegah.tanya && (
          <KonfirmasiBuang
            lanjut={cegah.lanjut}
            buang={cegah.buang}
            judul="Tutup tanpa menyalin?"
            deskripsi="Link belum disalin atau dikirim dan tidak bisa dilihat lagi setelah ditutup."
            teksLanjut="Kembali ke link"
            teksBuang="Tutup"
          />
        )}
        <Button variant="outline" onClick={cegah.mintaTutup}>
          Selesai
        </Button>
      </div>
    </LembarBawah>
  );
}

export function DaftarUndanganKarir({
  kandidatId,
  lamaranId,
  judul = 'Undangan',
  tanpaJudul = false,
  aksi,
}: {
  kandidatId?: string;
  lamaranId?: string;
  judul?: string;
  /** The parent already shows a heading for this block. */
  tanpaJudul?: boolean;
  /** Rendered beside the heading, e.g. the create button. */
  aksi?: ReactNode;
}) {
  const cache = useQueryClient();
  const daftar = useQueryAman(
    [KUNCI_DAFTAR, kandidatId ?? '', lamaranId ?? ''],
    () =>
      daftarUndanganKarir(klien, {
        kandidat_id: kandidatId,
        lamaran_id: lamaranId,
      }),
  );
  const [yakin, setYakin] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [salah, setSalah] = useState('');

  const cabut = async (u: UndanganKarir) => {
    if (yakin !== u.id) {
      setYakin(u.id);
      return;
    }
    setSibuk(u.id);
    setSalah('');
    try {
      await cabutUndanganKarir(klien, u.id);
      setYakin('');
      await cache.invalidateQueries({ queryKey: [KUNCI_DAFTAR] });
    } catch (e) {
      setSalah(
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : 'Undangan belum bisa dicabut. Coba lagi.',
      );
    } finally {
      setSibuk('');
    }
  };

  const baris = Array.isArray(daftar.data) ? daftar.data : [];
  return (
    <section aria-label={judul} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!tanpaJudul && <h3 className="font-semibold text-ink">{judul}</h3>}
        {aksi}
      </div>
      {daftar.isPending ? (
        <p role="status" className="text-sm text-steel">
          Memuat undangan…
        </p>
      ) : daftar.isError ? (
        <p role="alert" className="text-sm text-coral-dark">
          Daftar undangan belum bisa dimuat.
        </p>
      ) : baris.length === 0 ? (
        <p className="text-sm text-steel">Belum ada undangan.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {baris.map((u) => {
            const st = STATUS[u.status];
            return (
              <li
                key={u.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-hairline p-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {LABEL_TUJUAN[u.tujuan]}
                    {u.lowongan_posisi ? ` · ${u.lowongan_posisi}` : ''}
                  </p>
                  <p className="mt-0.5 text-steel">
                    Dibuat {u.dibuat_oleh}, {tanggal(u.created_at)}
                  </p>
                  {u.terpakai_at != null && (
                    <p className="text-steel">Dipakai {tanggal(u.terpakai_at)}</p>
                  )}
                  {u.dicabut_at != null && (
                    <p className="text-steel">Dicabut {tanggal(u.dicabut_at)}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={st.varian}>{st.label}</Badge>
                  {u.status === 'MENUNGGU' && (
                    <Button
                      variant="bahaya"
                      size="sm"
                      disabled={sibuk === u.id}
                      onClick={() => void cabut(u)}
                    >
                      {yakin === u.id ? 'Yakin cabut?' : 'Cabut'}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {salah && (
        <p role="alert" className="text-sm text-coral-dark">
          {salah}
        </p>
      )}
    </section>
  );
}
