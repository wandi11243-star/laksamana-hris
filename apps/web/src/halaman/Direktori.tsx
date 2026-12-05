import { useMemo, useState } from 'react';
import { pesanError, type DirektoriKaryawanItem } from '@laksamana/api';
import { Phone, WhatsappLogo } from '@phosphor-icons/react';
import { Button } from '@/komponen/ui/button';
import { Card } from '@/komponen/ui/card';
import { Input } from '@/komponen/ui/input';
import { Label } from '@/komponen/ui/label';
import { LembarBawah } from '@/komponen/LembarBawah';
import { Pilih } from '@/komponen/Pilih';
import { StatusAsync, useDaring } from '../komponen/StatusAsync';
import { klien } from '../lib/api';
import { tautanTelepon, tautanWhatsApp } from '../lib/kontak';
import { formatHpIndonesia } from './kelola/format-hp';
import { useQueryAman } from '../lib/query-aman';
import { saringTeks } from '../lib/saring';

// Crew employee directory (F17): read-only list of active employees. The row
// shows name, position, and division (missing ones render without a dangling
// separator); tapping it opens the person with call and WhatsApp buttons.
export function Direktori() {
  const daring = useDaring();
  const [cari, setCari] = useState('');
  const [pilih, setPilih] = useState<DirektoriKaryawanItem | null>(null);
  const [divisi, setDivisi] = useState('');
  const q = useQueryAman(['direktori'], () =>
    klien.get<DirektoriKaryawanItem[]>('/hris/direktori'),
  );

  const semua = useMemo(() => q.data ?? [], [q.data]);
  const daftarDivisi = useMemo(() => {
    const unik = new Set<string>();
    for (const k of semua) {
      const namaDiv = (k.divisi ?? '').trim();
      if (namaDiv !== '') unik.add(namaDiv);
    }
    return Array.from(unik).sort((a, b) => a.localeCompare(b, 'id'));
  }, [semua]);

  const baris = useMemo(() => {
    const perDivisi = divisi === '' ? semua : semua.filter((k) => (k.divisi ?? '').trim() === divisi);
    return saringTeks(perDivisi, cari, (k) => k.nama);
  }, [semua, divisi, cari]);

  if (!daring || q.isPending || q.isError) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="judul-halaman text-ink">Direktori karyawan</h1>
        <StatusAsync
          status={q.isPending ? 'memuat' : q.isError ? 'gagal' : 'siap'}
          kosong={false}
          salah={q.error ? pesanError((q.error as { code?: string }).code ?? '', 'Gagal memuat direktori karyawan.') : ''}
          cobaLagi={() => void q.refetch()}
          offline={!daring}
        >{() => null}</StatusAsync>
      </div>
    );
  }

  if (semua.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="judul-halaman text-ink">Direktori karyawan</h1>
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Belum ada karyawan.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="judul-halaman text-ink">Direktori karyawan</h1>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Label>
          Cari nama
          <Input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama karyawan"
          />
        </Label>
        <Pilih label="Divisi" nilai={divisi} ubah={setDivisi} opsi={[{ kunci: '', label: 'Semua divisi' }, ...daftarDivisi.map((d) => ({ kunci: d, label: d }))]} />
      </div>

      {baris.length === 0 ? (
        <Card asChild>
          <p role="status" className="text-sm text-steel">
            Tidak ada yang cocok.
          </p>
        </Card>
      ) : (
        <ul
          aria-label="Daftar karyawan"
          className="flex flex-col divide-y divide-hairline-soft rounded-panel border border-hairline-soft bg-canvas shadow-panel px-4 py-1"
        >
          {baris.map((k) => {
            const info = [k.jabatan, k.divisi]
              .map((v) => (v ?? '').trim())
              .filter((v) => v !== '')
              .join(' · ');
            return (
              <li key={k.id} className="min-w-0 first:pt-1 last:pb-1">
                <button
                  type="button"
                  onClick={() => setPilih(k)}
                  className="min-h-11 w-full rounded-md py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep"
                >
                  <span className="block break-words text-sm font-semibold text-ink [overflow-wrap:anywhere]">{k.nama}</span>
                  {info !== '' && (
                    <span className="mt-0.5 block break-words text-xs text-steel [overflow-wrap:anywhere]">{info}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <LembarBawah sisi="kanan" terbuka={pilih !== null} tutup={() => setPilih(null)} judul={pilih?.nama ?? 'Karyawan'} tutupLuar>
        {pilih && <KontakKaryawan k={pilih} />}
      </LembarBawah>
    </div>
  );
}

function KontakKaryawan({ k }: { k: DirektoriKaryawanItem }) {
  const hp = (k.noHp ?? '').trim();
  const wa = tautanWhatsApp(hp);
  const telp = tautanTelepon(hp);
  const info = [k.jabatan, k.divisi].map((v) => (v ?? '').trim()).filter((v) => v !== '').join(' · ');
  return (
    <div className="flex flex-col gap-4">
      {info !== '' && <p className="break-words text-sm text-steel [overflow-wrap:anywhere]">{info}</p>}
      {wa && telp ? (
        <>
          <p className="text-sm text-ink">{formatHpIndonesia(hp)}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline">
              <a href={telp}><Phone size={18} aria-hidden />Telepon</a>
            </Button>
            <Button asChild>
              <a href={wa} target="_blank" rel="noopener noreferrer"><WhatsappLogo size={18} aria-hidden />WhatsApp</a>
            </Button>
          </div>
        </>
      ) : (
        <p role="status" className="text-sm text-steel">Nomor HP belum tercatat.</p>
      )}
    </div>
  );
}
