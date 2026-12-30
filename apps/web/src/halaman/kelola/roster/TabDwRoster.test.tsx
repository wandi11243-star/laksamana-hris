import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import type { DwAjuan, DwOverview, RekapRoster, RosterRingkasan } from '@laksamana/api';
import { TabRekap } from './TabRekap';
import { TabRingkasan } from './TabRingkasan';

const aj = (id: string, dwId: string, extra: Partial<DwAjuan> = {}): DwAjuan => ({
  id, dwId, tgl: '2099-01-05', m: '10:00', s: '18:00', divisi: 'bar', posisi: 'Bar Helper', catatan: '', status: 'DISETUJUI', dibuatAt: 1, dibuatOleh: '',
  hadir: '', hadirNota: '', hadirOleh: '', hadirAt: 0, putusAt: 0, putusOleh: '', putusNota: '', permintaanId: '', ...extra,
});
const dw = {
  setting: null,
  pekerja: [{ id: 'DW1', nama: 'Rina' }, { id: 'DW2', nama: 'Tono' }],
  permintaan: [],
  ajuan: [
    aj('1', 'DW1'), aj('2', 'DW1', { tgl: '2099-01-06', m: '16:00', s: '20:00' }), aj('3', 'DW2', { hadir: 'ALFA' }),
    aj('4', 'DW2', { status: 'MENUNGGU' }), aj('5', 'DW2', { status: 'MENUNGGU', tgl: '2099-02-01' }), aj('6', 'DW2', { divisi: 'kitchen' }),
  ],
  peran: { hrd: 1, head: 0, lihat: 1, admin: 0, nama: '', divisi: [] },
} as unknown as DwOverview;

const ringkasan = {
  bulan: '2099-01', mulai: '2099-01-01', tenggat: '2099-01-20', terkunci: false,
  divisi: [
    { divisi_id: '1', divisi: 'Bar', kode: 'bar', kepala: [], kru: 3, sel_wajib: 10, sel_terisi: 10, persen: 100, sel_kosong: 0, simpan_terakhir: null, selesai: null, peringatan: 0 },
    { divisi_id: '2', divisi: 'Office', kode: 'office', kepala: [], kru: 3, sel_wajib: 10, sel_terisi: 10, persen: 100, sel_kosong: 0, simpan_terakhir: null, selesai: null, peringatan: 0 },
  ],
} as RosterRingkasan;

function renderRingkasan(dwProp: DwOverview | null | undefined) {
  render(
    <MemoryRouter>
      <TabRingkasan
        bulan="2099-01" gantiBulan={() => {}} menunggu={false} gagal={false} data={ringkasan} hal={{ halaman: 1, per: 20, ubah: () => {}, ubahPer: () => {} }} total={1} belum={0} muatUlang={() => {}}
        dw={dwProp} bukaDivisi={() => {}} ubahSelesai={() => {}} mintaKonfirmasi={() => {}}
      />
    </MemoryRouter>,
  );
}

describe('Roster Ringkasan dan Rekap dengan DW', () => {
  afterEach(cleanup);

  it('kolom Pekerja harian per divisi: shift disetujui dan menunggu bulan itu saja', () => {
    renderRingkasan(dw);
    expect(screen.getByRole('columnheader', { name: 'Pekerja harian' })).toBeInTheDocument();
    const bar = screen.getByText('Bar').closest('tr') as HTMLElement;
    // Approved: AJ1, AJ2, AJ3 (absent still counts as a shift); waiting this month: AJ4 only.
    expect(within(bar).getByText('3 shift DW')).toBeInTheDocument();
    expect(within(bar).getByText('1 menunggu')).toBeInTheDocument();
    const office = screen.getByText('Office').closest('tr') as HTMLElement;
    expect(within(office).queryByText(/shift DW/)).toBeNull();
  });

  it('tanpa akses DW kolomnya tidak ada', () => {
    renderRingkasan(null);
    expect(screen.queryByRole('columnheader', { name: 'Pekerja harian' })).toBeNull();
    cleanup();
    renderRingkasan(undefined);
    expect(screen.queryByText(/shift DW/)).toBeNull();
  });

  it('Rekap: jam DW per divisi terpisah dari kru, tanpa yang tidak hadir', () => {
    const rekap = { bulan: '2099-01', divisi: 'bar', shift: [], kru: [{ user_id: 'u1', nama: 'Kru Bar', jabatan: null, per_shift: {}, hari_kerja: 3, hari_libur: 1, kosong: 0 }] } as unknown as RekapRoster;
    render(
      <MemoryRouter>
        <TabRekap menunggu={false} gagal={false} salah="" data={rekap} hal={{ halaman: 1, per: 20, ubah: () => {}, ubahPer: () => {} }} total={1} muatUlang={() => {}} dw={dw} divisiKunci={['bar', 'Bar']} bulan="2099-01" />
      </MemoryRouter>,
    );
    const bagian = screen.getByRole('region', { name: 'Jam DW' });
    // Rina: 8 + 4 hours in 2 shifts; Tono's only paid shift is none (ALFA is unpaid).
    expect(within(bagian).getByText(/Pekerja harian \(DW\) · 12 jam · 2 shift/)).toBeInTheDocument();
    const rina = within(bagian).getByRole('link', { name: 'Rina' }).closest('tr') as HTMLElement;
    expect(within(rina).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Rina', '2', '12']);
    expect(within(bagian).queryByText('Tono')).toBeNull();
    expect(screen.getByText('Kru Bar')).toBeInTheDocument();
  });

  it('Rekap tanpa akses DW tidak menampilkan bagian DW', () => {
    const rekap = { bulan: '2099-01', divisi: 'bar', shift: [], kru: [{ user_id: 'u1', nama: 'Kru Bar', jabatan: null, per_shift: {}, hari_kerja: 3, hari_libur: 1, kosong: 0 }] } as unknown as RekapRoster;
    render(<MemoryRouter><TabRekap menunggu={false} gagal={false} salah="" data={rekap} hal={{ halaman: 1, per: 20, ubah: () => {}, ubahPer: () => {} }} total={1} muatUlang={() => {}} dw={null} divisiKunci={['bar']} bulan="2099-01" /></MemoryRouter>);
    expect(screen.queryByRole('region', { name: 'Jam DW' })).toBeNull();
  });
});
