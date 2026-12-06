/**
 * Lista plików do pracy offline i wersja pamięci podręcznej dla www/sw.js.
 * Używane przez tools/update-sw.mjs (zapis) i tools/test-sw.mjs (kontrola).
 *
 * Wersja to skrót treści wszystkich plików z listy: każda zmiana w www/ daje nową
 * wersję, więc telefony pobierają nowe pliki. Końce linii są ujednolicane (CRLF → LF),
 * żeby wersja nie zależała od systemu, na którym uruchomiono skrypt.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const WWW = new URL('../www/', import.meta.url);

export const BLOCK_START = '// <generated> — lista plików i wersja: node tools/update-sw.mjs (nie edytuj ręcznie)';
export const BLOCK_END = '// </generated>';

/** Pliki, których nie zapisujemy w pamięci podręcznej. */
function isExcluded(path) {
  const name = path.split('/').pop();
  return path === 'sw.js' || name.startsWith('.') || name.endsWith('.md');
}

/** Wszystkie pliki z www/ (ścieżki względne, „/”), posortowane. */
export function collectFiles(dir = WWW, prefix = '') {
  const files = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${prefix}${entry.name}`;

    if (entry.isDirectory()) {
      files.push(...collectFiles(new URL(`${entry.name}/`, dir), `${path}/`));
    } else if (!isExcluded(path)) {
      files.push(path);
    }
  }

  return files.sort();
}

const TEXT_EXTENSIONS = /\.(html|css|js|json|txt|webmanifest|svg)$/;

/** Skrót (12 znaków hex) ścieżek i treści plików. */
export function computeVersion(files) {
  const hash = createHash('sha256');

  for (const file of files) {
    let data = readFileSync(new URL(file, WWW));

    if (TEXT_EXTENSIONS.test(file)) {
      data = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    }
    hash.update(file).update('\0').update(data).update('\0');
  }

  return hash.digest('hex').slice(0, 12);
}

/** Blok wstawiany do sw.js (bez końcowego znaku nowej linii). */
export function renderBlock(files) {
  return [
    BLOCK_START,
    `const CACHE_VERSION = '${computeVersion(files)}';`,
    'const PRECACHE = [',
    ...files.map((file) => `  '${file}',`),
    '];',
    BLOCK_END,
  ].join('\n');
}

/** Wycina blok z treści sw.js (z ujednoliconymi końcami linii) albo zwraca null. */
export function extractBlock(source) {
  const text = source.replace(/\r\n/g, '\n');
  const start = text.indexOf(BLOCK_START);
  const end = text.indexOf(BLOCK_END);

  return start === -1 || end === -1 || end < start ? null : text.slice(start, end + BLOCK_END.length);
}
