/**
 * Dźwięki gier generowane w kodzie przez Web Audio API — bez plików audio,
 * bez sieci i bez cudzych nagrań (wszystko powstaje z szumu i oscylatorów).
 *
 * Przeglądarki i Android WebView pozwalają włączyć dźwięk dopiero po geście
 * użytkownika, dlatego gra woła unlockAudio() w obsłudze dotknięcia przycisku
 * (np. „Start”). Brak Web Audio albo błąd dźwięku nigdy nie przerywa gry —
 * wtedy funkcje po prostu nic nie robią.
 */

/** @type {AudioContext | null} */
let context = null;

/** Bufor białego szumu (do huku wybuchu), tworzony raz. */
let noiseBuffer = null;

/** Funkcje zatrzymujące dźwięki, które jeszcze grają (dla stopAllSounds). */
const activeStoppers = new Set();

/** Długość bufora szumu w sekundach (zapętlany, więc nie musi być długi). */
const NOISE_SECONDS = 2;

/**
 * Tworzy (raz) i wznawia kontekst audio. Wołać w obsłudze dotknięcia.
 */
export function unlockAudio() {
  useLoudAudioSession();

  try {
    if (!context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) {
        return;
      }
      context = new AudioContextClass();
    }
    // „suspended” w Chrome, „interrupted” w WebKit (np. po rozmowie telefonicznej).
    if (context.state !== 'running' && context.state !== 'closed') {
      context.resume().catch(() => {});
    }
  } catch (error) {
    console.warn('[sound] Web Audio niedostępne:', error);
    context = null;
  }
}

/**
 * iPhone (Safari): domyślnie Web Audio milknie, gdy telefon jest w trybie cichym.
 * Typ sesji „playback” (Audio Session API) traktuje dźwięk gry jak odtwarzacz,
 * więc gra mimo przełącznika wyciszenia. Skutek uboczny: może wstrzymać muzykę
 * grającą w tle z innej aplikacji. Przeglądarki bez tego API po prostu to pomijają.
 */
function useLoudAudioSession() {
  try {
    const session = window.navigator?.audioSession;

    if (session && session.type !== 'playback') {
      session.type = 'playback';
    }
  } catch {
    // API niedostępne albo zablokowane — dźwięk działa jak dotąd
  }
}

/** Zwraca gotowy kontekst albo null, gdy dźwięk nie jest dostępny. */
function getContext() {
  return context && context.state !== 'closed' ? context : null;
}

/** Bufor białego szumu o długości NOISE_SECONDS. */
function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }

  const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  noiseBuffer = buffer;
  return buffer;
}

/** Źródło szumu (opcjonalnie zapętlone), jeszcze niepodłączone i niewystartowane. */
function createNoiseSource(ctx, loop) {
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer(ctx);
  source.loop = loop;
  return source;
}

/** Bezpieczne zatrzymanie źródła (ponowne stop() rzuca wyjątek). */
function stopSource(source, when) {
  try {
    source.stop(when);
  } catch {
    // już zatrzymane
  }
}

/** Co ile ms pętla planuje kolejne piski (z wyprzedzeniem, żeby rytm był równy). */
const BEEP_TICK_MS = 25;

/** Jak daleko do przodu planujemy piski w zegarze Web Audio (ms). */
const BEEP_LOOKAHEAD_MS = 120;

/** Pisk spóźniony bardziej niż o tyle (np. po wznowieniu kontekstu) jest pomijany. */
const BEEP_LATE_MS = 60;

/**
 * Jeden krótki, wysoki pisk w chwili `when` (sekundy zegara kontekstu).
 * Fala prostokątna przez filtr dolnoprzepustowy: wyraźna, ale nie świdrująca.
 */
function playBeep(ctx, destination, when) {
  const tone = ctx.createOscillator();
  tone.type = 'square';
  tone.frequency.value = 1600;

  const soften = ctx.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 4500;

  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0.0001, when);
  envelope.gain.exponentialRampToValueAtTime(0.22, when + 0.004);
  envelope.gain.setValueAtTime(0.22, when + 0.045);
  envelope.gain.exponentialRampToValueAtTime(0.001, when + 0.075);

  tone.connect(soften).connect(envelope).connect(destination);
  tone.start(when);
  stopSource(tone, when + 0.09);
}

