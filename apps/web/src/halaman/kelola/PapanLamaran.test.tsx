import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LamaranBaris, TahapLamaran } from '@laksamana/api';
import { alasanTakBisaPindah, inisial, PapanLamaran, type TahapPapan } from './PapanLamaran';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/api', () => ({ klien: { halaman: vi.fn() } }));

const dasar: LamaranBaris = {
  id: 'l1',
  kandidat_id: 'k1',
  nama: 'Gita Contoh',
  lowongan_id: 'low',
  posisi: 'Barista',
  divisi: '1',
  divisi_nama: 'Bar',
  jenis_kerja: 'KARYAWAN',
  tahap: 'BARU',
  sumber: 'WA',
  ada_cv: false,
  dibuat: 1,
  berubah: 3,
  aksi: 'SARING',
  hari_di_tahap: 1,
  batas_hari: 1,
  status_sla: 'batas',
};

function kolom(per: Partial<Record<TahapLamaran, LamaranBaris[]>>) {
  mocks.useQueryAman.mockImplementation((key: string[]) => {
    const rows = per[key[2] as TahapLamaran] ?? [];
    return {
      data: { data: rows, meta: { total: rows.length, halaman: 1, ringkasan: {} } },
      isPending: false,
      isError: false,
    };
  });
}

function tampil(props: Partial<Parameters<typeof PapanLamaran>[0]> = {}) {
  const aksi = vi.fn();
  render(
    <MemoryRouter>
      <PapanLamaran
        lowonganId=""
        batasHari={{ BARU: 1, DISARING: 2, INTERVIEW: 4, DITAWARI: 3 }}
        sibuk={null}
        aksi={aksi}
        pindah={vi.fn()}
        buka={vi.fn()}
        pesan={vi.fn()}
        tahapAktif={'BARU' as TahapPapan}
        gantiTahap={vi.fn()}
        {...props}
      />
    </MemoryRouter>,
  );
  return { aksi };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('alasanTakBisaPindah', () => {
  const di = (tahap: TahapLamaran) => ({ nama: 'Gita', tahap });

  it('allows any later stage, also when an interview is already scheduled', () => {
    expect(alasanTakBisaPindah(di('BARU'), 'DISARING')).toBeNull();
    expect(alasanTakBisaPindah(di('BARU'), 'DITAWARI')).toBeNull();
    expect(alasanTakBisaPindah(di('INTERVIEW'), 'DITAWARI')).toBeNull();
    expect(alasanTakBisaPindah(di('DITAWARI'), 'DITERIMA')).toBeNull();
  });

  it('lets a screened candidate go back to new', () => {
    expect(alasanTakBisaPindah(di('DISARING'), 'BARU')).toBeNull();
    expect(alasanTakBisaPindah(di('INTERVIEW'), 'DISARING')).toMatch(/hanya bisa maju/);
  });

  it('refuses going back and moving a finished application', () => {
    expect(alasanTakBisaPindah(di('INTERVIEW'), 'BARU')).toMatch(/hanya bisa maju/);
    expect(alasanTakBisaPindah(di('DISARING'), 'DISARING')).toMatch(/hanya bisa maju/);
    expect(alasanTakBisaPindah(di('DITERIMA'), 'DITAWARI')).toMatch(/sudah selesai/);
    expect(alasanTakBisaPindah(di('DITOLAK'), 'DITERIMA')).toMatch(/sudah selesai/);
  });
});

describe('inisial', () => {
  it('uses first and last word, or two letters of a single word', () => {
    expect(inisial('Gita Contoh')).toBe('GC');
    expect(inisial('Nadia Putri Rahma')).toBe('NR');
    expect(inisial('Budi')).toBe('BU');
    expect(inisial('  ')).toBe('?');
  });
});

describe('PapanLamaran', () => {
  it('draws one column per stage with its count and day limit', () => {
    kolom({ BARU: [dasar], INTERVIEW: [{ ...dasar, id: 'l2', tahap: 'INTERVIEW', aksi: 'LIHAT_JADWAL' }] });
    tampil();
    for (const nama of ['Baru', 'Disaring', 'Wawancara', 'Ditawari', 'Diterima']) {
      expect(screen.getByRole('region', { name: nama })).toBeInTheDocument();
    }
    expect(screen.getByText('batas 4 hari')).toBeInTheDocument();
    expect(screen.getAllByText('Belum ada kandidat')).toHaveLength(3);
  });

  it('shows the day count and runs the card step from its button', () => {
    kolom({ BARU: [dasar] });
    const { aksi } = tampil();
    expect(screen.getByText('Hari ke-1 dari 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Saring/ }));
    expect(aksi).toHaveBeenCalledWith(dasar);
  });

  it('links the name to the application detail', () => {
    kolom({ BARU: [dasar] });
    tampil();
    expect(screen.getByRole('link', { name: 'Gita Contoh' })).toHaveAttribute(
      'href',
      '/kelola/rekrutmen/lamaran/l1',
    );
  });

  it('shows the interview time on the card', () => {
    kolom({
      INTERVIEW: [
        {
          ...dasar,
          id: 'l2',
          tahap: 'INTERVIEW',
          aksi: 'LIHAT_JADWAL',
          jadwal_berikut: { id: 'w', mulai_at: Date.UTC(2026, 11, 22, 8, 20), jenis: 'WAWANCARA', status: 'TERJADWAL' },
        },
      ],
    });
    tampil();
    expect(screen.getByText(/22 Des/)).toBeInTheDocument();
  });

  it('lets the select pick the stage shown on small screens', () => {
    kolom({});
    const gantiTahap = vi.fn();
    tampil({ gantiTahap });
    fireEvent.change(screen.getByRole('combobox', { name: 'Pilih tahap' }), {
      target: { value: 'DITAWARI' },
    });
    expect(gantiTahap).toHaveBeenCalledWith('DITAWARI');
  });

  it('points to the table when a column holds more than one page', () => {
    mocks.useQueryAman.mockImplementation((key: string[]) => ({
      data: { data: key[2] === 'BARU' ? [dasar] : [], meta: { total: key[2] === 'BARU' ? 45 : 0, halaman: 1, ringkasan: {} } },
      isPending: false,
      isError: false,
    }));
    tampil();
    expect(screen.getByRole('link', { name: /Menampilkan 30 dari 45/ })).toHaveAttribute(
      'href',
      '/kelola/rekrutmen/lamaran?tampil=tabel&tahap=BARU',
    );
  });
});
