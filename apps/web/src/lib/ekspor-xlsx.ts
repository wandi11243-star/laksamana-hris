// Single XLSX export path for Kelola. SheetJS stays out of the initial
// shell: the dynamic import splits it into its own chunk, loaded on the
// first export and cached by the module loader afterwards. Callers build
// row objects with their own mappers (which apply the plan-006 cell
// sanitizer) and pass finished [sheet name, rows] pairs here; filenames,
// sheet names, and legend wording stay owned by the caller so exports
// remain byte-identical.
export async function eksporXlsx(namaBerkas: string, lembar: [nama: string, baris: object[]][]): Promise<void> {
  const XLSX = await import('xlsx');
  const buku = XLSX.utils.book_new();
  for (const [nama, baris] of lembar) {
    XLSX.utils.book_append_sheet(buku, XLSX.utils.json_to_sheet(baris), nama);
  }
  XLSX.writeFile(buku, namaBerkas);
}
