import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import { CaretDown, CaretRight, ChatCircle } from '@phosphor-icons/react';
import type { DwAjuan, DwOverview } from '@laksamana/api';
import { Button } from '@/komponen/ui/button';
import { cn } from '@/lib/utils';
import {
  biayaSatuOrangDw, bolehKonfirmasiDw, durasiJamDw, labelDivisiDw, labelSumberHadir, namaDw, pesanWaDw, rupiahDw, tautanWa, type HariDw,
} from '../../../lib/dw';
import { hariIniWib, labelTanggalPanjang } from '../../../lib/tanggal-wib';
import { tintDivisi } from '../organisasi/warna';
import { HadirDwLencana, StatusDw, SumberHadirDw } from './lencana';
import { MenuAksi, type AksiMenu } from './MenuAksi';

// Dense assignment table, grouped by date and then by the request each row
// fills. Phones keep a one-line row (name, division chip, hours, H/T/A); the
// rest moves to the expandable detail row and the ⋯ menu.

const HTA = [['HADIR', 'H', 'Hadir', 'bg-teal-light text-moss-dark'], ['TELAT', 'T', 'Telat', 'bg-surface-yellow text-yellow-dark'], ['ALFA', 'A', 'Tidak hadir', 'bg-coral-light text-coral-dark']] as const;

export function ChipDivisiDw({ divisi }: { divisi: string }) {
  return <span className={cn('inline-block max-w-full truncate rounded-md px-2 py-0.5 text-xs font-medium text-ink', tintDivisi(divisi))}>{labelDivisiDw(divisi)}</span>;
}

/** Inline Hadir / Telat / Alfa: one tap writes it, tapping the lit one clears it. */
function PilHadir({ a, nama, aktif, kirim }: { a: DwAjuan; nama: string; aktif: boolean; kirim: (nilai: string) => void }) {
  return (
    <span role="group" aria-label={`Kehadiran ${nama}`} className="inline-flex gap-1">
      {HTA.map(([nilai, huruf, label, warna]) => (
        <button
          key={nilai}
          type="button"
          disabled={!aktif}
          aria-pressed={a.hadir === nilai}
          aria-label={`${label}, ${nama}`}
          onClick={() => kirim(a.hadir === nilai ? '' : nilai)}
          className={cn(
            'baris-tekan grid size-10 place-items-center rounded-lg border text-xs font-semibold md:size-9 outline-none focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed',
            a.hadir === nilai ? `border-transparent ${warna}` : 'border-hairline bg-canvas text-steel enabled:hover:bg-surface',
          )}
        >
          {huruf}
        </button>
      ))}
    </span>
  );
}

