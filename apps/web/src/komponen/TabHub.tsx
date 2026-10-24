import { NavLink } from 'react-router';

// Barisan tab pil antar-halaman satu hub (mis. Karyawan | Struktur | Divisi
// | Jabatan): satu klik pindah sub-bagian tanpa kembali ke menu dulu.
// NavLink memberi status aktif nyata dari rute; gaya pil hitam mengikuti
// pola pill-tab DESIGN.md yang sudah dipakai komponen Tabs.
export function TabHub({ label, tab }: { label: string; tab: { ke: string; label: string; akhir?: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto pb-1">
      {tab.map((t) => (
        <NavLink
          key={t.ke}
          to={t.ke}
          end={t.akhir}
          className={({ isActive }) =>
            `flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium ${
              isActive
                ? 'border-primary bg-primary text-on-primary'
                : 'border-hairline bg-canvas text-steel'
            }`
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
