/**
 * Ekrany gry „Bomba”: kategoria przed rundą, palący się lont, wybuch i okno wyjścia.
 * Bez innerHTML — wszystko przez el() i textContent. Style wstrzykiwane na czas gry.
 *
 * Ważne: ekran rundy NIE pokazuje żadnego licznika ani paska postępu —
 * animacja lontu jest zapętlona i nie zdradza, kiedy nastąpi wybuch.
 */
import { el } from '../../core/dom.js';
import { t } from '../../core/i18n.js';

const STYLE_ELEMENT_ID = 'bomb-styles';

const STYLES = `
.bm-category-label {
  font-size: 0.85rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-align: center;
  color: var(--color-text-muted);
}

.bm-category {
  font-family: var(--font-game);
  font-size: clamp(1.8rem, 8vw, 2.6rem);
  font-weight: 700;
  line-height: 1.15;
  text-align: center;
  overflow-wrap: anywhere;
}

.bm-hint {
  font-size: 0.9rem;
  text-align: center;
  color: var(--color-text-muted);
}

.bm-redraw {
  display: flex;
  justify-content: center;
}

.bm-redraw .button {
  font-size: 0.9rem;
}

/* Ekran rundy: kategoria na środku, bomba z iskrą, mały przycisk przerwania. */
.bm-burning {
  min-height: calc(100dvh - 2 * var(--space-4));
  justify-content: center;
  gap: var(--space-5);
}

.bm-burning .bm-category {
  font-size: clamp(2.2rem, 11vw, 3.4rem);
}

.bm-bomb {
  position: relative;
  align-self: center;
  width: 7rem;
  height: 7rem;
  display: grid;
  place-items: center;
  font-size: 5rem;
  line-height: 1;
  animation: bm-shake 0.9s ease-in-out infinite;
}

/* Iskra na końcu lontu (prawy górny róg emoji bomby). */
.bm-spark {
  position: absolute;
  top: 0.2rem;
  right: 0.55rem;
  width: 1.1rem;
  height: 1.1rem;
  border-radius: 50%;
  background: radial-gradient(circle, #fff 0%, var(--color-accent) 45%, rgba(255, 120, 0, 0) 75%);
  box-shadow: 0 0 14px 6px color-mix(in srgb, var(--color-accent) 60%, transparent);
  animation: bm-spark 0.23s steps(2, end) infinite alternate;
}

@keyframes bm-spark {
  from {
    transform: scale(0.7) rotate(0deg);
    opacity: 0.75;
  }
  to {
    transform: scale(1.35) rotate(35deg);
    opacity: 1;
  }
}

@keyframes bm-shake {
  0%,
  100% {
    transform: rotate(-3deg);
  }
  50% {
    transform: rotate(3deg);
  }
}

.bm-abort {
  display: flex;
  justify-content: center;
}

/* Ekran wybuchu. */
.bm-boom {
  font-family: var(--font-game);
  font-size: clamp(4rem, 24vw, 7rem);
  font-weight: 700;
  line-height: 1;
  text-align: center;
  color: var(--color-accent);
  text-shadow: 0 0 30px color-mix(in srgb, var(--color-accent) 55%, transparent);
  animation: bm-boom 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) both;
}

.bm-boom-panel {
  align-items: center;
  text-align: center;
}

.bm-boom-hint {
  font-size: 1.15rem;
  font-weight: 700;
}

@keyframes bm-boom {
  from {
    transform: scale(0.3);
    opacity: 0;
  }
  to {
    transform: scale(1);
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bm-bomb,
  .bm-spark,
  .bm-boom {
    animation: none;
  }
}

/* Okno „Zakończyć grę?”. */
.bm-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: var(--space-4);
  background-color: rgba(4, 6, 14, 0.8);
  backdrop-filter: blur(4px);
}

.bm-dialog {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: min(420px, 100%);
  padding: var(--space-5);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background-color: var(--color-surface);
}
`;

/** Dodaje style gry do <head> (bez duplikatów). */
export function ensureStyles() {
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    return;
  }
  document.head.append(el('style', { id: STYLE_ELEMENT_ID, text: STYLES }));
}

/** Usuwa style gry z <head> (wywoływane w unmount()). */
export function removeStyles() {
  document.getElementById(STYLE_ELEMENT_ID)?.remove();
}

