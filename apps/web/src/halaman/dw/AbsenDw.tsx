import { Clock } from '@phosphor-icons/react';
import { Card } from '@/komponen/ui/card';

// Phase 1 of DW attendance: the screen exists, punching does not. The server
// refuses a DW punch with "Absen DW belum aktif" until phase 2.
export function AbsenDw() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[22px] font-medium tracking-tight text-ink">Absen</h1>
      <Card role="status" variant="kuning" className="flex flex-col gap-2">
        <Clock size={28} weight="duotone" aria-hidden />
        <p className="text-lg font-semibold text-ink">Absen DW segera aktif</p>
        <p className="text-sm text-ink">
          Untuk sementara belum perlu absen lewat aplikasi. Cek jadwal shiftmu di tab Jadwal shift saya, dan lengkapi pendaftaran wajah di tab Profil.
        </p>
      </Card>
    </div>
  );
}
