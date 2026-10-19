// Regenerates packages/api types from the backend openapi.json.
// Falls back to the checked-in manual stub (src/types.ts) when the backend
// file is missing or openapi-typescript is not installed.
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [
  process.env.OPENAPI_SRC,
  resolve(here, '../../../../laksamana-api/docs/api/openapi.json'),
  resolve(here, '../openapi/hris.json'),
].filter(Boolean);

const found = candidates.find((p) => existsSync(p));
if (!found) {
  console.log(
    '[gen:api] backend openapi.json belum ada. ' +
      'Pakai stub manual src/types.ts.',
  );
  process.exit(0);
}

try {
  const mod = await import('openapi-typescript');
  const openapiTS = mod.default ?? mod;
  const ast = await openapiTS(new URL(`file://${found}`));
  const { writeFileSync } = await import('node:fs');
  writeFileSync(resolve(here, '../src/generated.ts'), mod.astToString(ast));
  console.log(`[gen:api] generated from ${found}`);
} catch (err) {
  console.log(
    '[gen:api] openapi-typescript tidak tersedia (jalankan pnpm install dulu). ' +
      `Stub src/types.ts tetap dipakai. (${String(err).slice(0, 200)})`,
  );
}
