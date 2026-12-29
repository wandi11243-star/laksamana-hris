import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bagiMinggu, kunciSel, petaBaseline, susunBatch } from './roster-batch';
import { halamanPalsu } from '../../lib/halaman-palsu';
import { Roster } from './Roster';
import { adaPerubahanDiLuarCakupan } from './roster/cakupan-tanggal';
import { AturanRoster } from './roster/AturanRoster';
import { PenyediaAuth } from '../../lib/auth';

// ADR-0012 issue #28: staged edits diff into one PUT (clearing an empty
// cell sends nothing), the phone pager slices the month into weeks, and the
// grid save shows the non-blocking warnings.
describe('susunBatch dan bagiMinggu', () => {
  it('menolak seluruh batch jika satu isi atau hapus melintasi allowed_dates', () => {
    const kru = [{ user_id: 'u1', allowed_dates: ['2026-12-01'] }];
    expect(adaPerubahanDiLuarCakupan([{ u: 'u1', d: '2026-12-01' }], [], kru)).toBe(false);
    expect(adaPerubahanDiLuarCakupan([{ u: 'u1', d: '2026-12-02' }], [], kru)).toBe(true);
    expect(adaPerubahanDiLuarCakupan([], [{ u: 'u1', d: '2026-12-02' }], kru)).toBe(true);
  });

  it('isi, ubah, dan hapus terdiferensiasi dengan benar', () => {
    const baseline = petaBaseline([
      { u: 'u1', d: '2026-10-01', t: 'PAGI', m: '', s: '', n: '' },
      { u: 'u1', d: '2026-10-02', t: 'PAGI', m: '', s: '', n: '' },
    ]);
    const batch = susunBatch(baseline, new Map([
      [kunciSel('u1', '2026-10-01'), { t: 'PAGI', m: '', s: '', n: '' }],
      [kunciSel('u1', '2026-10-02'), { t: 'SIANG', m: '', s: '', n: 'lembur' }],
      [kunciSel('u1', '2026-10-03'), { t: 'PAGI', m: '', s: '', n: '' }],
      [kunciSel('u1', '2026-10-04'), null],
    ]));
    expect(batch.isi).toEqual([
      { u: 'u1', d: '2026-10-02', t: 'SIANG', m: '', s: '', n: 'lembur' },
      { u: 'u1', d: '2026-10-03', t: 'PAGI', m: '', s: '', n: '' },
    ]);
    expect(batch.hapus).toEqual([]);
  });

  it('hapus sel yang ada terkirim', () => {
    const baseline = petaBaseline([{ u: 'u1', d: '2026-10-01', t: 'PAGI', m: '', s: '', n: '' }]);
    const batch = susunBatch(baseline, new Map([[kunciSel('u1', '2026-10-01'), null]]));
    expect(batch).toEqual({ isi: [], hapus: [{ u: 'u1', d: '2026-10-01' }] });
  });

  it('minggu memotong 7 hari dari tanggal 1', () => {
    const hari = Array.from({ length: 10 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
    const minggu = bagiMinggu(hari);
    expect(minggu).toHaveLength(2);
    expect(minggu[0]).toHaveLength(7);
    expect(minggu[1]).toEqual(['2026-10-08', '2026-10-09', '2026-10-10']);
  });
});

const shiftOffice = {
  kode: 'OFFICE', nama: 'Office', warna: '#8B6914', mulai: '08:00', selesai: '17:00',
  blok: [], libur: false, divisi: [], aktif: true, urutan: 10, terkunci: false,
};
const shiftSplit = {
  kode: 'SPLIT1', nama: 'Split 1', warna: '#4262ff', mulai: '11:00', selesai: '23:00',
  blok: [{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }],
  libur: false, divisi: ['DAPUR'], aktif: true, urutan: 20, terkunci: false,
};
const shiftOff = {
  kode: 'OFF', nama: 'Libur', warna: '#8e91a0', mulai: '', selesai: '', blok: [],
  libur: true, divisi: ['DAPUR'], aktif: true, urutan: 30, terkunci: false,
};
const shiftCuti = {
  kode: 'CUTI', nama: 'Cuti', warna: '#3f7d4e', mulai: '', selesai: '', blok: [],
  libur: false, divisi: [], aktif: true, urutan: 40, terkunci: false,
};
const shiftIzin = {
  kode: 'IZIN', nama: 'Izin', warna: '#3f7d4e', mulai: '', selesai: '', blok: [],
  libur: false, divisi: [], aktif: true, urutan: 41, terkunci: false,
};
const shiftLain = {
  kode: 'LAIN', nama: 'Lain-lain', warna: '#3f7d4e', mulai: '', selesai: '', blok: [],
  libur: false, divisi: [], aktif: true, urutan: 42, terkunci: false,
};
const gridRespon = {
  bulan: '2026-10',
  divisi: 'DAPUR',
  hari: Array.from({ length: 10 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`),
  kru: [
    { user_id: 'u1', nama: 'Andi', jabatan: 'Koki' },
    { user_id: 'u2', nama: 'Budi', jabatan: null },
  ],
  sel: [{ u: 'u1', d: '2026-10-01', t: 'CUTI', m: '', s: '', n: 'Pengajuan disetujui' }],
  shift: [shiftOffice, shiftSplit, shiftOff, shiftCuti, shiftIzin, shiftLain],
  aturan: { maksBeruntun: 6, jedaMin: 10 },
  bolehDivisi: null,
};
const rekapRespon = {
  bulan: '2026-10',
  divisi: 'DAPUR',
  shift: [shiftOffice, shiftSplit, shiftOff],
  kru: [{ user_id: 'u1', nama: 'Andi', jabatan: 'Koki', per_shift: { OFFICE: 3 }, hari_kerja: 3, hari_libur: 0, kosong: 7 }],
};

// The grid asks for one page of crew; the full grid is asked for without one.
function grid(url: string, isi: typeof gridRespon | Record<string, unknown>): Response {
  const g = isi as typeof gridRespon;
  if (!url.includes('page=')) return json(g);
  const cakupan: Record<string, Record<string, number>> = {};
  for (const s of g.sel as { d: string; t: string }[]) (cakupan[s.d] ??= {})[s.t] = (cakupan[s.d]?.[s.t] ?? 0) + 1;
  return halamanPalsu(url, g.kru, {}, (kru) => ({ ...g, kru, urutan: g.kru.map((k) => k.user_id), cakupan }));
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

function galat(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message } }), { status });
}

function pasangMock(put?: unknown, kepala = false) {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/hris/me/today')) return json({ lingkup: kepala ? 'divisi' : 'semua', tgl: '2026-10-05', perhatian: [] });
    if (u.endsWith('/hris/settings') && init?.method === 'PUT') return json({ rosterHariMulai: 21 });
    if (u.endsWith('/hris/settings')) return json({ rosterHariMulai: 20 });
    if (u.includes('/hris/kelola/roster/ringkasan')) return new Response(JSON.stringify({ data: { bulan: '2026-10', mulai: '2026-10-20', tenggat: '2026-10-31', terkunci: false, divisi: [{ divisi_id: '3', divisi: 'Dapur', kode: 'DAPUR', kepala: [{ user_id: 'k1', nama: 'Rina' }], kru: 2, sel_wajib: 20, sel_terisi: 8, persen: 40, sel_kosong: 12, simpan_terakhir: null, selesai: null, peringatan: 2 }] }, meta: { total: 1, page: 1, per_page: 20, belum: 1 } }));
    if (u.endsWith('/hris/kelola/roster/selesai') && init?.method === 'POST') return json({ bulan: '2026-10', divisi_id: '3', selesai: { at: 1791190800000, oleh_id: 'k1', oleh: 'Rina' }, sel_kosong: 12, berubah: 1 });
    if (u.includes('/hris/kelola/roster/aktivitas')) return new Response(JSON.stringify({ data: { simpan: [] }, meta: { total: 0, page: 1, per_page: 3 } }));
    if (u.includes('/hris/roster/rekap')) return halamanPalsu(u, rekapRespon.kru, {}, (kru) => ({ ...rekapRespon, kru }));
    if (u.includes('/hris/roster/aturan')) {
      if (init?.method === 'PUT') return json({ maksBeruntun: 5, jedaMin: 10 });
      return json({ maksBeruntun: 6, jedaMin: 10 });
    }
    if (u.includes('/hris/roster/selisih-cuti')) return json([]);
    if (u.includes('/hris/roster') && init?.method === 'PUT') {
      return json(put ?? { isi: 0, hapus: 0, peringatan: [] });
    }
    if (u.includes('/hris/roster') && u.includes('bulan=2026-09')) return grid(u, { ...gridRespon, bulan: '2026-09', hari: Array.from({ length: 10 }, (_, i) => `2026-09-${String(i + 1).padStart(2, '0')}`), sel: [{ u: 'u1', d: '2026-09-04', t: 'SPLIT1', m: '', s: '', n: '' }] });
    if (u.includes('/hris/roster')) return grid(u, kepala ? { ...gridRespon, bolehDivisi: ['DAPUR'] } : gridRespon);
    if (u.includes('/hris/kelola/divisi')) {
      return json([
        { id: 3, kode: 'DAPUR', nama: 'Dapur', jenis: 'shift', urutan: 10, aktif: true, anggota: 2, kepala: [], berubah: 1 },
      ]);
    }
    return galat('unknown', 'unknown', 500);
  }) as never;
}

function tampil(el: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          {el}
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function panggil(method: string, akhir: string) {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
    (c) => ((c[1] as RequestInit | undefined)?.method ?? 'GET') === method && String(c[0]).includes(akhir),
  );
}

async function bukaJadwal() {
  await screen.findByRole('heading', { name: /Kelengkapan/ });
  fireEvent.click(screen.getByRole('tab', { name: 'Jadwal' }));
}

describe('Roster', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('menghubungkan tab navigasi dengan panel tanpa context React Aria yang yatim', async () => {
    pasangMock();
    tampil(<Roster />);
    const daftar = await screen.findByRole('tablist', { name: 'Tampilan roster' });
    const jadwal = within(daftar).getByRole('tab', { name: 'Jadwal' });
    const panelJadwal = screen.getByRole('tabpanel', { name: 'Jadwal' });
    expect(jadwal).toHaveAttribute('aria-controls', panelJadwal.id);
    expect(jadwal).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(within(daftar).getByRole('tab', { name: 'Ringkasan' }));
    const panelRingkasan = await screen.findByRole('tabpanel', { name: 'Ringkasan' });
    expect(panelRingkasan).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Ringkasan' })).toHaveAttribute('aria-selected', 'true');
    expect(panelJadwal).not.toBeVisible();
  });

  it('mengelola fokus tab dengan panah, Home, End, dan membungkus navigasi', async () => {
    pasangMock();
    tampil(<Roster />);
    const daftar = await screen.findByRole('tablist', { name: 'Tampilan roster' });
    const tab = (nama: string) => within(daftar).getByRole('tab', { name: nama });
    const ringkasan = tab('Ringkasan');
    const jadwal = tab('Jadwal');
    const rekap = tab('Rekap');
    const riwayat = tab('Riwayat');

    expect(jadwal).toHaveAttribute('tabindex', '0');
    expect(ringkasan).toHaveAttribute('tabindex', '-1');
    expect(rekap).toHaveAttribute('tabindex', '-1');
    expect(riwayat).toHaveAttribute('tabindex', '-1');
    expect(panggil('GET', '/hris/kelola/roster/riwayat')).toHaveLength(0);

    jadwal.focus();
    fireEvent.keyDown(jadwal, { key: 'ArrowRight' });
    expect(rekap).toHaveFocus();
    expect(rekap).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(rekap, { key: 'End' });
    expect(riwayat).toHaveFocus();
    expect(riwayat).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(panggil('GET', '/hris/kelola/roster/riwayat')).toHaveLength(1));

    fireEvent.keyDown(riwayat, { key: 'Home' });
    expect(ringkasan).toHaveFocus();
    expect(ringkasan).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(ringkasan, { key: 'ArrowLeft' });
    expect(riwayat).toHaveFocus();
    expect(riwayat).toHaveAttribute('tabindex', '0');
    expect(ringkasan).toHaveAttribute('tabindex', '-1');
  });

  it('isi sel lalu simpan batch menampilkan peringatan', async () => {
    pasangMock({ isi: 1, hapus: 0, peringatan: ['Andi: 8 hari masuk beruntun tanpa libur (batas 6).'] });
    tampil(<Roster />);
    await bukaJadwal();
    // Request-owned cell keeps its note visible as-is.
    expect(await screen.findByText('Pengajuan disetujui')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Split 1/ }));
    // Block shifts take master hours: time fields lock.
    expect(screen.getByLabelText('Jam mulai (opsional)')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText('1 sel belum disimpan.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Catatan untuk HR (opsional)'), { target: { value: 'Penyesuaian akhir pekan' } });
    fireEvent.click((await screen.findAllByRole('button', { name: 'Simpan 1 perubahan' }))[0]!);
    await waitFor(() => expect(panggil('PUT', '/hris/roster')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('PUT', '/hris/roster')[0]?.[1]?.body ?? '{}'));
    expect(badan.isi).toEqual([{ u: 'u1', d: '2026-10-02', t: 'SPLIT1', m: '', s: '', n: '' }]);
    expect(badan.hapus).toEqual([]);
    expect(badan.catatan).toBe('Penyesuaian akhir pekan');
    expect(await screen.findByText('Tersimpan: 1 isi, 0 hapus.')).toBeTruthy();
    expect((await screen.findAllByText('Andi: 8 hari masuk beruntun tanpa libur (batas 6).')).length).toBeGreaterThan(0);
  });

  it('peringatan dengan nama kru dan tanggal membuka serta memfokuskan sel', async () => {
    pasangMock({ isi: 1, hapus: 0, peringatan: ['Andi kekurangan staf pada 2 Okt 2026.'] });
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Office/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Simpan 1 perubahan' }))[0]!);
    const warning = await screen.findByRole('button', { name: 'Andi kekurangan staf pada 2 Okt 2026.' });
    fireEvent.click(warning);
    await waitFor(() => expect(document.activeElement).toHaveAttribute('aria-label', expect.stringContaining('Andi 2026-10-02')));
  });

  it('pindah lewat pilihan target menstage satu aksi dan undo memulihkan sumber', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Budi 2026-10-01: Belum diatur, tidak terjadwal' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Office/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Budi 2026-10-01: Office' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pindah' }));
    fireEvent.click(screen.getByRole('button', { name: 'Budi 2026-10-02: Belum diatur, tidak terjadwal' }));
    expect(await screen.findByRole('button', { name: 'Budi 2026-10-02: Office' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Budi 2026-10-01: Belum diatur, tidak terjadwal' })).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('button', { name: /Urungkan/ }))[0]!);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Budi 2026-10-01: Office' })).toBeTruthy());
  });

  it('menolak target cuti dengan alasan tanpa staging', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Budi 2026-10-02: Belum diatur, tidak terjadwal' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Office/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Budi 2026-10-02: Office' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pindah' }));
    fireEvent.click(screen.getByRole('button', { name: 'Andi 2026-10-01: Cuti (Pengajuan disetujui)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('cuti · tidak bisa diisi');
    expect(screen.getByRole('button', { name: 'Budi 2026-10-02: Office' })).toBeTruthy();
  });

  it('editor tak menawarkan kode cuti tapi legenda menandainya via pengajuan', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    expect(await screen.findAllByText('via pengajuan')).toHaveLength(3);
    expect(await screen.findByText('Tidak ada selisih cuti tanpa pengajuan.')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Budi 2026-10-02: Belum diatur, tidak terjadwal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Isi sel' });
    expect(within(dialog).queryByRole('radio', { name: /CUTI/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: /IZIN/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: /LAIN/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: /Office/ })).toBeTruthy();
  });

  it('meminta konfirmasi sebelum menukar dua shift', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    for (const [nama, tanggal, kode] of [['Budi', '2026-10-01', 'OFFICE'], ['Andi', '2026-10-02', 'SPLIT1']]) {
      fireEvent.click(await screen.findByRole('button', { name: `${nama} ${tanggal}: Belum diatur, tidak terjadwal` }));
      fireEvent.click(await screen.findByRole('radio', { name: kode === 'OFFICE' ? /Office/ : /Split 1/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Budi 2026-10-01: Office' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tukar dengan…' }));
    fireEvent.click(screen.getByRole('button', { name: /Andi 2026-10-02: Split 1/ }));
    expect(await screen.findByRole('heading', { name: 'Tukar shift' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tukar' }));
    expect(await screen.findByRole('button', { name: /Budi 2026-10-01: Split 1/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Andi 2026-10-02: Office/ })).toBeTruthy();
  });

  it('mengunci tanggal yang sudah lewat untuk Kepala Divisi', async () => {
    pasangMock(undefined, true);
    tampil(<Roster />);
    const lewat = await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' });
    expect(lewat).toBeDisabled();
    expect(screen.getByText('Tanggal yang sudah lewat hanya bisa diubah HR.')).toBeTruthy();
    const hariIni = screen.getByRole('button', { name: 'Andi 2026-10-05: Belum diatur, tidak terjadwal' });
    expect(hariIni).not.toBeDisabled();
  });

  it('pager minggu menggeser kolom tampil', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    await waitFor(() => expect(screen.getByText('Andi')).toBeTruthy());
    expect(screen.getByText(/1\s+–\s+7 Okt/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Minggu berikutnya' }));
    expect(await screen.findByText(/8\s+–\s+10 Okt/)).toBeTruthy();
  });

  it('isi cepat menandai beberapa sel dan satu undo memulihkannya', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Isi cepat' }))[0]!);
    fireEvent.click(await screen.findByRole('button', { name: /SPLIT1 · Split 1/ }));
    for (const tanggal of ['2026-10-02', '2026-10-03', '2026-10-04']) {
      fireEvent.click(screen.getByRole('button', { name: `Andi ${tanggal}: Belum diatur, tidak terjadwal` }));
    }
    expect(await screen.findByText('3 sel belum disimpan.')).toBeTruthy();
    fireEvent.click((await screen.findAllByRole('button', { name: /Urungkan/ }))[0]!);
    await waitFor(() => expect(screen.queryByText('3 sel belum disimpan.')).toBeNull());
    expect(screen.getByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' })).toBeTruthy();
  });

  it('kosongkan membatalkan salah isi, melewati cuti, dan bisa diurungkan terpisah', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Isi cepat' }))[0]!);
    fireEvent.click(await screen.findByRole('button', { name: /SPLIT1 · Split 1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    expect(await screen.findByText('1 sel belum disimpan.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Kosongkan jadwal' }));
    fireEvent.click(screen.getByRole('button', { name: /^Andi 2026-10-02: Split 1 / }));
    expect(screen.getByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' })).toBeTruthy();
    expect(screen.queryByText('1 sel belum disimpan.')).toBeNull();
    const cuti = screen.getByRole('button', { name: /Andi 2026-10-01/ });
    expect(cuti).toBeDisabled();
    fireEvent.click(cuti);
    expect(screen.getByText('Pengajuan disetujui')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Urungkan' })[0]!);
    expect(await screen.findByRole('button', { name: /^Andi 2026-10-02: Split 1 / })).toBeTruthy();
    expect(panggil('PUT', '/hris/roster')).toHaveLength(0);
  });

  it('sapuan memperlihatkan pratinjau sebelum dilepas dan pointercancel membatalkannya', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Isi cepat' }))[0]!);
    const awal = screen.getByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' });
    const berikutnya = screen.getByRole('button', { name: 'Andi 2026-10-03: Belum diatur, tidak terjadwal' });
    const mulai = new Event('pointerdown', { bubbles: true, cancelable: true });
    Object.assign(mulai, { button: 0, pointerType: 'mouse' });
    fireEvent(awal, mulai);
    fireEvent.pointerOver(berikutnya);
    expect(screen.getByText('2 sel dipilih · Lepaskan untuk mengisi OFFICE')).toBeTruthy();
    expect(awal).toHaveAccessibleName(/dipilih untuk shift OFFICE/);
    expect(berikutnya).toHaveAccessibleName(/dipilih untuk shift OFFICE/);
    fireEvent.pointerCancel(window);
    expect(screen.queryByText(/sel dipilih/)).toBeNull();
    expect(awal).toHaveAccessibleName('Andi 2026-10-02: Belum diatur, tidak terjadwal');
    expect(screen.queryByText(/sel belum disimpan/)).toBeNull();
    expect(panggil('PUT', '/hris/roster')).toHaveLength(0);
  });

  it('duplikat bulan lalu menampilkan hitungan dan menerapkan isi', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Duplikat jadwal' }))[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Duplikat dari bulan lalu' }));
    expect(await screen.findByText(/Akan mengisi 1 sel/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan duplikat' }));
    expect(await screen.findByText('1 sel belum disimpan.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Andi 2026-10-02: Split 1/ })).toBeTruthy();
  });

  it('tab rekap menampilkan hitungan per shift', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    await waitFor(() => expect(screen.getByText('Andi')).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: 'Rekap' }));
    const tabel = await screen.findByRole('table');
    const sel = within(tabel).getAllByText('3');
    expect(sel).toHaveLength(2);
    expect(within(tabel).getByText('7')).toBeTruthy();
    expect(panggil('GET', '/hris/roster/rekap').every(([u]) => String(u).includes('page=1&per_page=20'))).toBe(true);
  });

  it('isian di halaman lain tetap ikut tersimpan dan terhitung di cakupan', async () => {
    const banyak = Array.from({ length: 21 }, (_, n) => ({ ...gridRespon.kru[0]!, user_id: `k${n + 1}`, nama: `Kru ${String(n + 1).padStart(2, '0')}` }));
    pasangMock();
    const dasar = global.fetch;
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/hris/roster?') && !init?.method?.includes('PUT') && !u.includes('bulan=2026-09')) return grid(u, { ...gridRespon, kru: banyak, sel: [] });
      return dasar(url, init);
    }) as never;
    tampil(<Roster />);
    await bukaJadwal();
    const isi = async (nama: string) => {
      const sel = (await screen.findAllByRole('button', { name: new RegExp(`^${nama} `) }))[0]!;
      fireEvent.click(sel);
      fireEvent.click(await screen.findByRole('radio', { name: /Office/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    };
    await isi('Kru 01');
    fireEvent.click(screen.getByRole('button', { name: 'Berikutnya' }));
    expect(await screen.findAllByRole('button', { name: /^Kru 21 / })).not.toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: /^Kru 01 / })).toHaveLength(0);
    await isi('Kru 21');
    fireEvent.click(screen.getAllByRole('button', { name: 'Simpan 2 perubahan' })[0]!);
    await waitFor(() => expect(panggil('PUT', '/hris/roster')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('PUT', '/hris/roster')[0]?.[1]?.body ?? '{}'));
    expect(badan.isi.map((s: { u: string }) => s.u).sort()).toEqual(['k1', 'k21']);
  }, 20_000);

  it('HR melihat persentase ringkasan dan dapat membuka grid Divisi', async () => {
    pasangMock();
    tampil(<Roster />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Ringkasan' }));
    expect(await screen.findByText('40% · 8/20 shift')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Buka roster' }));
    expect(await screen.findByText('Andi')).toBeTruthy();
  });

  it('Kepala Divisi mengonfirmasi sel kosong dan mengirim tanda selesai', async () => {
    pasangMock(undefined, true);
    tampil(<Roster />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tandai selesai' }));
    // The dialog repeats the warning in its title and body.
    expect((await screen.findAllByText(/Masih ada 12 sel kosong/)).length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Tetap tandai selesai' }));
    await waitFor(() => expect(panggil('POST', '/hris/kelola/roster/selesai')).toHaveLength(1));
  });

  it('aturan roster tersimpan dari Pengaturan', async () => {
    pasangMock();
    tampil(<AturanRoster />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    expect(await screen.findByLabelText('Maksimal hari masuk beruntun')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Maksimal hari masuk beruntun'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan aturan' }));
    await waitFor(() => expect(panggil('PUT', '/hris/roster/aturan')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('PUT', '/hris/roster/aturan')[0]?.[1]?.body ?? '{}'));
    expect(badan).toEqual({ maksBeruntun: 5, jedaMin: 10 });
    expect(await screen.findByText('Aturan roster tersimpan.')).toBeTruthy();
  });
});

// Plan 018 Step 1: characterization pins. These lock current tab behavior
// (ringkasan default, grid, rekap, aktivitas, editor batal/validasi, catatan
// HR) before the Roster.tsx split; the split must keep them green.
describe('Roster karakterisasi tab', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('HR mendarat di ringkasan dengan tenggat dan status divisi', async () => {
    pasangMock();
    tampil(<Roster />);
    expect(await screen.findByRole('heading', { name: /Kelengkapan/ })).toBeTruthy();
    expect(await screen.findByText(/Tenggat/)).toBeTruthy();
    expect(await screen.findByText(/divisi belum selesai/)).toBeTruthy();
    expect(await screen.findByRole('progressbar', { name: 'Kelengkapan Dapur' })).toBeTruthy();
    expect(screen.getByText('40% · 8/20 shift')).toBeTruthy();
  });

  it('editor batal menutup tanpa menstage sel', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Isi sel' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tutup editor' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Isi sel' })).toBeNull());
    expect(screen.queryByText(/belum disimpan/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' })).toBeTruthy();
  });

  it('editor menolak simpan tanpa shift', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Isi sel' });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Simpan$/ }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Pilih shift.');
    expect(screen.queryByText(/belum disimpan/)).toBeNull();
  });

  it('kosongkan sel kosong tidak menstage perubahan', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Isi sel' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kosongkan' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Isi sel' })).toBeNull());
    expect(screen.queryByText(/belum disimpan/)).toBeNull();
  });

  it('aktivitas terbaru kosong menampilkan tautan riwayat', async () => {
    pasangMock();
    tampil(<Roster />);
    await bukaJadwal();
    expect(await screen.findByRole('heading', { name: 'Aktivitas terbaru' })).toBeTruthy();
    expect(await screen.findByText('Belum ada simpanan pada bulan ini.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Lihat semua aktivitas' }).getAttribute('href')).toBe('/kelola/roster/aktivitas');
  });

  it('tab riwayat menampilkan status kosong', async () => {
    pasangMock();
    const dasar = global.fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>;
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/hris/kelola/roster/riwayat')) {
        return new Response(JSON.stringify({ data: { event: [], menunggu_hr: [] }, meta: { total: 0, page: 1, per_page: 20 } }));
      }
      return dasar(url, init);
    }) as never;
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(screen.getByRole('tab', { name: 'Riwayat' }));
    expect(await screen.findByText('Belum ada perubahan roster yang tercatat.')).toBeTruthy();
  });

  it('tab rekap kosong menampilkan status', async () => {
    pasangMock();
    const dasar = global.fetch as unknown as (url: string, init?: RequestInit) => Promise<Response>;
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/hris/roster/rekap')) return halamanPalsu(String(url), [], {}, (kru) => ({ bulan: '2026-10', divisi: 'DAPUR', shift: [shiftOffice, shiftSplit, shiftOff], kru }));
      return dasar(url, init);
    }) as never;
    tampil(<Roster />);
    await bukaJadwal();
    await waitFor(() => expect(screen.getByText('Andi')).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: 'Rekap' }));
    expect(await screen.findByText('Belum ada rekap bulan ini.')).toBeTruthy();
  });

  it('simpan tanpa catatan tidak mengirim field catatan', async () => {
    pasangMock({ isi: 1, hapus: 0, peringatan: [] });
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Isi sel' });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Office/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Simpan$/ }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Simpan 1 perubahan' }))[0]!);
    await waitFor(() => expect(panggil('PUT', '/hris/roster')).toHaveLength(1));
    const badan = JSON.parse(String(panggil('PUT', '/hris/roster')[0]?.[1]?.body ?? '{}'));
    expect('catatan' in badan).toBe(false);
  });

  it('catatan HR terkirim lalu kolomnya hilang setelah simpan', async () => {
    pasangMock({ isi: 1, hapus: 0, peringatan: [] });
    tampil(<Roster />);
    await bukaJadwal();
    fireEvent.click(await screen.findByRole('button', { name: 'Andi 2026-10-02: Belum diatur, tidak terjadwal' }));
    const dialog = await screen.findByRole('dialog', { name: 'Isi sel' });
    fireEvent.click(await within(dialog).findByRole('radio', { name: /Office/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Simpan$/ }));
    fireEvent.change(screen.getByLabelText('Catatan untuk HR (opsional)'), { target: { value: 'Penyesuaian' } });
    fireEvent.click((await screen.findAllByRole('button', { name: 'Simpan 1 perubahan' }))[0]!);
    await screen.findByText('Tersimpan: 1 isi, 0 hapus.');
    expect(screen.queryByLabelText('Catatan untuk HR (opsional)')).toBeNull();
  });
});
