import { Link } from 'react-router';
import { Button } from './ui/button';
import { Card } from './ui/card';

/** What a person sees on a page Kelola Akses closed for them. */
export function HalamanDitutup({ ke = '/profil', label = 'Buka profil' }: { ke?: string; label?: string }) {
  return (
    <Card className="mx-auto flex w-full max-w-xl flex-col items-start gap-3">
      <div role="alert">
        <p className="font-semibold text-ink">Halaman ini ditutup untuk akun Anda.</p>
        <p className="mt-1 text-sm text-slate">Minta superadmin membukanya di Kelola Akses.</p>
      </div>
      <Button asChild variant="outline">
        <Link to={ke}>{label}</Link>
      </Button>
    </Card>
  );
}
