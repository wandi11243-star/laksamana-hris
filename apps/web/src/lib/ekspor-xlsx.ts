import * as XLSX from 'xlsx';

// Single XLSX export path for Kelola. Callers build row objects with their
// own mappers (which apply the plan-006 cell sanitizer) and pass finished
// [sheet name, rows] pairs here; filenames, sheet names, and legend wording
// stay owned by the caller so exports remain byte-identical.
export function eksporXlsx(namaBerkas: string, lembar: [nama: string, baris: object[]][]): void {
  const buku = XLSX.utils.book_new();
  for (const [nama, baris] of lembar) {
    XLSX.utils.book_append_sheet(buku, XLSX.utils.json_to_sheet(baris), nama);
  }
  XLSX.writeFile(buku, namaBerkas);
}