/**
 * Pikanie bomby. Tempo podaje funkcja `intervalAt(elapsedMs)` — odstęp do
 * następnego pisku dla chwili od startu (gra liczy go w engine.js). Pierwszy pisk
 * zaraz po starcie. Gdy system wstrzyma dźwięk (kontekst nie jest „running”),
 * piski są pomijane, a po wznowieniu rytm wraca tam, gdzie powinien być.
 * @param {(elapsedMs: number) => number} intervalAt
 * @returns {() => void} funkcja zatrzymująca (można wołać wiele razy)
 */
export function startBeeping(intervalAt) {
  const ctx = getContext();

  if (!ctx) {
    return () => {};
  }

  try {
    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);

    const startedAt = performance.now();
    let nextBeepAt = 0; // ms od startu, kiedy ma zabrzmieć kolejny pisk
    let timer = 0;
    let stopped = false;

    const tick = () => {
      if (stopped) {
        return;
      }

      const elapsed = performance.now() - startedAt;
      const running = ctx.state === 'running';

      while (nextBeepAt <= elapsed + BEEP_LOOKAHEAD_MS) {
        if (running && nextBeepAt >= elapsed - BEEP_LATE_MS) {
          try {
            const when = ctx.currentTime + Math.max(0, nextBeepAt - elapsed) / 1000;
            playBeep(ctx, master, when);
          } catch {
            // pojedynczy pisk się nie udał — kolejne próbujemy dalej
          }
        }
        nextBeepAt += Math.max(50, intervalAt(nextBeepAt));
      }

      timer = window.setTimeout(tick, BEEP_TICK_MS);
    };
    tick();

    const stop = () => {
      if (stopped) {
        return;
      }
      stopped = true;
      activeStoppers.delete(stop);
      window.clearTimeout(timer);

      // Szybkie wyciszenie (piski zaplanowane z wyprzedzeniem już nie zabrzmią).
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.02);
      window.setTimeout(() => master.disconnect(), 60);
    };

    activeStoppers.add(stop);
    return stop;
  } catch (error) {
    console.warn('[sound] Nie udało się uruchomić pikania:', error);
    return () => {};
  }
}

/**
 * Wybuch (ok. 2 s): ostry trzask na początku, potem niski huk szumu z opadającym
 * filtrem i głębokie „tąpnięcie” oscylatora. Kompresor chroni przed przesterem.
 */
export function playExplosion() {
  const ctx = getContext();

  if (!ctx) {
    return;
  }

  try {
    const now = ctx.currentTime;
    const end = now + 2.4;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.ratio.value = 8;
    const master = ctx.createGain();
    master.gain.value = 0.95;
    compressor.connect(master).connect(ctx.destination);

    // Trzask: bardzo krótki, jasny impuls szumu.
    const crack = createNoiseSource(ctx, false);
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'highpass';
    crackFilter.frequency.value = 1200;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(1, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    crack.connect(crackFilter).connect(crackGain).connect(compressor);
    crack.start(now);
    stopSource(crack, now + 0.15);

    // Huk: szum przez dolnoprzepustowy filtr, który szybko „ciemnieje”.
    const rumble = createNoiseSource(ctx, true);
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(3200, now);
    rumbleFilter.frequency.exponentialRampToValueAtTime(70, now + 1.6);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.0001, now);
    rumbleGain.gain.exponentialRampToValueAtTime(1, now + 0.01);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, end);
    rumble.connect(rumbleFilter).connect(rumbleGain).connect(compressor);
    rumble.start(now);
    stopSource(rumble, end);

    // Tąpnięcie: opadający niski ton.
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(32, now + 0.7);
    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.9, now + 0.01);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    thump.connect(thumpGain).connect(compressor);
    thump.start(now);
    stopSource(thump, now + 1.2);

    let stopped = false;
    const stop = () => {
      if (stopped) {
        return;
      }
      stopped = true;
      activeStoppers.delete(stop);
      const t = ctx.currentTime;
      stopSource(crack, t);
      stopSource(rumble, t);
      stopSource(thump, t);
      master.disconnect();
    };

    activeStoppers.add(stop);
    rumble.onended = stop;
  } catch (error) {
    console.warn('[sound] Nie udało się odtworzyć wybuchu:', error);
  }
}

/** Zatrzymuje wszystkie dźwięki, które jeszcze grają (np. przy wyjściu z gry). */
export function stopAllSounds() {
  for (const stop of [...activeStoppers]) {
    stop();
  }
}
