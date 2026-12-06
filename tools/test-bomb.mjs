/**
 * Test logiki gry „Bomba” (www/js/games/bomb/engine.js) — czysty Node, bez zależności.
 *
 * Uruchomienie z katalogu projektu:
 *   node tools/test-bomb.mjs
 *
 * Co sprawdza:
 *  1. Granice losowania czasu lontu: random() = 0 daje minimum, random() bliskie 1
 *     daje maksimum, a 0,5 — środek przedziału.
 *  2. 20 000 losowań z Math.random: same liczby całkowite z przedziału
 *     [FUSE_MIN_MS, FUSE_MAX_MS], średnia blisko środka i duża różnorodność wyników
 *     (gracze nie mogą przewidzieć, kiedy wybuchnie).
 *
 * Kod wyjścia: 0 = wszystko w porządku, 1 = znaleziono błąd.
 */
const ROOT = new URL('../', import.meta.url);
const { FUSE_MIN_MS, FUSE_MAX_MS, pickFuseDuration } = await import(
  new URL('www/js/games/bomb/engine.js', ROOT).href
);

const results = [];

function check(name, ok, details = '') {
  results.push({ name, ok, details });
}

// 1. Stałe i granice
check('FUSE_MIN_MS = 25000', FUSE_MIN_MS === 25000, `jest ${FUSE_MIN_MS}`);
check('FUSE_MAX_MS = 35000', FUSE_MAX_MS === 35000, `jest ${FUSE_MAX_MS}`);
check('random() = 0 → 25000 ms', pickFuseDuration(() => 0) === 25000, `jest ${pickFuseDuration(() => 0)}`);
check(
  'random() = 0,9999999 → 35000 ms',
  pickFuseDuration(() => 0.9999999) === 35000,
  `jest ${pickFuseDuration(() => 0.9999999)}`,
);
check('random() = 0,5 → 30000 ms', pickFuseDuration(() => 0.5) === 30000, `jest ${pickFuseDuration(() => 0.5)}`);

// 2. Losowania z Math.random
const SAMPLES = 20000;
const values = Array.from({ length: SAMPLES }, () => pickFuseDuration());
const outOfRange = values.filter((v) => !Number.isInteger(v) || v < FUSE_MIN_MS || v > FUSE_MAX_MS);
const mean = values.reduce((sum, v) => sum + v, 0) / SAMPLES;
const distinct = new Set(values).size;

check(`${SAMPLES} losowań: wszystkie całkowite i w przedziale`, outOfRange.length === 0, `poza: ${outOfRange.length}`);
check('średnia w [29800, 30200]', mean >= 29800 && mean <= 30200, `średnia ${mean.toFixed(1)}`);
check('co najmniej 900 różnych wartości', distinct >= 900, `różnych ${distinct}`);

let failed = 0;
for (const { name, ok, details } of results) {
  if (!ok) {
    failed += 1;
  }
  console.log(`${ok ? 'OK   ' : 'BŁĄD '} ${name}${details ? ` — ${details}` : ''}`);
}

console.log(`\nWYNIK: ${failed === 0 ? 'OK' : `BŁĘDY (${failed})`}`);
process.exitCode = failed === 0 ? 0 : 1;
