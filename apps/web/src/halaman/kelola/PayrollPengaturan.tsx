import { PengaturanGaji } from './pengaturan/PengaturanGaji';
import { PengaturanFinance } from './pengaturan/PengaturanFinance';

export { PengaturanFinance as BagianFinance };

// PayrollPengaturan delegates to the self-saving question cards in PengaturanGaji.
// The combined "Simpan pengaturan" button has been removed as each card now saves itself.
export function PayrollPengaturan() {
  return <PengaturanGaji />;
}

export default PayrollPengaturan;
