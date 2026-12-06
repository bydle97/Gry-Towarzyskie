# Gra „Bomba” i ukrycie Wampira — projekt

Data: 2026-12-06. Gałąź: `gra-bomba`.

## Po co
Szybka, głośna gra imprezowa w stylu reszty aplikacji (Na oko, W pół słowa, Ping-pong).
Wampir na razie nie pasuje stylistycznie, więc znika z menu, ale jego kod zostaje.

## Jak się gra (ustalone z autorem)
- Aplikacja losuje kategorię z tej samej puli co Ping-pong (`www/data/<język>/categories-ping-pong.txt`).
- Po starcie gracze po kolei w kręgu wymieniają rzeczy z kategorii. Słychać palący się lont.
- Po losowym czasie 25–35 s jest wybuch (dźwięk). Kto akurat mówił, odpada z rundy.
- W trakcie rundy nic nie trzeba klikać; na ekranie jest tylko kategoria (bez licznika czasu).
- Bez punktów i bez zapamiętywania, kto odpadł: po wybuchu „Następna runda” z nową kategorią.

## Cele / nie-cele
- Cel: osobna gra z własną kartą w HUB-ie, instrukcją, kolorem; działa offline, PL i EN.
- Nie-cel: punktacja, lista odpadniętych, zwycięzca, ustawianie czasu przez graczy.
- Anty-cel: widoczny lub przewidywalny czas wybuchu (zabija napięcie); cudze nagrania dźwięków.

## Podejścia (wybrane: A)
- **A. Osobna gra `bomb`** — własny folder `www/js/games/bomb/`, wspólny jest tylko plik kategorii. Wybrane przez autora.
- B. Tryb w Ping-pongu — odrzucone: Ping-pong jest zbudowany wokół drużyn i zegara szachowego, trzeba by obchodzić podział na drużyny, instrukcja opisywałaby dwie gry, a Bomba byłaby niewidoczna w HUB-ie.

## Ustalenia techniczne (decyzje Claude'a, do korekty)
- Id `bomb`, nazwa PL „Bomba”, EN „Bomb”; gracze 3–20 (kontrakt wymaga min. 1; imion gra nie używa).
- Przebieg: ekran kategorii („Inna kategoria”, „Start”) → runda (duża kategoria, animacja lontu, brak licznika, mały przycisk „Przerwij” na wypadek telefonu itp.) → wybuch (dźwięk, wibracja, ekran „BUM!”) → „Następna runda” / „Zakończ grę”.
- Czas: równomiernie losowany z [25 000, 35 000] ms przez `core/random.js`, w czystej funkcji w `engine.js` (test w Node: `tools/test-bomb.mjs`).
- Dźwięki generowane w kodzie przez Web Audio API (`www/js/core/sound.js`): lont = przefiltrowany szum z losowymi trzaskami, stała głośność (bez przyspieszania, żeby nie zdradzać końca); wybuch = niski szum z opadającym filtrem i obwiednią. Zero plików audio, zero zależności. Kontekst audio odblokowany dotknięciem „Start”.
- Blokada wygaszania ekranu w trakcie rundy (`core/wake-lock.js`), wibracja przy wybuchu (`core/native.js`).
- Kategorie losowane przez `core/content-pool.js` bez powtórek w sesji, tak jak w Ping-pongu.
- Wygląd: istniejąca czcionka Barlow Condensed (bez nowych plików czcionek), akcent żółty jak iskra lontu (#ffd23f; bursztyn #ffb347 jest już kolorem HUB-a), kontrast ≥ 4,5:1 na tle aplikacji; kolory pochodne z `var(--color-accent)`.
- Wyjście z rundy: przycisk wstecz / „Zakończ grę” zatrzymuje dźwięk i timer (unmount sprząta wszystko).

## Wampir
- Usunięty z `RAW_GAMES` i importów w `www/js/core/games-registry.js` (z komentarzem, jak go przywrócić).
- Pliki `www/js/games/sect/`, klucze tłumaczeń, style w `themes.css`, `tools/test-vampire.mjs` i `docs/ROLE.md` zostają bez zmian.
- CLAUDE.md: notka, że Wampir jest ukryty.

## Zostawione budującemu
Dokładne brzmienie tekstów instrukcji, wygląd animacji lontu, parametry syntezy dźwięku (do odsłuchania w przeglądarce).

## Zmiana po odsłuchu (2026-12-06)

Syk lontu zastąpiony pikaniem (`startBeeping` w `core/sound.js`). Tempo zależy od czasu od startu rundy (`beepIntervalAt` w `engine.js`): pierwsze 10 s wolno (co 1 s), potem co 5 s szybciej (650, 420, 280 ms), a od 25 s (FUSE_MIN_MS) do wybuchu stałe najszybsze tempo (170 ms), żeby pikanie nie zdradzało, kiedy bomba wybuchnie. Huk wybuchu bez zmian.
