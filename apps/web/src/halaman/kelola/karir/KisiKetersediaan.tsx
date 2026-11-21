const HARI = [
  ['SEN', 'Senin'], ['SEL', 'Selasa'], ['RAB', 'Rabu'], ['KAM', 'Kamis'],
  ['JUM', 'Jumat'], ['SAB', 'Sabtu'], ['MIN', 'Minggu'],
] as const;
const SHIFT = [['PAGI', 'Pagi'], ['SORE', 'Sore'], ['MALAM', 'Malam']] as const;

export function KisiKetersediaan({ slot }: { slot?: string[] | null }) {
  const terpilih = new Set(slot ?? []);
  return (
    <table aria-label="Ketersediaan pekerja harian" className="w-full max-w-md table-fixed text-center text-sm">
      <thead>
        <tr>
          <th scope="col" className="w-1/4 py-1 text-left text-xs font-medium text-steel">Hari</th>
          {SHIFT.map(([, nama]) => <th scope="col" key={nama} className="py-1 text-xs font-medium text-steel">{nama}</th>)}
        </tr>
      </thead>
      <tbody>
        {HARI.map(([kode, nama]) => (
          <tr key={kode}>
            <th scope="row" className="py-0.5 text-left text-sm font-normal text-ink">{nama}</th>
            {SHIFT.map(([shift, label]) => {
              const aktif = terpilih.has(`${kode}_${shift}`);
              return <td key={shift} aria-label={`${nama}, ${label.toLowerCase()}: ${aktif ? 'tersedia' : 'tidak tersedia'}`} className="px-0.5 py-0.5"><span className={`grid min-h-8 place-items-center rounded-md border ${aktif ? 'border-moss-dark bg-mint-light font-semibold text-ink' : 'border-hairline-soft text-steel'}`} aria-hidden="true">{aktif ? '✓' : '—'}</span></td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
