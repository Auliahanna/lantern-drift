// Lantern Drift entry packager: copies game/ and screenshots/ into the
// output directory and writes dossier.json with the kit's buildDossier.
// The output directory may be a mount we do not own: empty its contents,
// never delete or recreate the directory itself.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(out, { recursive: true });
for (const name of readdirSync(out)) {
  rmSync(join(out, name), { recursive: true, force: true });
}
for (const dir of ['game', 'screenshots']) {
  const src = join(here, dir);
  if (!existsSync(src)) throw new Error('missing ' + dir + '/ next to main.ts');
  cpSync(src, join(out, dir), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
}));
console.log('Lantern Drift packaged into ' + out);
