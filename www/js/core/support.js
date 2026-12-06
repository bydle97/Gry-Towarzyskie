/**
 * Wsparcie autora: adres strony na buycoffee.to dla przycisku „Postaw kawę”
 * na ekranie głównym (components/support-button.js).
 *
 * Dopóki SUPPORT_URL jest pusty, przycisku nie ma. Aplikacja nic nie wysyła:
 * przycisk to zwykły link, który otwiera stronę w przeglądarce dopiero po dotknięciu.
 * Test: tools/test-sw.mjs.
 */

/** Adres strony wsparcia, np. 'https://buycoffee.to/nazwa'. Pusty = bez przycisku. */
export const SUPPORT_URL = 'https://buycoffee.to/gry-towarzyskie';

const ALLOWED_HOSTS = new Set(['buycoffee.to', 'www.buycoffee.to']);

/**
 * Zwraca adres do przycisku albo null, gdy adres jest pusty lub niepoprawny
 * (tylko https, tylko buycoffee.to, z nazwą strony po ukośniku).
 * @param {string} [url]
 * @returns {string | null}
 */
export function getSupportUrl(url = SUPPORT_URL) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  const hasPage = parsed.pathname.replace(/\//g, '') !== '';
  return parsed.protocol === 'https:' && ALLOWED_HOSTS.has(parsed.hostname) && hasPage ? url : null;
}
