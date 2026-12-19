// Senja Runway — entry point for the make.fun flight-game bounty.
//
// Everything playable lives as static files under game/: a sunset
// archipelago flown from a chase camera, written as plain ES modules
// (world data, renderer, aircraft, HUD, procedural audio, flight
// model) that runs offline in a desktop browser. This file does no
// gameplay at all — it is the courier that stages game/ plus
// screenshots/ into the output folder and asks the vendored make.fun
// library to write dossier.json there, so the judge receives exactly
// what this repository contains.
//
// Try it locally (Node 22+):  MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  cpSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs';
import {
  closeSync,
  lstatSync,
  openSync,
  readdirSync,
  readSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
} from './vendor/makefun-game.ts';
import {
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const shotsSource = join(here, 'screenshots');

// Stage the game tree and its screenshots exactly as authored.
mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(shotsSource)) {
  cpSync(shotsSource, join(outDir, 'screenshots'), { recursive: true });
}

// Scorer caps: 160 KiB of dossier text, up to 4 screenshots of
// 256 KiB each, and a game tree sized to leave room for
// screenshots/ and dossier.json under the 1000-entry output cap.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: {
    max: 4,
    max_bytes: 262144,
  },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierText = buildDossier(outDir, limits);
  writeFileSync(join(outDir, 'dossier.json'), dossierText);
} catch (failure) {
  if (!(failure instanceof DossierError)) throw failure;
  // buildDossier stops at the first refusal it meets; printing the
  // full list makes a local run show everything at once.
  console.error(describeRefusals(outDir, 'game', limits, failure));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Collects every refusal buildDossier would raise for `dir` under
 * `caps`, one per line, whereas buildDossier itself stops at the
 * first: either a cap (`dossier cap:`) naming the path over it and
 * the measured count or bytes, or another broken rule (`dossier:`).
 * `root` is the directory the kit hands in, game or app. Only
 * directory listings and each screenshot's first 8 bytes are read.
 */
function collectRefusals(
  dir: string,
  root: 'game' | 'app',
  caps: DossierCaps,
): string[] {
  const problems: string[] = [];
  const fmt = (value: number): string => value.toLocaleString('en-US');
  const capValue = (
    key: 'max_files' | 'max_bytes' | 'path_max_bytes',
  ): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${key}`];
  const isDir = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const readListing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      problems.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // Walk the tree the way buildDossier does: files, directories and
  // links each count as an entry, and file sizes are summed.
  const treeRoot = join(dir, root);
  const entryCap = capValue('max_files') ?? Infinity;
  const byteCap = capValue('max_bytes') ?? Infinity;
  const pathCap = capValue('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDir(treeRoot)) {
    problems.push(
      `dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`,
    );
  } else {
    const plainFiles: { path: string; bytes: number }[] = [];
    const folderPaths: string[] = [];
    const overlongPaths: string[] = [];
    // Entries under each top-level name, at any depth: this is where
    // an over-cap entry count comes from.
    const perTopLevel = new Map<string, number>();
    let entryCount = 0;
    const pending: string[] = [''];
    while (pending.length > 0) {
      const rel = pending.pop()!;
      const shownDir = rel === '' ? `${root}/` : `${root}/${rel}/`;
      const absDir = rel === '' ? treeRoot : join(treeRoot, rel);
      for (const entry of readListing(absDir, shownDir)) {
        const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
        const relBytes = Buffer.byteLength(relPath);
        if (relBytes > pathCap) {
          overlongPaths.push(
            `dossier cap: ${root}/${relPath} is a path of ${fmt(relBytes)} bytes (max ${fmt(pathCap)})`,
          );
        }
        entryCount += 1;
        const topName = relPath.split('/')[0]!;
        const stat = lstatSync(join(treeRoot, relPath));
        if (stat.isDirectory()) {
          folderPaths.push(relPath);
          pending.push(relPath);
        } else if (stat.isFile()) {
          plainFiles.push({ path: relPath, bytes: stat.size });
        } else {
          problems.push(
            `dossier: ${root}/${relPath} is a symbolic link or special file (${root}/ holds plain files and directories only)`,
          );
        }
        if (rel !== '') {
          perTopLevel.set(topName, (perTopLevel.get(topName) ?? 0) + 1);
        }
      }
    }
    problems.push(...overlongPaths.slice(0, 5));
    if (overlongPaths.length > 5) {
      problems.push(
        `dossier cap: ... and ${fmt(overlongPaths.length - 5)} more paths under ${root}/ over ${fmt(pathCap)} bytes`,
      );
    }
    if (entryCount > entryCap) {
      const busiest = [...perTopLevel]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `${root}/${top}/ (${fmt(count)})`);
      const suffix =
        busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : '';
      problems.push(
        `dossier cap: ${root}/ has ${fmt(entryCount)} files and directories (max ${fmt(entryCap)})${suffix}`,
      );
    }
    const treeBytes = plainFiles.reduce((sum, file) => sum + file.bytes, 0);
    if (treeBytes > byteCap) {
      const biggest = [...plainFiles]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((file) => `${root}/${file.path} (${fmt(file.bytes)} bytes)`);
      problems.push(
        `dossier cap: ${root}/'s files come to ${fmt(treeBytes)} bytes (max ${fmt(byteCap)}); the largest: ${biggest.join(', ')}`,
      );
    }
    const indexFile = plainFiles.find((file) => file.path === 'index.html');
    if (folderPaths.includes('index.html')) {
      problems.push(`dossier: ${root}/index.html is a directory, not the page`);
    } else if (indexFile === undefined) {
      problems.push(
        `dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`,
      );
    } else if (indexFile.bytes > INDEX_HTML_MAX_BYTES) {
      problems.push(
        `dossier cap: ${root}/index.html is ${fmt(indexFile.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`,
      );
    }
  }

  // screenshots/: plain files whose names do not start with '.',
  // in name order — the same set buildDossier reads.
  const shotsDir = join(dir, 'screenshots');
  const shotCountCap = Math.min(
    caps.screenshots?.max ?? DOSSIER_MAX_IMAGES,
    DOSSIER_MAX_IMAGES,
  );
  const shotByteCap = Math.min(
    caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES,
    DOSSIER_MAX_BYTES,
  );
  if (!isDir(shotsDir)) {
    problems.push(
      'dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)',
    );
  } else {
    const shotNames = readListing(shotsDir, 'screenshots/')
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
    if (shotNames.length === 0) {
      problems.push(
        'dossier: screenshots/ holds no image (the first by name is the cover)',
      );
    }
    if (shotNames.length > shotCountCap) {
      problems.push(
        `dossier cap: screenshots/ has ${fmt(shotNames.length)} files (max ${fmt(shotCountCap)}): ${shotNames.join(', ')}`,
      );
    }
    const pngMagic = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    for (const name of shotNames) {
      const shotPath = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(
          `dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`,
        );
      }
      const shotBytes = lstatSync(shotPath).size;
      if (shotBytes > shotByteCap) {
        problems.push(
          `dossier cap: screenshots/${name} is ${fmt(shotBytes)} bytes (max ${fmt(shotByteCap)})`,
        );
      }
      const head = Buffer.alloc(8);
      const handle = openSync(shotPath, 'r');
      try {
        readSync(handle, head, 0, 8, 0);
      } finally {
        closeSync(handle);
      }
      const looksPng = head.equals(pngMagic);
      const looksJpeg =
        head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!looksPng && !looksJpeg) {
        problems.push(
          `dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`,
        );
      }
    }
  }
  return problems;
}

/**
 * The stderr text main.ts prints when buildDossier refuses: every
 * refusal collectRefusals finds, followed by buildDossier's own
 * words for the first one it hit.
 */
function describeRefusals(
  dir: string,
  root: 'game' | 'app',
  caps: DossierCaps,
  err: Error,
): string {
  let problems: string[] = [];
  try {
    problems = collectRefusals(dir, root, caps);
  } catch {
    // A file vanished mid-walk; buildDossier's own message below
    // still names what it refused.
  }
  if (problems.length === 0) {
    return `main.ts: no dossier.json written: ${err.message}`;
  }
  const reasonWord =
    problems.length === 1 ? '1 reason' : `${problems.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${reasonWord}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
