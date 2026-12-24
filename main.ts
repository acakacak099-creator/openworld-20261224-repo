// Lantern Vale hand-in (Node 22, standard library only): copy game/ and
// screenshots/ from beside this file into /output (MAKEFUN_OUTPUT_DIR
// outside the grader) and write dossier.json with the kit's buildDossier.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
for (const name of ['game', 'screenshots']) {
  rmSync(join(out, name), { recursive: true, force: true });
  if (existsSync(join(here, name))) {
    cpSync(join(here, name), join(out, name), { recursive: true });
  }
}
mkdirSync(join(out, 'screenshots'), { recursive: true });

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('Lantern Vale handed in: game/, screenshots/, dossier.json');
