/**
 * Test wersji instalowanej z przeglądarki (PWA) — czysty Node, bez zależności.
 *
 * Uruchomienie z katalogu projektu:
 *   node tools/test-sw.mjs
 *
 * Co sprawdza:
 *  1. www/sw.js ma aktualną listę plików do pracy offline: dokładnie wszystkie pliki
 *     z www/ (bez sw.js i plików .md) i wersję zgodną z ich treścią. Jeśli nie —
 *     trzeba uruchomić: node tools/update-sw.mjs
 *  2. www/manifest.webmanifest: poprawny JSON z nazwą, adresem startowym, trybem
 *     „standalone”, kolorami motywu i ikonami 192 i 512 px (także „maskable”),
 *     które istnieją i mają zadeklarowane rozmiary.
 *  3. index.html wskazuje manifest i ikonę dla iPhone'a, a pliki istnieją.
 *
 * Kod wyjścia: 0 = wszystko w porządku, 1 = znaleziono błąd.
 */
import { existsSync, readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const WWW = new URL('www/', ROOT);
const results = [];

function check(name, ok, details = '') {
  results.push({ name, ok, details });
}

/** Szerokość i wysokość z nagłówka PNG (IHDR). */
function pngSize(url) {
  const data = readFileSync(url);
  const isPng = data.subarray(1, 4).toString('ascii') === 'PNG';
  return isPng ? `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}` : 'nie-PNG';
}

// 1. Lista plików i wersja w sw.js
let precache = null;
try {
  precache = await import(new URL('tools/sw-precache.mjs', ROOT).href);
} catch (error) {
  check('tools/sw-precache.mjs istnieje', false, error.code ?? error.message);
}

const swUrl = new URL('sw.js', WWW);
if (!existsSync(swUrl)) {
  check('www/sw.js istnieje', false);
} else if (precache) {
  const sw = readFileSync(swUrl, 'utf8');
  const files = precache.collectFiles();
  const block = precache.extractBlock(sw);

  check('sw.js ma blok generowany przez update-sw.mjs', block !== null);
  check(
    'lista plików i wersja aktualne (inaczej: node tools/update-sw.mjs)',
    block !== null && block === precache.renderBlock(files),
  );
  check('lista obejmuje index.html, main.js, czcionki, dane i tłumaczenia', [
    'index.html',
    'js/main.js',
    'manifest.webmanifest',
    'locales/pl.json',
    'locales/en.json',
    'data/pl/categories-ping-pong.txt',
  ].every((file) => files.includes(file)) && files.some((file) => file.endsWith('.woff2')));
  check('lista nie zawiera sw.js ani plików .md', !files.includes('sw.js') && !files.some((f) => f.endsWith('.md')));
  check('każdy plik z listy istnieje', files.every((file) => existsSync(new URL(file, WWW))));
  check('obsługuje tylko zapytania GET do własnej domeny', /request\.method !== 'GET'/.test(sw) && /origin !== self\.location\.origin/.test(sw));
}

// 2. Manifest
const manifestUrl = new URL('manifest.webmanifest', WWW);
if (!existsSync(manifestUrl)) {
  check('www/manifest.webmanifest istnieje', false);
} else {
  let manifest = null;
  try {
    manifest = JSON.parse(readFileSync(manifestUrl, 'utf8'));
  } catch (error) {
    check('manifest to poprawny JSON', false, error.message);
  }

  if (manifest) {
    check('manifest: nazwa i krótka nazwa', Boolean(manifest.name && manifest.short_name));
    check('manifest: start_url i scope względne („./”)', manifest.start_url === './' && manifest.scope === './');
    check('manifest: display = standalone', manifest.display === 'standalone');
    check(
      'manifest: kolory motywu = tło aplikacji (#091b18)',
      manifest.theme_color === '#091b18' && manifest.background_color === '#091b18',
    );

    const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
    const has = (size, purpose) =>
      icons.some((icon) => icon.sizes === size && (icon.purpose ?? 'any').split(' ').includes(purpose));
    check('manifest: ikony 192 i 512 („any”) oraz 512 „maskable”', has('192x192', 'any') && has('512x512', 'any') && has('512x512', 'maskable'));

    for (const icon of icons) {
      const url = new URL(icon.src, WWW);
      const exists = existsSync(url);
      check(`ikona ${icon.src} istnieje i ma ${icon.sizes}`, exists && pngSize(url) === icon.sizes, exists ? pngSize(url) : 'brak pliku');
    }
  }
}

// 3. index.html
const html = readFileSync(new URL('index.html', WWW), 'utf8');
const touchIcon = html.match(/rel="apple-touch-icon"\s+href="\.\/([^"]+)"/)?.[1];
check('index.html wskazuje manifest', /rel="manifest"\s+href="\.\/manifest\.webmanifest"/.test(html));
check(
  "index.html: ikona dla iPhone'a 180x180",
  Boolean(touchIcon) && existsSync(new URL(touchIcon, WWW)) && pngSize(new URL(touchIcon, WWW)) === '180x180',
  touchIcon ?? 'brak',
);

let failed = 0;
for (const { name, ok, details } of results) {
  if (!ok) {
    failed += 1;
  }
  console.log(`${ok ? 'OK   ' : 'BŁĄD '} ${name}${details ? ` — ${details}` : ''}`);
}

console.log(`\nWYNIK: ${failed === 0 ? 'OK' : `BŁĘDY (${failed})`}`);
process.exitCode = failed === 0 ? 0 : 1;
