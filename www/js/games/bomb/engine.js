/**
 * Logika gry „Bomba” — czyste funkcje bez DOM (sprawdzane w Node: tools/test-bomb.mjs).
 *
 * Bomba wybucha po losowym czasie, którego gracze nie widzą. Przedział jest na tyle
 * szeroki, żeby nie dało się przewidzieć końca, i na tyle krótki, żeby runda nie
 * zdążyła się znudzić.
 */

/** Najkrótszy czas palenia się lontu (ms). */
export const FUSE_MIN_MS = 25000;

/** Najdłuższy czas palenia się lontu (ms). */
export const FUSE_MAX_MS = 35000;

/**
 * Losuje czas do wybuchu: liczba całkowita milisekund z przedziału
 * [FUSE_MIN_MS, FUSE_MAX_MS], obie granice włącznie, każda wartość równie prawdopodobna.
 * @param {() => number} [random] źródło liczb z przedziału [0, 1) — w testach podmieniane
 * @returns {number}
 */
export function pickFuseDuration(random = Math.random) {
  return FUSE_MIN_MS + Math.floor(random() * (FUSE_MAX_MS - FUSE_MIN_MS + 1));
}

/**
 * Nowy obieg kategorii w partii: gdy użyto już wszystkich, zwraca nowy, pusty zbiór
 * (kategorie mogą wracać, a „Inna kategoria” znów działa). W przeciwnym razie zwraca
 * ten sam zbiór bez zmian.
 * @param {Set<string>} usedKeys klucze kategorii użytych w tej partii
 * @param {number} totalCount liczba wszystkich kategorii
 * @returns {Set<string>}
 */
export function refreshUsedKeys(usedKeys, totalCount) {
  return totalCount > 0 && usedKeys.size >= totalCount ? new Set() : usedKeys;
}
