# DESIGN — HRIS (adaptasi Miro)

Referensi Miro penuh: [`DESIGN-miro-referensi.md`](DESIGN-miro-referensi.md)
(`version: alpha`, analisis miro.com). Keputusan owner Okt 2026
(detail di `apps/web/src/gaya/token.css`):

- Miro penuh: brand canary, CTA pil hitam, kartu fitur pastel, ikon Phosphor.
- R-11: semua tombol pil (`rounded-full`), tanpa kecuali.
- R-25: pil status = teks gelap di atas tint pastel (lolos AA);
  `badge-success` putih-di-hijau referensi tidak dipakai untuk teks.
- Font: Roobert PRO komersial (tanpa CDN legal) → fallback Noto Sans
  dari Google Fonts; batas offline tercatat di `token.css`.
- `muted` referensi diganti `pudar` (shadcn/ui memakai `muted`
  untuk surface); `input` = stone, `destructive` = teks coral-dark
  outline (WCAG 1.4.11, 3:1 tepi kontrol).