/** Przycisk wyjścia do HUB-a (ekrany przed rundą i po wybuchu). */
export function createExitFooter(onRequestExit) {
  return el('button', {
    class: 'button button--secondary button--block',
    type: 'button',
    text: t('games.bomb.exitFooter'),
    onClick: onRequestExit,
  });
}

/** Panel z etykietą „Kategoria” i samą kategorią. */
function createCategoryPanel(category) {
  return el('div', { class: 'panel' }, [
    el('p', { class: 'bm-category-label', text: t('games.bomb.categoryLabel') }),
    el('p', { class: 'bm-category', text: category }),
  ]);
}

/**
 * Ekran przed rundą: kategoria, „Inna kategoria” i „Start”.
 * @param {{
 *   category: string,
 *   canRedraw: boolean,
 *   onRedraw: () => void,
 *   onStart: () => void,
 * }} options
 * @returns {HTMLElement}
 */
export function renderReadyScreen({ category, canRedraw, onRedraw, onStart }) {
  return el('div', { class: 'stack' }, [
    createCategoryPanel(category),

    el('div', { class: 'bm-redraw' }, [
      el('button', {
        class: 'button button--secondary button--compact',
        type: 'button',
        text: canRedraw ? t('games.bomb.redraw') : t('games.bomb.noOther'),
        disabled: !canRedraw,
        onClick: onRedraw,
      }),
    ]),

    el('p', { class: 'bm-hint', text: t('games.bomb.volumeHint') }),

    el('button', {
      class: 'button button--primary button--block',
      type: 'button',
      text: t('games.bomb.start'),
      onClick: onStart,
    }),
  ]);
}

/**
 * Ekran rundy: tylko kategoria, bomba z iskrą i mały przycisk przerwania.
 * @param {{category: string, onAbort: () => void}} options
 * @returns {HTMLElement}
 */
export function renderBurningScreen({ category, onAbort }) {
  return el('div', { class: 'stack bm-burning' }, [
    el('p', { class: 'bm-category-label', text: t('games.bomb.categoryLabel') }),
    el('p', { class: 'bm-category', text: category }),
    el('div', { class: 'bm-bomb', role: 'img', 'aria-label': t('games.bomb.fuseLabel') }, [
      el('span', { 'aria-hidden': 'true', text: '💣' }),
      el('span', { class: 'bm-spark', 'aria-hidden': 'true' }),
    ]),
    el('p', { class: 'bm-hint', text: t('games.bomb.burningHint') }),
    el('div', { class: 'bm-abort' }, [
      el('button', {
        class: 'button button--secondary button--compact',
        type: 'button',
        text: t('games.bomb.abort'),
        onClick: onAbort,
      }),
    ]),
  ]);
}

/**
 * Ekran po wybuchu: „BUM!”, kto odpada, kategoria i „Następna runda”.
 * @param {{category: string, onNextRound: () => void}} options
 * @returns {HTMLElement}
 */
export function renderExplodedScreen({ category, onNextRound }) {
  return el('div', { class: 'stack' }, [
    el('div', { class: 'panel bm-boom-panel', role: 'alert' }, [
      el('p', { class: 'bm-boom', text: t('games.bomb.boom') }),
      el('p', { class: 'bm-boom-hint', text: t('games.bomb.boomHint') }),
    ]),
    createCategoryPanel(category),
    el('button', {
      class: 'button button--primary button--block',
      type: 'button',
      text: t('games.bomb.nextRound'),
      onClick: onNextRound,
    }),
  ]);
}

/**
 * Okno potwierdzenia wyjścia z gry.
 * @param {{
 *   title: string,
 *   message: string,
 *   confirmLabel: string,
 *   onConfirm: () => void,
 *   onCancel: () => void,
 * }} options
 * @returns {HTMLElement}
 */
export function renderConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }) {
  return el('div', { class: 'bm-overlay' }, [
    el(
      'div',
      {
        class: 'bm-dialog',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-labelledby': 'bm-dialog-title',
      },
      [
        el('h2', { class: 'panel__title', id: 'bm-dialog-title', text: title }),
        el('p', { class: 'bm-hint', text: message }),
        el('button', {
          class: 'button button--primary button--block',
          type: 'button',
          text: confirmLabel,
          onClick: onConfirm,
        }),
        el('button', {
          class: 'button button--secondary button--block bm-dialog__cancel',
          type: 'button',
          text: t('games.bomb.cancel'),
          onClick: onCancel,
        }),
      ],
    ),
  ]);
}
