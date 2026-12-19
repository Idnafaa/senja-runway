// Senja Runway — the courier between this repo and the judge.
//
// The playable part is a folder of static files: a sunset
// archipelago seen from behind the plane, built from plain ES
// modules (map data, drawing, aircraft, instruments, synthesized
// sound, flight physics) that run offline in a desktop browser.
// Nothing in this file flies. Its whole job is to copy game/ and
// screenshots/ into the output directory, then let the vendored
// make.fun library describe that output in dossier.json — so what
// gets judged is exactly what sits in this repository.
//
// Local trial run (Node 22 or newer):
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  closeSync, cpSync, existsSync, lstatSync, mkdirSync,
  openSync, readdirSync, readSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES,
  DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot: string =
  fileURLToPath(new URL('.', import.meta.url));
const outputDir: string =
  process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const shotsOrigin: string = join(repoRoot, 'screenshots');
const gameOrigin: string = join(repoRoot, 'game');
const shotsTarget: string = join(outputDir, 'screenshots');

// Stage both trees byte for byte as they were authored.
mkdirSync(outputDir, { recursive: true });
cpSync(gameOrigin, join(outputDir, 'game'), { recursive: true });
mkdirSync(shotsTarget, { recursive: true });
if (existsSync(shotsOrigin)) {
  cpSync(shotsOrigin, shotsTarget, { recursive: true });
}

// The caps the scorer enforces: 160 KiB of dossier text, at most
// four screenshots of 256 KiB apiece, and a game tree that still
// leaves room for screenshots/ plus dossier.json beneath the
// 1000-entry ceiling on the whole output.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierJson = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossierJson);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier halts at its first objection; listing every
  // objection makes a local run far easier to fix in one pass.
  console.error(refusalReport(outputDir, 'game', caps, err));
  process.exitCode = 1;
}

// ---- refusal reporting: shared shape across make.fun game/app kits ----

/**
 * Gather each objection buildDossier would raise against `dir`
 * under `caps`, one string apiece, where buildDossier itself
 * stops at the first. An entry is either a cap breach
 * (`dossier cap:`) naming the offending path and its measured
 * count or size, or some other broken rule (`dossier:`). `root`
 * is the folder the kit passes in — game here, app elsewhere.
 * Only listings and the first 8 bytes of each screenshot are read.
 */
