/**
 * Instalacja wersji webowej jako aplikacji (PWA): rozpoznanie telefonu, decyzja,
 * czy pokazać instrukcję, i systemowe okno „Zainstaluj” (Chrome/Edge).
 *
 * detectPlatform i shouldShowInstallHelp to czyste funkcje (test: tools/test-sw.mjs).
 * Przeglądarka zgłasza gotowość do instalacji zdarzeniem beforeinstallprompt tuż po
 * wczytaniu strony, dlatego initInstallPrompt() woła main.js na starcie.
 */

/**
 * Rodzaj urządzenia dla instrukcji instalacji.
 * iPadOS przedstawia się jak Mac, ale ma ekran dotykowy — wtedy to też „ios”.
 * @param {string} userAgent
 * @param {number} maxTouchPoints
 * @returns {'ios' | 'android' | 'other'}
 */
export function detectPlatform(userAgent, maxTouchPoints) {
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return 'ios';
  }
  return /Android/.test(userAgent) ? 'android' : 'other';
}

/**
 * Instrukcję pokazujemy tylko w zwykłej przeglądarce: nie w APK i nie w już
 * zainstalowanej aplikacji (tryb „standalone”).
 * @param {{native: boolean, standalone: boolean}} environment
 * @returns {boolean}
 */
export function shouldShowInstallHelp({ native, standalone }) {
  return !native && !standalone;
}

/** Czy strona działa jako zainstalowana aplikacja (Android/komputer i iPhone). */
export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches === true || window.navigator.standalone === true;
}

/** @type {null | {prompt: () => Promise<void>, userChoice: Promise<{outcome: string}>}} */
let deferredPrompt = null;

/** Zapamiętuje systemowe okno instalacji, żeby pokazać je po dotknięciu przycisku. */
export function initInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
  });
}

/** Czy przeglądarka pozwala pokazać okno „Zainstaluj” z przycisku. */
export function canPromptInstall() {
  return deferredPrompt !== null;
}

/**
 * Pokazuje systemowe okno instalacji (tylko w obsłudze dotknięcia).
 * @returns {Promise<boolean>} true, gdy użytkownik zainstalował aplikację
 */
export async function promptInstall() {
  const promptEvent = deferredPrompt;

  if (!promptEvent) {
    return false;
  }

  deferredPrompt = null; // okna nie można pokazać drugi raz
  try {
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    return outcome === 'accepted';
  } catch {
    return false;
  }
}
