## 1. Правила

- [x] 1.1 `src/sim.js`: `createRun({ teach })`, флаг в забеге и в записи
- [x] 1.2 `src/levels/temple/script.js`: учебное замедление на первом `tell` в `fight`, снятие по кувырку или удару
- [x] 1.3 Тесты: замедление только при `teach`, один раз, снимается кувырком и ударом; бой с Тенью не меняется

## 2. Уроки

- [x] 2.1 `src/app/lessons.js`: `chooseLesson(state)` по решениям 2–7
- [x] 2.2 `src/main.js`: общий `done` на игру, вход для `chooseLesson`, `teach` для новой игры
- [x] 2.3 `src/app/screens.js`: тексты уроков по устройствам и два совета под списком кнопок
- [x] 2.4 Тесты `chooseLesson`: порядок, одна за раз, бег на лестнице, уворот, меч, повтор, луг не повторяет пролог

## 3. Цифры

- [x] 3.1 `src/main.js`, `src/metrics/`: `hits`, `rolls`, `run_s`, `hints` в `place_played`
- [x] 3.2 `npm run metrics`: новые поля проходят, ничего лишнего не уходит
- [x] 3.3 `docs/metrics.md`: новые поля

## 4. Проверка

- [x] 4.1 `npm test`, `npm run fights`, `npm run build && npm run smoke`, `check.py`
- [x] 4.2 В браузере: в новой игре на лестнице видна подсказка бега, во дворе — урок уворота и замедление (руками в `tools/play.py start --fresh`; отдельной части `check.py` нет)
- [x] 4.3 Руками в `tools/play.py`: пролог на клавиатуре, геймпаде и телефоне; кадры подсказок
- [x] 4.4 `docs/decisions.md`, `docs/testing.md`
