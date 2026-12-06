/**
 * Praca bez internetu w wersji webowej: rejestracja service workera (www/sw.js),
 * który zapisuje pliki aplikacji w pamięci podręcznej telefonu.
 *
 * Service workera NIE rejestrujemy:
 *  - w APK (Capacitor) — tam pliki i tak są w aplikacji,
 *  - na lokalnym serwerze deweloperskim (localhost, 127.0.0.1) — żeby podczas pracy
 *    nad kodem przeglądarka nie podsuwała starych plików z pamięci. Wcześniejszą
 *    rejestrację na takim adresie wyrejestrowujemy. Do testu PWA lokalnie: dopisz
 *    do adresu ?sw (np. http://127.0.0.1:5510/?sw).
 *
 * Błąd rejestracji nigdy nie przerywa aplikacji — działa wtedy jak zwykła strona.
 */
import { isNative } from './native.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Prefiks nazw pamięci podręcznej z www/sw.js. */
const CACHE_PREFIX = 'gt-';

/** Wyrejestrowuje service workera i kasuje jego kopie plików (serwer deweloperski). */
function removeOfflineCopies() {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => Promise.all(registrations.map((item) => item.unregister())))
    .then(() => (window.caches ? caches.keys() : []))
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX)).map((key) => caches.delete(key))))
    .catch(() => {});
}

export function registerOfflineSupport() {
  if (isNative() || !('serviceWorker' in navigator)) {
    return;
  }

  const isLocal = LOCAL_HOSTS.has(location.hostname);
  const forced = new URLSearchParams(location.search).has('sw');

  if (isLocal && !forced) {
    removeOfflineCopies();
    return;
  }

  navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url)).catch((error) => {
    console.warn('[offline] Nie udało się włączyć pracy bez internetu:', error);
  });
}
