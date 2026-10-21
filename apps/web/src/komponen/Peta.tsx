import { Component, Suspense, lazy, type ReactNode } from 'react';
import { Card } from '@/komponen/ui/card';

const PetaIsi = lazy(() => import('./PetaIsi'));

export interface TitikPeta {
  lat: number;
  lng: number;
  label?: string;
}

export interface LingkaranPeta {
  lat: number;
  lng: number;
  radius: number;
  label?: string;
}

export interface PosisiSaya {
  lat: number;
  lng: number;
  akurasi: number;
}

export interface PetaProps {
  saya?: PosisiSaya;
  titik?: TitikPeta[];
  lingkaran?: LingkaranPeta[];
  jepit?: { lat: number; lng: number } | null;
  onKetuk?: (lat: number, lng: number) => void;
  onGeserJepit?: (lat: number, lng: number) => void;
  kelasTinggi?: string;
  label?: string;
  /** Pulse ring on the "saya" marker while a fix is sought. */
  denyut?: boolean;
}

class BatasPeta extends Component<{ children: ReactNode }, { gagal: boolean }> {
  state = { gagal: false };

  static getDerivedStateFromError(): { gagal: boolean } {
    return { gagal: true };
  }

  render(): ReactNode {
    if (this.state.gagal) {
      return (
        <Card asChild>
          <p role="status" className="text-sm text-steel">Peta tidak bisa dimuat.</p>
        </Card>
      );
    }
    return this.props.children;
  }
}

// Lazy Leaflet map (P1): the library and its CSS stay out of the first
// bundle and only load when a map screen opens. Any load failure shows a
// plain note and never blocks the screen behind it (P3).
export function Peta(props: PetaProps) {
  return (
    <BatasPeta>
      <Suspense
        fallback={
          <Card asChild>
            <p role="status" className="text-sm text-steel">Memuat peta…</p>
          </Card>
        }
      >
        <PetaIsi {...props} />
      </Suspense>
    </BatasPeta>
  );
}
