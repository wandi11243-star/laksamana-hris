import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import type { RosterBulan } from '@laksamana/api';
import { klien, sesiMati } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { type AturHalaman, PER_BAWAAN } from '../../../lib/halaman';

interface Potongan extends RosterBulan {
  /** Every crew id in grid order, and saved cells counted per day and shift. */
  urutan: string[];
  cakupan: Record<string, Record<string, number>>;
}

interface Muatan {
  kunci: string;
  halaman: number;
  per: number;
  dibuka: { halaman: number; per: number }[];
  semua: boolean;
}

const baru = (kunci: string, per: number): Muatan => ({ kunci, halaman: 1, per, dibuka: [{ halaman: 1, per }], semua: false });

// The grid asks the API for one page of crew. Pages already opened stay loaded,
// because unsaved cells on them are compared and saved against their rows.
export function useGridHalaman(bulan: string, divisi: string) {
  const kunci = `${bulan}|${divisi}`;
  const [muatan, setMuatan] = useState(() => baru(kunci, PER_BAWAAN));
  if (muatan.kunci !== kunci) setMuatan(baru(kunci, muatan.per));
  const m = muatan.kunci === kunci ? muatan : baru(kunci, muatan.per);
  const qc = useQueryClient();
  const { keluar } = useAuth();
  const dasar = `/hris/roster?bulan=${bulan}&divisi=${encodeURIComponent(divisi)}`;
  const kunciSemua = ['roster', bulan, divisi, 'semua'];
  const ambilSemua = () => klien.get<RosterBulan>(dasar);

  const hasil = useQueries({
    queries: m.dibuka.map((h) => ({
      queryKey: ['roster', bulan, divisi, h.halaman, h.per],
      queryFn: () => klien.halaman<Potongan, { total: number }>(`${dasar}&page=${h.halaman}&per_page=${h.per}`),
      enabled: divisi !== '',
      retry: false,
      staleTime: 30_000,
    })),
  });
  const [penuh] = useQueries({
    queries: [{ queryKey: kunciSemua, queryFn: ambilSemua, enabled: m.semua && divisi !== '', retry: false, staleTime: 30_000 }],
  });
  const salah = hasil.find((q) => q.isError)?.error ?? penuh?.error ?? null;
  useEffect(() => {
    if (salah && sesiMati(salah)) void keluar();
  }, [salah, keluar]);

  const aktif = hasil[m.dibuka.findIndex((h) => h.halaman === m.halaman && h.per === m.per)];
  const termuat = hasil.flatMap((q) => (q.data ? [q.data] : []));
  // While the next page loads, the previous one stays on screen.
  const terakhir = useRef<{ kunci: string; data: Potongan; total: number } | null>(null);
  if (aktif?.data) terakhir.current = { kunci, data: aktif.data.data, total: aktif.data.meta.total };
  const tampil = terakhir.current?.kunci === kunci ? terakhir.current : null;

  // Rebuilt only when a response arrives, so memos built on it stay put.
  const versi = [...hasil.map((q) => q.dataUpdatedAt), penuh?.dataUpdatedAt ?? 0].join(',');
  const data = useMemo((): RosterBulan | undefined => {
    if (!tampil) return undefined;
    const sumber: RosterBulan[] = [...termuat.map((x) => x.data), ...(penuh?.data ? [penuh.data] : [])];
    const kru = new Map(sumber.flatMap((s) => s.kru).map((k) => [k.user_id, k]));
    const sel = new Map(sumber.flatMap((s) => s.sel).map((s) => [`${s.u}|${s.d}`, s]));
    const shift = new Map([...sumber.flatMap((s) => s.shift), ...tampil.data.shift].map((s) => [s.kode, s]));
    return { ...tampil.data, kru: [...kru.values()], sel: [...sel.values()], shift: [...shift.values()] };
    // `termuat` and `penuh` change exactly when `versi` does.
  }, [tampil?.data, versi]);

  const total = tampil?.total ?? 0;
  const hal: AturHalaman = {
    halaman: m.halaman,
    per: m.per,
    ubah: (halaman) => setMuatan((s) => ({
      ...s,
      halaman,
      dibuka: s.dibuka.some((h) => h.halaman === halaman && h.per === s.per) ? s.dibuka : [...s.dibuka, { halaman, per: s.per }],
    })),
    ubahPer: (per) => setMuatan((s) => ({
      ...s,
      halaman: 1,
      per,
      dibuka: s.dibuka.some((h) => h.halaman === 1 && h.per === per) ? s.dibuka : [...s.dibuka, { halaman: 1, per }],
    })),
  };

  return {
    data,
    /** Crew rows of the page on screen. */
    baris: tampil?.data.kru ?? [],
    total,
    hal,
    cakupan: tampil?.data.cakupan,
    isPending: !tampil,
    isError: hasil.some((q) => q.isError) || penuh?.isError === true,
    error: salah,
    isFetching: aktif?.isFetching === true,
    refetch: () => qc.invalidateQueries({ queryKey: ['roster', bulan, divisi] }),
    /** The whole division, for tools that fill or copy across every crew member. */
    muatSemua: async () => {
      const semua = await qc.fetchQuery({ queryKey: kunciSemua, queryFn: ambilSemua, staleTime: 0 });
      setMuatan((s) => ({ ...s, semua: true }));
      return semua;
    },
    /** Shows the page holding this crew member. */
    bukaKru: (userId: string) => {
      const urut = tampil?.data.urutan.indexOf(userId) ?? -1;
      if (urut >= 0) hal.ubah(Math.floor(urut / m.per) + 1);
    },
  };
}
