# laksamana-hris

For fixes or features in the web app, API client, face service, or shared face pipeline, read and apply the [shared change skill](.agents/skills/laksamana-hris-change/SKILL.md) before editing.

Frontend HRIS Laksamana Muda (pengganti Talenta). Bahasa UI: Indonesia.
Komentar kode: English.

- `apps/web`: satu PWA React (kru + Kelola). Lihat `apps/web/README.md`.
- `apps/wajah`: aplikasi wajah (punch); `apps/console`: konsol. CI membangun & menguji `wajah`.
- `packages/api`: klien fetch + tipe TS, generate dari
  `../laksamana-api/docs/api/openapi.json` via `pnpm gen:api`.

**Tanpa atribusi AI.** Jangan tambahkan `Co-Authored-By: Claude …` (atau trailer co-author AI lain) di commit, dan jangan tulis "Generated with Claude Code", 🤖, atau penyebutan Claude/AI lain di judul/isi PR, issue, maupun komentar review. Commit dan PR tampil sebagai karya developer.
