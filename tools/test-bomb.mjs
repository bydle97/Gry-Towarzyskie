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
 *     beepIntervalAt: 10 s wolno, potem co 5 s szybciej, od 25 s stałe tempo
 *     (do wybuchu nic się już nie zmienia, więc tempo nie zdradza końca).
 *  4. core/sound.js na atrapie Web Audio: unlockAudio() wznawia kontekst także
 *     w stanie „interrupted” (WebKit) i ustawia audioSession; startBeeping() pika
 *     w zadanym tempie, milknie w zamrożonym kontekście i wraca po odmrożeniu.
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

// 3b. Tempo pikania: 10 s wolno, potem co 5 s szybciej, od 25 s stałe najszybsze
const beepIntervalAt = engine.beepIntervalAt;

if (typeof beepIntervalAt !== 'function') {
  check('beepIntervalAt istnieje', false, 'brak eksportu w engine.js');
} else {
  const at = (s) => beepIntervalAt(s * 1000);
  check('0–10 s: to samo tempo', at(0) === at(9.999), `${at(0)} / ${at(9.999)}`);
  check('10 s: szybciej niż na początku', at(10) < at(9.999), `${at(9.999)} → ${at(10)}`);
  check('10–15 s: to samo tempo', at(10) === at(14.999));
  check('15 s: znów szybciej', at(15) < at(14.999), `${at(14.999)} → ${at(15)}`);
  check('20 s: znów szybciej', at(20) < at(19.999), `${at(19.999)} → ${at(20)}`);
  check('25 s: najszybsze tempo', at(25) < at(24.999), `${at(24.999)} → ${at(25)}`);
  check(
    'od 25 s do 35 s tempo stałe (nie zdradza wybuchu)',
    [25, 27.5, 30, 33, 35, 40].every((s) => at(s) === at(25)),
    `${[25, 30, 35].map(at).join(' / ')}`,
  );
  check('najszybsze tempo zaczyna się najpóźniej przy FUSE_MIN_MS', at(FUSE_MIN_MS / 1000) === at(FUSE_MAX_MS / 1000));
  check('tempa w rozsądnym zakresie (120–1500 ms)', [0, 10, 15, 20, 25].every((s) => at(s) >= 120 && at(s) <= 1500));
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
  oscillators = 0;
  createOscillator() {
    this.oscillators += 1;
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

// Pikanie: co 100 ms (atrapa tempa), pierwszy pisk od razu po starcie.
if (typeof sound.startBeeping !== 'function') {
  check('startBeeping istnieje', false, 'brak eksportu w core/sound.js');
} else {
  const beepsBefore = ctx.oscillators;
  const stopBeeping = sound.startBeeping(() => 100);
  await wait(30);
  check('pierwszy pisk od razu po starcie', ctx.oscillators - beepsBefore >= 1, `pisków ${ctx.oscillators - beepsBefore}`);
  await wait(500);
  const beepsRunning = ctx.oscillators - beepsBefore;
  check('ok. 6 pisków w 0,5 s przy tempie 100 ms', beepsRunning >= 4 && beepsRunning <= 9, `pisków ${beepsRunning}`);

  // Kontekst wstrzymany przez system: żadnych nowych pisków (węzłów) w zamrożonym kontekście.
  ctx.state = 'suspended';
  const beepsAtSuspend = ctx.oscillators;
  await wait(400);
  check('wstrzymany kontekst: bez nowych pisków', ctx.oscillators === beepsAtSuspend, `nowych ${ctx.oscillators - beepsAtSuspend}`);

  // Po wznowieniu pikanie wraca (pętla nie zginęła), bez zaległej serii naraz.
  ctx.state = 'running';
  await wait(350);
  const afterResume = ctx.oscillators - beepsAtSuspend;
  check('po wznowieniu pikanie wraca bez serii zaległych', afterResume >= 2 && afterResume <= 6, `pisków ${afterResume}`);

  // Zatrzymanie: cisza i wielokrotne wywołanie bez błędu.
  stopBeeping();
  stopBeeping();
  const beepsAtStop = ctx.oscillators;
  await wait(300);
  check('po zatrzymaniu brak pisków', ctx.oscillators === beepsAtStop, `nowych ${ctx.oscillators - beepsAtStop}`);

  // Tempo zależy od czasu od startu: atrapa dostaje rosnące wartości „elapsed”.
  const asked = [];
  const stopProbe = sound.startBeeping((elapsedMs) => {
    asked.push(elapsedMs);
    return 100;
  });
  await wait(350);
  stopProbe();
  const increasing = asked.length >= 3 && asked.every((v, i) => i === 0 || v > asked[i - 1]) && asked[0] === 0;
  check('tempo pytane o rosnący czas od startu (od 0)', increasing, `wartości ${asked.slice(0, 5).join(', ')}`);
}

let failed = 0;
for (const { name, ok, details } of results) {
  if (!ok) {
    failed += 1;
  }
  console.log(`${ok ? 'OK   ' : 'BŁĄD '} ${name}${details ? ` — ${details}` : ''}`);
}

console.log(`\nWYNIK: ${failed === 0 ? 'OK' : `BŁĘDY (${failed})`}`);
process.exitCode = failed === 0 ? 0 : 1;
