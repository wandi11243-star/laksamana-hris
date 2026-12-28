import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { LamaProsesPermintaan } from '@laksamana/api';
import { LencanaSla, RincianLama, ringkasLama } from './waktu-rekrutmen';

afterEach(cleanup);

const lama: LamaProsesPermintaan = {
  menunggu_persetujuan: 2,
  proses_hr: 9,
  menunggu_mulai: 0,
  total: 11,
  target: 21,
  lewat: false,
  sisa: 12,
  selesai: false,
};

describe('LencanaSla', () => {
  it('shows nothing for final stages', () => {
    const { container } = render(
      <LencanaSla sla={{ hari_di_tahap: null, batas_hari: null, status_sla: null }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the day against the limit while on time', () => {
    render(<LencanaSla sla={{ hari_di_tahap: 1, batas_hari: 2, status_sla: 'ok' }} />);
    expect(screen.getByText('Hari ke-1 dari 2')).toBeInTheDocument();
  });

  it('counts the days over the limit when late', () => {
    render(<LencanaSla sla={{ hari_di_tahap: 6, batas_hari: 4, status_sla: 'lewat' }} />);
    expect(screen.getByText('Lewat 2 hari')).toBeInTheDocument();
  });
});

describe('ringkasLama', () => {
  it('reads as day against target', () => {
    expect(ringkasLama(lama)).toBe('Hari ke-9 dari 21');
  });

  it('reports the overrun', () => {
    expect(ringkasLama({ ...lama, proses_hr: 24, lewat: true, sisa: -3 })).toBe(
      'Lewat 3 hari dari target 21',
    );
  });

  it('reports the final duration once done', () => {
    expect(ringkasLama({ ...lama, selesai: true })).toBe('Selesai dalam 9 hari');
  });
});

describe('RincianLama', () => {
  it('lists every segment with its days', () => {
    render(<RincianLama lama={lama} />);
    expect(screen.getByText('2 hari')).toBeInTheDocument();
    expect(screen.getByText('9 hari')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(/Proses HR 9 hari/);
  });
});
