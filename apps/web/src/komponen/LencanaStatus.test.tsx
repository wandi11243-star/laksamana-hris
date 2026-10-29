import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LencanaStatus } from './LencanaStatus';

describe('LencanaStatus', () => {
  afterEach(cleanup);

  it('menyebut tahap Kepala Divisi khusus pengajuan dan menjaga label MENUNGGU lain', () => {
    render(
      <>
        <LencanaStatus status="MENUNGGU" />
        <LencanaStatus status="MENUNGGU" konteks="pengajuan" />
        <LencanaStatus status="MENUNGGU_HRD" konteks="pengajuan" />
      </>,
    );
    expect(screen.getByText('Menunggu')).toBeTruthy();
    expect(screen.getByText('Menunggu Kepala Divisi')).toBeTruthy();
    expect(screen.getByText('Menunggu HR')).toBeTruthy();
  });
});
