import { queryClient } from '../../lib/query';
import { useEffect, useState } from 'react';
import type { JenisPengajuan, PratinjauHariPengajuan, UbahShiftDetail } from '@laksamana/api';
import { klien } from '../../lib/api';
import { KUNCI_TODAY } from '../../lib/today';

export type Pemutus = {
  divisi: { id: string; nama: string } | null;
  kepala: { user_id: string; nama: string }[];
  hr_pengganti: boolean;
} | undefined;

export function teksPemutus(pemutus: Pemutus): string {
  if (!pemutus) return 'Kepala Divisi Anda, atau HR bila belum ada kepala';
  if (pemutus.hr_pengganti || pemutus.kepala.length === 0) return 'Diputus oleh HR';
  const nama = pemutus.kepala.map((kepala) => kepala.nama).join(' atau ');
  return `Diajukan ke ${nama} · Kepala ${pemutus.divisi?.nama ?? 'Divisi'}`;
}

export function kunciBaru(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

export function jamPratinjau(mulai: string, selesai: string, lintasHari = mulai !== '' && selesai !== '' && selesai < mulai): string {
  if (mulai === '' && selesai === '') return 'Jam tidak tersedia';
  return `${mulai}–${selesai}${lintasHari ? ' +1 hari' : ''}`;
}

export function segarkanRiwayat() {
  void queryClient.invalidateQueries({ queryKey: ['pengajuan'] });
  void queryClient.invalidateQueries({ queryKey: ['ubah-shift'] });
  void queryClient.invalidateQueries({ queryKey: ['koreksi-absen'] });
  // A koreksi PULANG unlocks clock in on Beranda (sisaKemarin clears).
  void queryClient.invalidateQueries({ queryKey: KUNCI_TODAY });
}

// Local date bounds for the correction form (server re-validates in WIB).
export function tanggalLokalMundur(hari: number): string {
  const d = new Date();
  d.setDate(d.getDate() - hari);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function kodeSnapshot(shift: UbahShiftDetail['shift_lama'] | undefined): string {
  return shift?.kode?.trim() || '—';
}

export function waktuKeTanggal(waktu: number | null): string {
  if (waktu == null || waktu <= 0) return '';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(waktu * 1000));
}


/** Server estimate of the days a filing would charge (GET /hris/requests/preview). */
export function pratinjauHariPengajuan(jenis: JenisPengajuan, dari: string, sampai: string): Promise<PratinjauHariPengajuan> {
  const q = new URLSearchParams({ jenis, dari });
  if (sampai !== '') q.set('sampai', sampai);
  return klien.get<PratinjauHariPengajuan>(`/hris/requests/preview?${q}`).then((jawab) => {
    if (typeof jawab?.hari_saldo !== 'number') throw new Error('Jawaban pratinjau tidak dikenal.');
    return jawab;
  });
}

/** Value that follows `nilai` after it has been stable for `ms`. */
export function useTunda<T>(nilai: T, ms: number): T {
  const [tunda, setTunda] = useState(nilai);
  useEffect(() => {
    const t = window.setTimeout(() => setTunda(nilai), ms);
    return () => window.clearTimeout(t);
  }, [nilai, ms]);
  return tunda;
}