function gatherRefusals(
  dir: string,
  root: 'game' | 'app',
  caps: DossierCaps,
): string[] {
  const found: string[] = [];
  const grouped = (n: number): string => n.toLocaleString('en-US');
  const capFor = (
    suffix: 'max_files' | 'max_bytes' | 'path_max_bytes',
  ): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[
      `${root}_${suffix}`
    ];
  const looksLikeDir = (p: string): boolean => {
    try { return lstatSync(p).isDirectory(); }
    catch { return false; }
  };
  const listingOf = (p: string, shown: string) => {
    try { return readdirSync(p, { withFileTypes: true }); }
    catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // Traverse exactly as buildDossier does: every file, folder and
  // link counts as one entry, and file sizes accumulate.
  const treeTop = join(dir, root);
  const entriesAllowed = capFor('max_files') ?? Infinity;
  const bytesAllowed = capFor('max_bytes') ?? Infinity;
  const pathBytesAllowed =
    capFor('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!looksLikeDir(treeTop)) {
    found.push(
      `dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`,
    );
  } else {
    const regularFiles: { path: string; bytes: number }[] = [];
    const directoryPaths: string[] = [];
    const pathsTooLong: string[] = [];
    // Entry tally per top-level name, any depth — this pinpoints
    // where an over-cap entry count is coming from.
    const tallyByTop = new Map<string, number>();
    let entriesSeen = 0;
    const queue: string[] = [''];
    while (queue.length > 0) {
      const rel = queue.pop()!;
      const shownDir = rel === '' ? `${root}/` : `${root}/${rel}/`;
      const absDir = rel === '' ? treeTop : join(treeTop, rel);
      for (const item of listingOf(absDir, shownDir)) {
        const relPath =
          rel === '' ? item.name : `${rel}/${item.name}`;
        const relByteCount = Buffer.byteLength(relPath);
        if (relByteCount > pathBytesAllowed) {
          pathsTooLong.push(
            `dossier cap: ${root}/${relPath} is a path of ${grouped(relByteCount)} bytes (max ${grouped(pathBytesAllowed)})`,
          );
        }
        entriesSeen += 1;
        const headName = relPath.split('/')[0]!;
        const info = lstatSync(join(treeTop, relPath));
        if (info.isDirectory()) {
          directoryPaths.push(relPath);
          queue.push(relPath);
        } else if (info.isFile()) {
          regularFiles.push({ path: relPath, bytes: info.size });
        } else {
          found.push(
            `dossier: ${root}/${relPath} is a symbolic link or special file (${root}/ holds plain files and directories only)`,
          );
        }
        if (rel !== '') {
          tallyByTop.set(
            headName, (tallyByTop.get(headName) ?? 0) + 1);
        }
      }
    }
    found.push(...pathsTooLong.slice(0, 5));
    if (pathsTooLong.length > 5) {
      found.push(
        `dossier cap: ... and ${grouped(pathsTooLong.length - 5)} more paths under ${root}/ over ${grouped(pathBytesAllowed)} bytes`,
      );
    }
    if (entriesSeen > entriesAllowed) {
      const busiest = [...tallyByTop]
        .sort((left, right) => right[1] - left[1])
        .slice(0, 3)
        .map(([top, count]) => `${root}/${top}/ (${grouped(count)})`);
      const tail = busiest.length > 0
        ? `; the most in ${busiest.join(', ')}` : '';
      found.push(
        `dossier cap: ${root}/ has ${grouped(entriesSeen)} files and directories (max ${grouped(entriesAllowed)})${tail}`,
      );
    }
    const totalBytes = regularFiles.reduce(
      (running, f) => running + f.bytes, 0);
    if (totalBytes > bytesAllowed) {
      const heaviest = [...regularFiles]
        .sort((left, right) => right.bytes - left.bytes)
        .slice(0, 3)
        .map((f) => `${root}/${f.path} (${grouped(f.bytes)} bytes)`);
      found.push(
        `dossier cap: ${root}/'s files come to ${grouped(totalBytes)} bytes (max ${grouped(bytesAllowed)}); the largest: ${heaviest.join(', ')}`,
      );
    }
    const indexEntry = regularFiles.find(
      (f) => f.path === 'index.html');
    if (directoryPaths.includes('index.html')) {
      found.push(
        `dossier: ${root}/index.html is a directory, not the page`);
    } else if (indexEntry === undefined) {
      found.push(
        `dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`,
      );
    } else if (indexEntry.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(
        `dossier cap: ${root}/index.html is ${grouped(indexEntry.bytes)} bytes (max ${grouped(INDEX_HTML_MAX_BYTES)})`,
      );
    }
  }

  // screenshots/: regular files not starting with '.', sorted by
  // name — precisely the set buildDossier will read.
  const shotsPath = join(dir, 'screenshots');
  const shotCountAllowed = Math.min(
    caps.screenshots?.max ?? DOSSIER_MAX_IMAGES,
    DOSSIER_MAX_IMAGES,
  );
  const shotBytesAllowed = Math.min(
    caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES,
    DOSSIER_MAX_BYTES,
  );
  if (!looksLikeDir(shotsPath)) {
    found.push(
      'dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)',
    );
  } else {
    const names = listingOf(shotsPath, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) {
      found.push(
        'dossier: screenshots/ holds no image (the first by name is the cover)',
      );
    }
    if (names.length > shotCountAllowed) {
      found.push(
        `dossier cap: screenshots/ has ${grouped(names.length)} files (max ${grouped(shotCountAllowed)}): ${names.join(', ')}`,
      );
    }
    const pngSignature = Buffer.from(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const fullPath = join(shotsPath, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(
          `dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`,
        );
      }
      const size = lstatSync(fullPath).size;
      if (size > shotBytesAllowed) {
        found.push(
          `dossier cap: screenshots/${name} is ${grouped(size)} bytes (max ${grouped(shotBytesAllowed)})`,
        );
      }
      const header = Buffer.alloc(8);
      const fd = openSync(fullPath, 'r');
      try { readSync(fd, header, 0, 8, 0); }
      finally { closeSync(fd); }
      const isPng = header.equals(pngSignature);
      const isJpeg = header[0] === 0xff
        && header[1] === 0xd8 && header[2] === 0xff;
      if (!isPng && !isJpeg) {
        found.push(
          `dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`,
        );
      }
    }
  }
  return found;
}

/**
 * What main.ts prints to stderr after a refusal: every objection
 * gatherRefusals turned up, then buildDossier's own wording for
 * the first one it ran into.
 */
function refusalReport(
  dir: string,
  root: 'game' | 'app',
  caps: DossierCaps,
  err: Error,
): string {
  let objections: string[] = [];
  try {
    objections = gatherRefusals(dir, root, caps);
  } catch {
    // Something vanished mid-traversal; buildDossier's message
    // below still identifies what it refused.
  }
  if (objections.length === 0) {
    return `main.ts: no dossier.json written: ${err.message}`;
  }
  const countPhrase = objections.length === 1
    ? '1 reason' : `${objections.length} reasons`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${countPhrase}):`,
    ...objections.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