export function TabelPenugasan({
  hari, data, sibuk, putus, tolak, setHadir, bukaShift, isiAbsen,
}: {
  hari: HariDw[];
  data: DwOverview;
  sibuk: string;
  /** Approve or send back to the queue (HRD). */
  putus: (a: DwAjuan, status: 'DISETUJUI' | 'MENUNGGU') => void;
  tolak: (a: DwAjuan) => void;
  setHadir: (a: DwAjuan, nilai: string) => void;
  bukaShift: (mode: 'hadir' | 'ganti', a: DwAjuan) => void;
  /** Enter the missed punches of an existing shift; omitted when the caller may not. */
  isiAbsen?: (a: DwAjuan) => void;
}) {
  const [terbuka, setTerbuka] = useState<Set<string>>(new Set());
  const { peran, pekerja, setting } = data;
  const hrd = peran.hrd === 1;
  const sentuh = (id: string) => setTerbuka((s) => {
    const g = new Set(s);
    if (g.has(id)) g.delete(id);
    else g.add(id);
    return g;
  });
  let no = 0;

  return (
    <div className="rounded-panel border border-hairline-soft bg-canvas shadow-panel">
      <table className="w-full border-collapse text-sm text-ink max-md:block">
        <thead className="text-left max-md:hidden">
          <tr className="border-b border-hairline">
            <th scope="col" className="hidden w-10 px-3 py-2 text-xs font-medium text-steel md:table-cell">No</th>
            <th scope="col" className="px-3 py-2 text-xs font-medium text-steel">Daily Worker</th>
            <th scope="col" className="w-24 px-2 py-2 text-xs font-medium text-steel md:w-auto">Divisi</th>
            <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Posisi</th>
            <th scope="col" className="w-16 px-2 py-2 text-xs font-medium text-steel md:w-auto">Jam</th>
            <th scope="col" className="hidden px-3 py-2 text-xs font-medium text-steel md:table-cell">Status</th>
            <th scope="col" className="w-[7.5rem] px-2 py-2 text-xs font-medium text-steel md:w-auto">Kehadiran</th>
            <th scope="col" className="hidden w-10 px-1 py-2 text-xs font-medium text-steel md:table-cell"><span className="sr-only">WhatsApp</span></th>
            {hrd && <th scope="col" className="hidden px-3 py-2 text-right text-xs font-medium text-steel md:table-cell">Biaya</th>}
            <th scope="col" className="w-10 px-1 py-2"><span className="sr-only">Aksi</span></th>
          </tr>
        </thead>
        {hari.map((h) => (
          <tbody key={h.tgl} className="max-md:block">
            <tr className="max-md:block">
              <th
                scope="colgroup"
                colSpan={hrd ? 10 : 9}
                className="sticky top-0 z-10 border-b border-hairline bg-surface px-3 py-1.5 text-left text-xs font-semibold text-ink max-md:block"
              >
                {labelTanggalPanjang(h.tgl)}
              </th>
            </tr>
            {h.kelompok.map((k) => (
              <Fragment key={k.kunci}>
                <tr className="max-md:block">
                  <td colSpan={hrd ? 10 : 9} className="border-b border-hairline-soft bg-surface-yellow/40 px-3 py-1 text-xs font-medium text-slate max-md:block">{k.judul}</td>
                </tr>
                {k.rows.map((a) => {
                  no += 1;
                  const orang = pekerja.find((p) => p.id === a.dwId);
                  const nama = namaDw(pekerja, a.dwId);
                  const boleh = bolehKonfirmasiDw(a, peran);
                  const wa = peran.lihat === 1 && a.status === 'DISETUJUI' ? tautanWa(orang?.hp) : '';
                  const buka = terbuka.has(a.id);
                  const menu: AksiMenu[] = [
                    { id: 'detail', label: buka ? 'Tutup detail' : 'Detail', aksi: () => sentuh(a.id) },
                    ...(isiAbsen && a.status === 'DISETUJUI' && !a.absen?.masuk && a.tgl <= hariIniWib() ? [{ id: 'absen', label: 'Isi absen', aksi: () => isiAbsen(a) }] : []),
                    ...(boleh ? [
                      { id: 'hadir', label: 'Kehadiran dan catatan', aksi: () => bukaShift('hadir', a) },
                      { id: 'ganti', label: 'Ganti orang', aksi: () => bukaShift('ganti', a) },
                    ] : []),
                    ...(wa !== '' ? [{ id: 'wa', label: 'WhatsApp', aksi: () => window.open(`${wa}?text=${encodeURIComponent(pesanWaDw(nama, a))}`, '_blank', 'noopener,noreferrer') }] : []),
                    ...(hrd && (a.status === 'DISETUJUI' || a.status === 'DITOLAK') ? [{ id: 'antre', label: 'Kembalikan ke antrean', aksi: () => putus(a, 'MENUNGGU') }] : []),
                  ];
                  return (
                    <Fragment key={a.id}>
                      <tr className={cn('border-b border-hairline-soft max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_auto_auto] max-md:items-center max-md:gap-x-2 max-md:gap-y-0.5 max-md:px-3 max-md:py-1.5', a.status === 'DITOLAK' || a.status === 'BATAL' ? 'text-steel' : '')}>
                        <td className="hidden px-3 py-1.5 text-steel md:table-cell">{no}</td>
                        <td className="min-w-0 px-3 py-1.5 max-md:col-start-1 max-md:row-start-1 max-md:p-0">
                          <button type="button" aria-expanded={buka} aria-label={`Detail ${nama}`} onClick={() => sentuh(a.id)} className="flex min-h-9 w-full min-w-0 items-center gap-1 text-left">
                            {buka ? <CaretDown size={14} aria-hidden className="shrink-0 text-steel" /> : <CaretRight size={14} aria-hidden className="shrink-0 text-steel" />}
                            {orang ? (
                              <Link to={`/kelola/karyawan/dw/${orang.id}`} onClick={(e) => e.stopPropagation()} className="truncate font-medium text-ink hover:underline">{nama}</Link>
                            ) : (
                              <span className="truncate font-medium">{nama}</span>
                            )}
                          </button>
                        </td>
                        <td className="px-2 py-1.5 max-md:col-start-2 max-md:row-start-1 max-md:p-0"><ChipDivisiDw divisi={a.divisi} /></td>
                        <td className="hidden px-3 py-1.5 md:table-cell">{a.posisi || <span className="text-steel">–</span>}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-sm max-md:col-start-1 max-md:row-start-2 max-md:p-0">
                          {a.m}–{a.s}<span className="hidden text-steel md:inline"> · {durasiJamDw(a.m, a.s)} jam</span>
                        </td>
                        <td className="px-3 py-1.5 max-md:col-span-2 max-md:col-start-3 max-md:row-start-1 max-md:justify-self-end max-md:p-0"><StatusDw status={a.status} /></td>
                        <td className="px-2 py-1.5 max-md:col-start-2 max-md:row-start-2 max-md:p-0">
                          {a.status === 'DISETUJUI' ? (
                            <span className="inline-flex items-center gap-2">
                              <PilHadir a={a} nama={nama} aktif={(boleh || peran.ubahAbsen === 1) && sibuk !== a.id} kirim={(v) => setHadir(a, v)} />
                              <span className="hidden whitespace-nowrap text-[12.5px] text-steel md:inline">
                                {labelSumberHadir(a.hadir_sumber)}
                                {a.absen?.lupa_pulang ? ' · lupa pulang' : ''}
                              </span>
                            </span>
                          ) : a.status === 'MENUNGGU' && hrd ? (
                            <span className="inline-flex gap-1">
                              <Button size="sm" className="min-h-10 px-3 md:min-h-9" disabled={sibuk === a.id} onClick={() => putus(a, 'DISETUJUI')}>Setujui</Button>
                              <Button size="sm" variant="outline" className="min-h-10 px-3 md:min-h-9" onClick={() => tolak(a)}>Tolak</Button>
                            </span>
                          ) : null}
                        </td>
                        <td className="px-1 py-1.5 max-md:col-start-3 max-md:row-start-2 max-md:p-0">
                          {wa !== '' && (
                            <a
                              href={`${wa}?text=${encodeURIComponent(pesanWaDw(nama, a))}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`WhatsApp ${nama}`}
                              className="grid size-10 place-items-center rounded-lg text-moss-dark hover:bg-surface md:size-9"
                            >
                              <ChatCircle size={20} aria-hidden />
                            </a>
                          )}
                        </td>
                        {hrd && <td className="hidden whitespace-nowrap px-3 py-1.5 text-right md:table-cell">{a.status === 'DITOLAK' || a.status === 'BATAL' || a.hadir === 'ALFA' ? <span className="text-steel">–</span> : rupiahDw(biayaSatuOrangDw(setting, a.posisi, a.m, a.s))}</td>}
                        <td className="px-1 py-1.5 max-md:col-start-4 max-md:row-start-2 max-md:p-0">
                          <MenuAksi label={`Aksi ${nama}`} item={[...menu, ...(hrd && a.status === 'MENUNGGU' ? [{ id: 'tolak', label: 'Tolak', bahaya: true, aksi: () => tolak(a) }] : [])]} />
                        </td>
                      </tr>
                      {buka && (
                        <tr className="border-b border-hairline-soft bg-surface/60 max-md:block">
                          <td colSpan={hrd ? 10 : 9} className="px-3 py-2 max-md:block">
                            <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                              <div className="flex gap-2"><dt className="text-steel">Status</dt><dd><StatusDw status={a.status} /></dd></div>
                              <div className="flex gap-2"><dt className="text-steel">Posisi</dt><dd>{a.posisi || '–'}</dd></div>
                              {a.status === 'DISETUJUI' && <div className="flex gap-2"><dt className="text-steel">Kehadiran</dt><dd className="flex flex-col gap-1"><HadirDwLencana hadir={a.hadir} /><SumberHadirDw a={a} /></dd></div>}
                              {hrd && <div className="flex gap-2 md:hidden"><dt className="text-steel">Biaya</dt><dd>{a.status === 'DITOLAK' || a.status === 'BATAL' || a.hadir === 'ALFA' ? <span className="text-steel">–</span> : rupiahDw(biayaSatuOrangDw(setting, a.posisi, a.m, a.s))}</dd></div>}
                              <div className="flex gap-2"><dt className="text-steel">Diajukan oleh</dt><dd>{a.dibuatOleh}</dd></div>
                              {a.catatan !== '' && <div className="flex gap-2"><dt className="text-steel">Keterangan</dt><dd>{a.catatan}</dd></div>}
                              {a.putusNota !== '' && <div className="flex gap-2"><dt className="text-steel">Catatan HRD</dt><dd>{a.putusNota}</dd></div>}
                              {a.hadirNota !== '' && <div className="flex gap-2"><dt className="text-steel">Catatan kehadiran</dt><dd>{a.hadirNota}</dd></div>}
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
