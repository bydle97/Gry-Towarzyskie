/**
 * Zwijana instrukcja „Zainstaluj grę — działa bez internetu” na ekranie głównym.
 *
 * Pokazuje kroki dla telefonu, na którym ktoś ją czyta (iPhone/iPad albo Android;
 * na komputerze oba warianty). Gdy przeglądarka pozwala (Chrome/Edge), dochodzi
 * przycisk „Zainstaluj” z systemowym oknem instalacji. Nie pokazuje się w APK ani
 * w już zainstalowanej aplikacji.
 */
import { clear, el } from '../core/dom.js';
import { t } from '../core/i18n.js';
import {
  canPromptInstall,
  detectPlatform,
  isStandalone,
  promptInstall,
  shouldShowInstallHelp,
} from '../core/install.js';

/** Liczba kroków w tłumaczeniach (install.ios.N, install.android.N). */
const STEP_COUNTS = { ios: 3, android: 2 };

function createSteps(platform) {
  const items = [];
  for (let step = 1; step <= STEP_COUNTS[platform]; step += 1) {
    items.push(el('li', { text: t(`install.${platform}.${step}`) }));
  }

  return [
    el('h3', { class: 'install-help__subtitle', text: t(`install.${platform}Title`) }),
    el('ol', { class: 'install-help__steps' }, items),
  ];
}

/**
 * @param {{native: boolean}} options native = aplikacja działa jako APK
 * @returns {HTMLElement | null} null, gdy instrukcja jest zbędna
 */
export function createInstallHelp({ native }) {
  if (!shouldShowInstallHelp({ native, standalone: isStandalone() })) {
    return null;
  }

  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  const actions = el('div', { class: 'install-help__actions' });

  const root = el(
    'details',
    {
      class: 'panel install-help',
      // Okno „Zainstaluj” bywa gotowe dopiero chwilę po wczytaniu strony,
      // więc przycisk dokładamy przy każdym rozwinięciu.
      onToggle: () => {
        if (root.open) {
          renderActions();
        }
      },
    },
    [
      el('summary', { class: 'install-help__summary', text: t('install.title') }),
      el('p', { class: 'install-help__intro', text: t('install.intro') }),
      actions,
      platform === 'other' ? el('p', { class: 'install-help__note', text: t('install.otherNote') }) : null,
      ...(platform === 'android' ? [] : createSteps('ios')),
      ...(platform === 'ios' ? [] : createSteps('android')),
      el('p', { class: 'install-help__note', text: t('install.after') }),
    ],
  );

  function renderActions() {
    clear(actions);

    if (!canPromptInstall()) {
      return;
    }

    actions.append(
      el('button', {
        class: 'button button--primary button--block',
        type: 'button',
        text: t('install.button'),
        onClick: async () => {
          const installed = await promptInstall();

          if (installed) {
            root.remove();
          } else {
            clear(actions); // okna nie da się pokazać ponownie w tej wizycie
          }
        },
      }),
    );
  }

  return root;
}
