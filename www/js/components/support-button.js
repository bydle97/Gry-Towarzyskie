/**
 * Panel „Podobają się gry? Postaw kawę” na ekranie głównym.
 *
 * Zwykły link do strony na buycoffee.to (adres w core/support.js). Aplikacja nic nie
 * wysyła sama: strona otwiera się w przeglądarce dopiero po dotknięciu przycisku.
 */
import { el } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { getSupportUrl } from '../core/support.js';

/**
 * @returns {HTMLElement | null} null, gdy adres wsparcia nie jest jeszcze ustawiony
 */
export function createSupportPanel() {
  const url = getSupportUrl();

  if (!url) {
    return null;
  }

  return el('section', { class: 'panel support-panel', 'aria-label': t('support.aria') }, [
    el('p', { class: 'support-panel__text', text: t('support.text') }),
    el('a', {
      class: 'button button--secondary button--block',
      href: url,
      target: '_blank',
      rel: 'noopener noreferrer',
      text: t('support.button'),
    }),
    el('p', { class: 'support-panel__note', text: t('support.note') }),
  ]);
}
