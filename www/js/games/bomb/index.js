/**
 * Gra „Bomba” — kategoria z puli Ping-ponga, pikająca bomba i wybuch po ukrytym,
 * losowym czasie (FUSE_MIN_MS–FUSE_MAX_MS). Gracze w kręgu po kolei wymieniają
 * rzeczy z kategorii; kto mówił przy wybuchu, odpada. Bez punktów i bez listy
 * odpadniętych — po wybuchu tylko „Następna runda” z nową kategorią.
 *
 * Fazy: loading → load-error | ready → burning → exploded → ready …
 * Okno „Zakończyć grę?” to nakładka (state.confirmDialog) nad bieżącą fazą.
 *
 * Runda jest przerywana (pikanie milknie, wraca ekran kategorii), gdy:
 *  - ktoś dotknie „Przerwij rundę”,
 *  - aplikacja zejdzie w tło (blokada ekranu, inna aplikacja) — żeby bomba nie
 *    wybuchła w kieszeni,
 *  - ktoś użyje gestu „wstecz” albo „Zakończ grę”.
 *
 * Imiona graczy nie są potrzebne: gra nie śledzi, kto odpadł.
 */
import { loadLines } from '../../core/content-loader.js';
import { drawNext, hasOther, redraw } from '../../core/content-pool.js';
import { SCREEN_CHANGE_GUARD_MS, clear, clearTapGuard, guardTaps } from '../../core/dom.js';
import { getLanguage, t } from '../../core/i18n.js';
import { vibrate } from '../../core/native.js';
import { playExplosion, startBeeping, stopAllSounds, unlockAudio } from '../../core/sound.js';
import { releaseWakeLock, requestWakeLock } from '../../core/wake-lock.js';
import { renderLoadErrorScreen, renderLoadingScreen } from '../../components/content-status.js';
import { FUSE_MAX_MS, FUSE_MIN_MS, beepIntervalAt, pickFuseDuration, refreshUsedKeys } from './engine.js';
import {
  createExitFooter,
  ensureStyles,
  removeStyles,
  renderBurningScreen,
  renderConfirmDialog,
  renderExplodedScreen,
  renderReadyScreen,
} from './ui.js';

/** Pula kategorii tej gry — osobna dla każdego języka (bez powtórek w sesji). */
const CATEGORY_POOL_ID = 'bomb';
const getCategoryPoolId = () => `${CATEGORY_POOL_ID}:${getLanguage()}`;
const getCategoryKey = (category) => category;

/** Wibracja przy wybuchu (ms). */
const VIBRATION_BOOM_MS = 600;

/** Blokada dotknięć po wybuchu — ludzie machają rękami, nie przeskakujmy rundy. */
const BOOM_GUARD_MS = 1200;

/**
 * @type {null | {
 *   container: HTMLElement,
 *   api: import('../../core/game-contract.js').GameApi,
 *   categories: string[],
 *   category: string,
 *   usedCategoryKeys: Set<string>,
 *   phase: 'loading' | 'load-error' | 'ready' | 'burning' | 'exploded',
 *   loadError: string,
 *   loadToken: number,
 *   fuseTimer: number,
 *   stopFuse: (() => void) | null,
 *   roundNumber: number,
 *   confirmDialog: null | {title: string, message: string, confirmLabel: string},
 *   lastScreenKey: string,
 *   exitCancelCallback: (() => void) | null,
 * }}
 */
let state = null;

