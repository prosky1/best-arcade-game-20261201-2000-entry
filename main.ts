// GRAVWELL's hand-in program: a Node 22 script with no dependencies beyond the kit's vendored
// library. It stages game/ and screenshots/ beside this file into /output (or
// $MAKEFUN_OUTPUT_DIR), then writes /output/dossier.json with buildDossier, the judge's summary
// of the game. It only ever writes inside the output directory, and it clears what it stages so a
// second run writes the same bytes as the first.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { DossierError, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The gate's own caps: the dossier text cap, 4 screenshots of 256 KiB, 993 entries in game/,
// 48 MiB of game files and 1000-byte paths. main.ts refuses what the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Files and bytes under a directory, counted the way the gate counts them. */
function measure(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const stack = [''];
  while (stack.length > 0) {
    const relative = stack.pop()!;
    for (const entry of readdirSync(relative === '' ? dir : join(dir, relative), { withFileTypes: true })) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) {
        files += 1;
        bytes += statSync(join(dir, path)).size;
      }
    }
  }
  return { files, bytes };
}

/** Clear the staged copy and put the repository's own tree there. Returns what was staged. */
function stage(name: 'game' | 'screenshots'): { files: number; bytes: number } | null {
  const from = join(here, name);
  if (!existsSync(from)) {
    if (name === 'game') throw new Error('main.ts: game/ is missing beside main.ts');
    return null;
  }
  const to = join(output, name);
  if (resolve(to) === resolve(from)) throw new Error(`main.ts: ${name}/ would be copied onto itself`);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  return measure(to);
}

mkdirSync(output, { recursive: true });
const game = stage('game')!;
const screenshots = stage('screenshots');

try {
  const dossier = buildDossier(output, caps);
  writeFileSync(join(output, 'dossier.json'), dossier);
  const shots = screenshots === null ? 'no screenshots/' : `${screenshots.files} screenshots, ${screenshots.bytes} bytes`;
  console.log(`main.ts: staged ${game.files} game files (${game.bytes} bytes) and ${shots}`);
  console.log(`main.ts: wrote ${join(output, 'dossier.json')} (${Buffer.byteLength(dossier)} bytes)`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`main.ts: no dossier.json written: ${error.message}`);
  process.exitCode = 1;
}
