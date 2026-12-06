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

/** Bufor białego szumu (wspólny dla lontu i wybuchu), tworzony raz. */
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

/**
 * Syk palącego się lontu: zapętlony szum przez filtr pasmowy, lekko „falujący”,
 * plus losowe krótkie trzaski iskier. Głośność jest stała przez całą rundę,
 * żeby dźwięk nie zdradzał, kiedy nastąpi wybuch.
 * @returns {() => void} funkcja zatrzymująca (można wołać wiele razy)
 */
export function startFuse() {
  const ctx = getContext();

  if (!ctx) {
    return () => {};
  }

  try {
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(1, now + 0.15);
    master.connect(ctx.destination);

    // Syk: szum przez filtr pasmowy w okolicach 4 kHz.
    const hiss = createNoiseSource(ctx, true);
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 4200;
    hissFilter.Q.value = 0.7;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.16;
    hiss.connect(hissFilter).connect(hissGain).connect(master);

    // Falowanie syku (lont pali się nierówno): wolny oscylator moduluje głośność.
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 6.5;
    const wobbleDepth = ctx.createGain();
    wobbleDepth.gain.value = 0.05;
    wobble.connect(wobbleDepth).connect(hissGain.gain);

    hiss.start(now);
    wobble.start(now);

    // Trzaski iskier: krótkie impulsy szumu w losowych odstępach.
    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'highpass';
    crackleFilter.frequency.value = 2500;
    crackleFilter.connect(master);

    let crackleTimer = 0;
    let stopped = false;

    const scheduleCrackle = () => {
      if (stopped) {
        return;
      }

      // W zamrożonym kontekście nie tworzymy węzłów (i tak by nie zagrały),
      // ale pętla trwa dalej, żeby trzaski wróciły po wznowieniu.
      if (ctx.state === 'running') {
        try {
          const t = ctx.currentTime;
          const duration = 0.012 + Math.random() * 0.025;
          const burst = createNoiseSource(ctx, false);
          const burstGain = ctx.createGain();
          burstGain.gain.setValueAtTime(0.15 + Math.random() * 0.35, t);
          burstGain.gain.exponentialRampToValueAtTime(0.001, t + duration);
          burst.connect(burstGain).connect(crackleFilter);
          burst.start(t, Math.random() * (NOISE_SECONDS - 0.1));
          stopSource(burst, t + duration + 0.01);
        } catch {
          // pojedynczy trzask się nie udał — kolejne próbujemy dalej
        }
      }

      crackleTimer = window.setTimeout(scheduleCrackle, 35 + Math.random() * 140);
    };
    scheduleCrackle();

    const stop = () => {
      if (stopped) {
        return;
      }
      stopped = true;
      activeStoppers.delete(stop);
      window.clearTimeout(crackleTimer);

      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.05);
      stopSource(hiss, t + 0.06);
      stopSource(wobble, t + 0.06);
      window.setTimeout(() => master.disconnect(), 120);
    };

    activeStoppers.add(stop);
    return stop;
  } catch (error) {
    console.warn('[sound] Nie udało się uruchomić lontu:', error);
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
