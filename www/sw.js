/**
 * Service worker wersji instalowanej z przeglądarki (PWA).
 *
 * Przy pierwszej wizycie zapisuje w pamięci podręcznej telefonu wszystkie pliki
 * aplikacji (kod, czcionki, treści gier, tłumaczenia), więc potem gry działają bez
 * internetu. To tylko kopia własnych plików — żadnych danych o graczach.
 *
 * Aktualizacja: po zmianach w www/ uruchom node tools/update-sw.mjs — zmienia się
 * CACHE_VERSION, przeglądarka przy następnym otwarciu z internetem pobiera nową
 * wersję, a stara pamięć jest kasowana.
 *
 * Rejestracja: js/core/offline.js (nie w APK i nie na lokalnym serwerze deweloperskim).
 */

// <generated> — lista plików i wersja: node tools/update-sw.mjs (nie edytuj ręcznie)
const CACHE_VERSION = '2e02aecbd7a1';
const PRECACHE = [
  'css/base.css',
  'css/components.css',
  'css/fonts.css',
  'css/layout.css',
  'css/themes.css',
  'data/en/categories-ping-pong.txt',
  'data/en/phrases-w-pol-slowa.txt',
  'data/en/questions-na-oko.txt',
  'data/pl/categories-ping-pong.txt',
  'data/pl/phrases-w-pol-slowa.txt',
  'data/pl/questions-na-oko.txt',
  'fonts/baloo-2-latin-600-normal.woff2',
  'fonts/baloo-2-latin-700-normal.woff2',
  'fonts/baloo-2-latin-ext-600-normal.woff2',
  'fonts/baloo-2-latin-ext-700-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2',
  'fonts/barlow-condensed-latin-700-normal.woff2',
  'fonts/barlow-condensed-latin-ext-600-normal.woff2',
  'fonts/barlow-condensed-latin-ext-700-normal.woff2',
  'fonts/cinzel-latin-700-normal.woff2',
  'fonts/cinzel-latin-ext-700-normal.woff2',
  'fonts/eb-garamond-latin-400-normal.woff2',
  'fonts/eb-garamond-latin-600-normal.woff2',
  'fonts/eb-garamond-latin-ext-400-normal.woff2',
  'fonts/eb-garamond-latin-ext-600-normal.woff2',
  'fonts/licenses/baloo-2-OFL.txt',
  'fonts/licenses/barlow-condensed-OFL.txt',
  'fonts/licenses/cinzel-OFL.txt',
  'fonts/licenses/eb-garamond-OFL.txt',
  'fonts/licenses/nunito-OFL.txt',
  'fonts/licenses/patrick-hand-OFL.txt',
  'fonts/nunito-latin-700-normal.woff2',
  'fonts/nunito-latin-800-normal.woff2',
  'fonts/nunito-latin-ext-700-normal.woff2',
  'fonts/nunito-latin-ext-800-normal.woff2',
  'fonts/patrick-hand-latin-400-normal.woff2',
  'fonts/patrick-hand-latin-ext-400-normal.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'index.html',
  'js/components/content-status.js',
  'js/components/install-help.js',
  'js/components/language-switcher.js',
  'js/components/player-list-editor.js',
  'js/components/support-button.js',
  'js/components/team-setup.js',
  'js/core/content-loader.js',
  'js/core/content-pool.js',
  'js/core/dom.js',
  'js/core/format.js',
  'js/core/game-api.js',
  'js/core/game-contract.js',
  'js/core/games-registry.js',
  'js/core/i18n.js',
  'js/core/install.js',
  'js/core/languages.js',
  'js/core/native.js',
  'js/core/offline.js',
  'js/core/random.js',
  'js/core/router.js',
  'js/core/session.js',
  'js/core/sound.js',
  'js/core/support.js',
  'js/core/wake-lock.js',
  'js/games/bomb/engine.js',
  'js/games/bomb/index.js',
  'js/games/bomb/ui.js',
  'js/games/duel/index.js',
  'js/games/duel/ui.js',
  'js/games/guess-number/engine.js',
  'js/games/guess-number/index.js',
  'js/games/guess-number/ui.js',
  'js/games/revolver/index.js',
  'js/games/revolver/ui.js',
  'js/games/sect/config.js',
  'js/games/sect/engine.js',
  'js/games/sect/gm-guide.js',
  'js/games/sect/index.js',
  'js/games/sect/script.js',
  'js/games/sect/ui.js',
  'js/main.js',
  'js/screens/details-screen.js',
  'js/screens/game-screen.js',
  'js/screens/home-screen.js',
  'js/startup-check.js',
  'js/vendor/native-bridge.js',
  'locales/en.json',
  'locales/pl.json',
  'manifest.webmanifest',
];
// </generated>

const CACHE_PREFIX = 'gt-';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;

// Instalacja: pobranie wszystkich plików na nowo (z pominięciem pamięci HTTP).
// Nowa wersja przejmuje stronę od razu — moduły gier są już wczytane, a później
// dociągane są tylko treści i tłumaczenia, których format się nie zmienia.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

// Aktywacja: usunięcie pamięci po starszych wersjach.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Pobieranie: najpierw pamięć podręczna, potem sieć. Otwarcie aplikacji (nawigacja)
// zawsze dostaje index.html z pamięci — działa także bez internetu.
self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const key = request.mode === 'navigate' ? 'index.html' : request;
      const cached = await cache.match(key, { ignoreSearch: true });
      return cached ?? fetch(request);
    }),
  );
});