const game = {
  id: 'bomb',
  nameKey: 'games.bomb.name',
  descriptionKey: 'games.bomb.description',
  icon: '💣',
  minPlayers: 3,
  maxPlayers: 20,

  howToPlay: {
    goalKey: 'games.bomb.goal',
    stepKeys: [
      'games.bomb.steps.1',
      'games.bomb.steps.2',
      'games.bomb.steps.3',
      'games.bomb.steps.4',
    ],
    tipKeys: ['games.bomb.tips.1', 'games.bomb.tips.2'],
  },
  howToPlayParams: { min: FUSE_MIN_MS / 1000, max: FUSE_MAX_MS / 1000 },

  /**
   * @param {HTMLElement} container
   * @param {string[]} _players imiona nie są potrzebne (gra nie śledzi graczy)
   * @param {import('../../core/game-contract.js').GameApi} api
   */
  mount(container, _players, api) {
    ensureStyles();

    state = {
      container,
      api,
      categories: [],
      category: '',
      usedCategoryKeys: new Set(),
      phase: 'loading',
      loadError: '',
      loadToken: 0,
      fuseTimer: 0,
      stopFuse: null,
      roundNumber: 0,
      confirmDialog: null,
      lastScreenKey: '',
      exitCancelCallback: null,
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    renderState();
    loadContent();
  },

  unmount() {
    extinguishFuse();
    stopAllSounds();
    releaseWakeLock();
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    setHubHeaderHidden(false);
    if (state) {
      clearTapGuard(state.container);
    }
    removeStyles();
    state = null;
  },

  /** Gest „wstecz” (core/router.js): przerywa rundę i pokazuje okno wyjścia. */
  requestExit(options) {
    requestExit(options);
  },
};

export default game;

/** Wczytuje kategorie (ten sam plik co Ping-pong) i losuje pierwszą. */
async function loadContent() {
  const sessionState = state;

  if (!sessionState) {
    return;
  }

  const token = sessionState.loadToken + 1;
  sessionState.loadToken = token;
  sessionState.phase = 'loading';
  sessionState.loadError = '';
  renderState();

  try {
    const categories = await loadLines('categories');

    if (state !== sessionState || sessionState.loadToken !== token) {
      return;
    }

    if (categories.length === 0) {
      showLoadError(t('games.bomb.loadEmpty'));
      return;
    }

    state.categories = categories;
    prepareRound();
  } catch (error) {
    if (state !== sessionState || sessionState.loadToken !== token) {
      return;
    }

    console.error('Nie udało się wczytać kategorii gry "Bomba":', error);
    showLoadError(t('games.bomb.loadError'));
  }
}

function showLoadError(message) {
  state.phase = 'load-error';
  state.loadError = message;
  renderState();
}

/**
 * Losuje kategorię z puli sesji, z pominięciem kategorii użytych w tej partii.
 * Po wyczerpaniu puli content-pool sam zaczyna nowy obieg.
 * @returns {string | null}
 */
function drawCategory() {
  const category = drawNext(
    getCategoryPoolId(),
    state.categories,
    getCategoryKey,
    state.usedCategoryKeys,
  );

  if (category !== null) {
    state.usedCategoryKeys.add(getCategoryKey(category));
  }

  return category;
}

/** Nowa runda: nowa kategoria i ekran „ready”. Po wyczerpaniu kategorii — nowy obieg. */
function prepareRound() {
  state.usedCategoryKeys = refreshUsedKeys(state.usedCategoryKeys, state.categories.length);
  state.category = drawCategory() ?? '—';
  state.roundNumber += 1;
  state.phase = 'ready';
  renderState();
}

/** „Inna kategoria” — tylko przed startem rundy. */
function redrawCategory() {
  if (!state || state.phase !== 'ready') {
    return;
  }

  const next = redraw(
    getCategoryPoolId(),
    state.categories,
    getCategoryKey,
    state.category,
    state.usedCategoryKeys,
  );

  if (!next) {
    return;
  }

  state.usedCategoryKeys.add(getCategoryKey(next));
  state.category = next;
  renderState();
}

/**
 * „Start”: odblokowanie dźwięku (wymaga gestu), pikanie (coraz szybsze, od 25 s stałe) i ukryty timer wybuchu.
 * Drugie dotknięcie nic nie robi, bo faza jest już inna niż „ready”.
 */
function startRound() {
  if (!state || state.phase !== 'ready' || state.confirmDialog) {
    return;
  }

  unlockAudio();
  state.phase = 'burning';
  state.stopFuse = startBeeping(beepIntervalAt);
  state.fuseTimer = window.setTimeout(explode, pickFuseDuration());
  void requestWakeLock();
  renderState();
}

/** Gasi lont: zatrzymuje timer wybuchu i pikanie (bez zmiany fazy). */
function extinguishFuse() {
  if (!state) {
    return;
  }

  window.clearTimeout(state.fuseTimer);
  state.fuseTimer = 0;

  if (state.stopFuse) {
    state.stopFuse();
    state.stopFuse = null;
  }
}

/** Przerwanie rundy: pikanie milknie, wraca ekran tej samej kategorii. */
function cancelRound() {
  if (!state || state.phase !== 'burning') {
    return;
  }

  extinguishFuse();
  releaseWakeLock();
  state.phase = 'ready';
  renderState();
}

/** Wybuch: dźwięk, wibracja, ekran „BUM!” i dłuższa blokada dotknięć. */
function explode() {
  if (!state || state.phase !== 'burning') {
    return;
  }

  extinguishFuse();
  playExplosion();
  vibrate(VIBRATION_BOOM_MS);
  releaseWakeLock();
  state.phase = 'exploded';
  renderState();
  guardTaps(state.container, BOOM_GUARD_MS);
}

function goToNextRound() {
  if (!state || state.phase !== 'exploded') {
    return;
  }

  prepareRound();
}

/** Gdy aplikacja schodzi w tło w trakcie rundy, runda jest przerywana. */
function handleVisibilityChange() {
  if (document.hidden) {
    cancelRound();
  }
}

/** W trakcie rundy chowamy pasek HUB-a — na ekranie ma być tylko kategoria. */
function setHubHeaderHidden(hidden) {
  const header = document.querySelector('.app-header');
  if (header) {
    header.hidden = hidden;
  }
}

/**
 * Okno „Zakończyć grę?” (przycisk w grze albo gest „wstecz”).
 * Trwająca runda jest najpierw przerywana, żeby bomba nie pikała pod oknem.
 * @param {{onCancel?: () => void}} [options]
 */
function requestExit({ onCancel } = {}) {
  if (!state) {
    return;
  }

  cancelRound();

  if (typeof onCancel === 'function') {
    state.exitCancelCallback = onCancel;
  }
  if (state.confirmDialog) {
    return;
  }

  state.confirmDialog = {
    title: t('games.bomb.exitTitle'),
    message: t('games.bomb.exitMessage'),
    confirmLabel: t('games.bomb.exitConfirm'),
  };
  renderState();
}

/** Użytkownik został w grze — informujemy router (jeśli okno otworzył gest „wstecz”). */
function notifyExitCancelled() {
  const callback = state.exitCancelCallback;
  state.exitCancelCallback = null;

  if (typeof callback === 'function') {
    callback();
  }
}

function renderState() {
  if (!state) {
    return;
  }

  const { container } = state;

  if (state.confirmDialog) {
    if (container.querySelector('.bm-overlay')) {
      return;
    }
    const overlay = renderConfirmDialog({
      ...state.confirmDialog,
      onConfirm: () => state.api.exit(),
      onCancel: () => {
        state.confirmDialog = null;
        container.querySelector('.bm-overlay')?.remove();
        notifyExitCancelled();
      },
    });
    container.append(overlay);
    overlay.querySelector('.bm-dialog__cancel')?.focus();
    return;
  }

  setHubHeaderHidden(state.phase === 'burning');
  clear(container);
  window.scrollTo(0, 0);

  // Nowy ekran (faza albo runda) — krótka blokada dotknięć przed „przeklikaniem”.
  const screenKey = `${state.phase}:${state.roundNumber}`;

  if (screenKey !== state.lastScreenKey) {
    state.lastScreenKey = screenKey;
    guardTaps(container, SCREEN_CHANGE_GUARD_MS);
  }

  if (state.phase === 'loading') {
    container.append(renderLoadingScreen());
    container.append(createExitFooter(requestExit));
    return;
  }

  if (state.phase === 'load-error') {
    container.append(
      renderLoadErrorScreen({
        message: state.loadError,
        onRetry: loadContent,
        onExit: () => state.api.exit(),
      }),
    );
    return;
  }

  if (state.phase === 'ready') {
    container.append(
      renderReadyScreen({
        category: state.category,
        canRedraw: hasOther(
          getCategoryPoolId(),
          state.categories,
          getCategoryKey,
          state.category,
          state.usedCategoryKeys,
        ),
        onRedraw: redrawCategory,
        onStart: startRound,
      }),
    );
    container.append(createExitFooter(requestExit));
    return;
  }

  if (state.phase === 'burning') {
    container.append(renderBurningScreen({ category: state.category, onAbort: cancelRound }));
    return;
  }

  container.append(renderExplodedScreen({ category: state.category, onNextRound: goToNextRound }));
  container.append(createExitFooter(requestExit));
}
