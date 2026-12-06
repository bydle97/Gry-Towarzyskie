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
 *  3. refreshUsedKeys: po użyciu wszystkich kategorii partia zaczyna nowy obieg.
 *  4. core/sound.js na atrapie Web Audio: unlockAudio() wznawia kontekst także
 *     w stanie „interrupted” (WebKit), a lont nie tworzy trzasków w zamrożonym
 *     kontekście, ale wznawia je po odmrożeniu.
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

// 3. Nowy obieg kategorii: gdy w partii użyto już wszystkich, zbiór użytych się zeruje
const engine = await import(new URL('www/js/games/bomb/engine.js', ROOT).href);
const refresh = engine.refreshUsedKeys;

if (typeof refresh !== 'function') {
  check('refreshUsedKeys istnieje', false, 'brak eksportu w engine.js');
} else {
  const full = new Set(['a', 'b', 'c']);
  const fresh = refresh(full, 3);
  check('wszystkie użyte → nowy, pusty zbiór', fresh !== full && fresh.size === 0, `rozmiar ${fresh.size}`);
  const partial = new Set(['a', 'b']);
  check('nie wszystkie użyte → ten sam zbiór', refresh(partial, 3) === partial);
  const empty = new Set();
  check('brak kategorii → ten sam zbiór', refresh(empty, 0) === empty);
}

// 4. Dźwięk (core/sound.js) na atrapie Web Audio
class FakeParam {
  value = 0;
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
  cancelScheduledValues() {}
}
const fakeNode = (extra = {}) => ({ connect: (n) => n, disconnect() {}, start() {}, stop() {}, ...extra });

class FakeAudioContext {
  static last = null;
  state = 'interrupted'; // tak WebKit (iPhone) zgłasza kontekst po rozmowie telefonicznej
  currentTime = 0;
  sampleRate = 8000;
  resumeCalls = 0;
  bufferSources = 0;
  destination = fakeNode();
  constructor() {
    FakeAudioContext.last = this;
  }
  resume() {
    this.resumeCalls += 1;
    this.state = 'running';
    return Promise.resolve();
  }
  createGain() {
    return fakeNode({ gain: new FakeParam() });
  }
  createBiquadFilter() {
    return fakeNode({ type: '', frequency: new FakeParam(), Q: new FakeParam() });
  }
  createOscillator() {
    return fakeNode({ type: '', frequency: new FakeParam() });
  }
  createBufferSource() {
    this.bufferSources += 1;
    return fakeNode({ buffer: null, loop: false });
  }
  createBuffer(_channels, length, sampleRate) {
    const data = new Float32Array(length);
    return { sampleRate, getChannelData: () => data };
  }
  createDynamicsCompressor() {
    return fakeNode({ threshold: new FakeParam(), ratio: new FakeParam() });
  }
}

const fakeAudioSession = { type: 'auto' };
globalThis.window = {
  AudioContext: FakeAudioContext,
  setTimeout,
  clearTimeout,
  navigator: { audioSession: fakeAudioSession },
};
const sound = await import(new URL('www/js/core/sound.js', ROOT).href);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

sound.unlockAudio();
const ctx = FakeAudioContext.last;
check(
  'unlockAudio() wznawia kontekst w stanie „interrupted”',
  ctx !== null && ctx.resumeCalls === 1 && ctx.state === 'running',
  `resume: ${ctx?.resumeCalls}, stan: ${ctx?.state}`,
);
check(
  'unlockAudio() ustawia audioSession.type = „playback” (iPhone: dźwięk mimo trybu cichego)',
  fakeAudioSession.type === 'playback',
  `jest ${fakeAudioSession.type}`,
);

// Kontekst wstrzymany przez system: lont nie tworzy trzasków (węzłów) w zamrożonym kontekście.
ctx.state = 'suspended';
const sourcesBefore = ctx.bufferSources;
const stopFuse = sound.startFuse();
await wait(400);
const createdWhileSuspended = ctx.bufferSources - sourcesBefore;
check('wstrzymany kontekst: tylko źródło syku, bez trzasków', createdWhileSuspended === 1, `źródeł ${createdWhileSuspended}`);

// Po wznowieniu trzaski wracają (pętla nie zginęła).
ctx.state = 'running';
await wait(500);
check('po wznowieniu trzaski wracają', ctx.bufferSources - sourcesBefore > 1, `źródeł ${ctx.bufferSources - sourcesBefore}`);
stopFuse();

let failed = 0;
for (const { name, ok, details } of results) {
  if (!ok) {
    failed += 1;
  }
  console.log(`${ok ? 'OK   ' : 'BŁĄD '} ${name}${details ? ` — ${details}` : ''}`);
}

console.log(`\nWYNIK: ${failed === 0 ? 'OK' : `BŁĘDY (${failed})`}`);
process.exitCode = failed === 0 ? 0 : 1;
