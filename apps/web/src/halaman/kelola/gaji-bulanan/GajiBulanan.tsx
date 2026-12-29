import { useSearchParams } from 'react-router';
import { PayrollRun } from '../PayrollRun';
import { RingkasanTahun } from './RingkasanTahun';

/** `?bulan=` opens one month; without it the screen lists the year. */
export function GajiBulanan() {
  const [cari] = useSearchParams();
  return cari.has('bulan') ? <PayrollRun /> : <RingkasanTahun />;
}
