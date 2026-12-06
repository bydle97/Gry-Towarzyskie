/**
 * Aktualizuje w www/sw.js listę plików do pracy offline i wersję pamięci podręcznej.
 * Uruchamiać po każdej zmianie w www/ (przed commitem):
 *   node tools/update-sw.mjs
 *
 * Bez tego zainstalowana aplikacja nie pobierze nowej wersji gier.
 * Kontrola bez zapisu: node tools/test-sw.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { collectFiles, extractBlock, renderBlock } from './sw-precache.mjs';

const swUrl = new URL('../www/sw.js', import.meta.url);
const source = readFileSync(swUrl, 'utf8');
const eol = source.includes('\r\n') ? '\r\n' : '\n';
const current = extractBlock(source);

if (current === null) {
  console.error('W www/sw.js brakuje znaczników bloku <generated> … </generated>.');
  process.exit(1);
}

const files = collectFiles();
const next = renderBlock(files);

if (current === next) {
  console.log(`sw.js aktualny (${files.length} plików).`);
} else {
  const updated = source.replace(/\r\n/g, '\n').replace(current, next).replace(/\n/g, eol);
  writeFileSync(swUrl, updated);
  console.log(`sw.js zaktualizowany: ${files.length} plików, ${next.match(/CACHE_VERSION = '(\w+)'/)[1]}.`);
}
