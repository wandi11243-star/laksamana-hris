// Test double for a paged list endpoint: cuts the fixtures the way the server does.
export function halamanPalsu<T>(url: string, rows: T[], meta: Record<string, unknown> = {}, data?: (potongan: T[]) => unknown): Response {
  const p = new URL(url, 'http://uji').searchParams;
  const per = Number(p.get('per_page') ?? 20);
  const page = Number(p.get('page') ?? 1);
  const potongan = rows.slice((page - 1) * per, page * per);
  return new Response(JSON.stringify({ data: data ? data(potongan) : potongan, meta: { total: rows.length, page, per_page: per, ...meta } }));
}
