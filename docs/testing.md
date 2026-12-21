# Как проверять игру

Здесь все проверки игры. Одна строка — одна команда. Сначала `npm ci`.

## Что запускать и когда

| Когда | Команда | Что проверяет |
|---|---|---|
| После любой правки | `npm test` | Правила, прыжок, враги, храм, сохранения, темп кадров, лаборатория. Меньше 10 секунд |
| Правка врагов, боя или уровня | `npm run fights` | Все боты против всех врагов на 20 зёрнах. Печатает победы, урон, длину каждого шага |
| Правка звука | `npm run listen` | Каждая сцена и каждый звук в WAV в `.local/listen/`: пик, громкость, клиппинг, тишина. `music-*`: каждая петля через свой стык, как игра склеивает куски; пауза на стыке роняет проверку. Слушать некому: агент читает цифры |
| Перед PR | `npm run build`, потом `npm run smoke` | Игра грузится в Chromium и WebKit, ходит, прыгает, бьёт, ставится на паузу |
| Перед PR, вся игра | `uv run --no-project --with playwright python check.py` | Весь луг клавиатурой, геймпадом и пальцем |
| Сыграть руками или агентом | `npm run play -- start`, потом `look`, `do`, `stop` | Настоящая игра в браузере. Игра ждёт между командами |
| Скорость на этом компьютере | `npm run bench` | Кадры в секунду, пропуски, самая долгая пауза. Размеры из `tools/devices.json` |
| Скорость на любом устройстве | открыть `/?lab=bench` | Игра сама проходит храм, берег и луг, меряет каждый участок и пишет худший из ответов: «Steady», «Almost steady» или «Not steady» |
| Что тормозит видеокарту | открыть `/?lab=bench&card` | Около минуты. Два неподвижных места (лестница храма, трава луга) рисуются разными способами по 3 секунды: пустой кадр, полный, «живой» (место обновляется как в игре: тела, трава, эффекты), «живой» с плывущей камерой (игра шлёт видеокарте новые списки травы, частицы, плащ), только мир (без сглаживания и обработки), только обработка (без мира), мир дважды, нижний уровень. Для каждого: кадры в секунду, пропуски, время JS, время видеокарты на кадр и число вызовов рисования. Полный кадр в начале и в конце показывает, не замедлился ли нагретый телефон. Пустой кадр показывает, теряет ли кадры сам браузер |

На каждый PR GitHub сам запускает `npm test`, `npm run fights`, сборку и `smoke` (файл `.github/workflows/check.yml`). Скорость там не меряется: у GitHub нет видеокарты.

## Боты и инспектор

Боты — это простые игроки в `src/lab/bots.js`. Они видят только то, что видит человек:

- `careful` — внимательный игрок. Видит знак удара через 0,22 секунды.
- `clumsy` — новичок. Смотрит по сторонам, отвечает поздно и иногда забывает увернуться.
- `masher`, `chaser`, `circler`, `dasher` — бьют, бегут, кружат, всё время делают рывок.
- `idle` — стоит на месте.
- `walker` — проходит уровень целиком.
- `explorer` — только луг. Знает дорогу к трём секретам: режет кусты у ниши, поднимается на башню, прыгает по камням в море и открывает все три сундука. Потом проходит луг, как `walker`. `npm run fights` гоняет его на лугу и пишет ошибку, если на каком-то зерне он не открыл сундук или не дошёл до конца.

Инспектор (`src/lab/inspect.js`) смотрит каждый шаг игры и ничего не меняет. Он проверяет:

- у каждого удара было полное предупреждение;
- удар попал туда, где был знак;
- от удара можно было уйти;
- нападают не больше двух врагов сразу;
- никто не стоит в стене и не застрял.

Если что-то не так, `npm run fights` пишет правило, бота, зерно и шаг. По ним ошибку можно повторить. Например, `node tools/fights.mjs --fight meadow --bot careful --seeds 7` проверит первые семь зёрен уровня.

## Запись игры

`src/lab/record.js` пишет игру: начало и все нажатия. Запись проигрывается шаг в шаг. Найденную ошибку можно сохранить как запись и сделать из неё тест.

- `uv run tools/play.py save-recording NAME` сохраняет последние 60–90 секунд игры в `.local/play/recordings/NAME.json` (или с начала, если игра короче). Будет виден путь, число вызовов игры и время записи. Перезапись только с `--force`.
- `node tools/replay.mjs .local/play/recordings/NAME.json` проигрывает запись в Node. Пишет `same` при совпадении. Иначе пишет, между какими вызовами запись разошлась: контрольная точка есть через каждые 60 вызовов. Пишет ошибки инспектора. При несовпадении или ошибке возвращает код 1.
- Запись знает свою версию. Сейчас это версия 3: в ней есть кусты, сердца на земле, Ward Stone и пул подарков. Записи версии 2 и более ранних игра не проигрывает и прямо об этом пишет; такую запись нужно сделать заново.
  Точное совпадение гарантируется для Chromium/Chrome и Node. В WebKit результаты `Math` могут чуть отличаться.

## Скорость на Mac

На Mac нужны Node.js, `uv`, Chrome и браузеры Playwright. Установить браузеры можно командой `uv run --no-project --with playwright==1.66.0 playwright install chromium webkit`. Все проверки запускают браузер без окна (headless).

- `RUIN_MAC_HOST` — адрес Mac для входа по SSH. Задаётся на компьютере, с которого запускается тест.
- `RUIN_MAC_DIR` — папка на Mac для замеров. По умолчанию `~/src/ruin-isle-bench/lab`. Каждый запуск создаёт свою подпапку и удаляет её после работы.
- На Mac одновременно идёт только один такой замер. Второй сразу останавливается и пишет, что Mac уже занят. Другие проверки в браузере он ждёт до 10 минут.
- `npm run bench -- --device mac-chrome-desktop,mac-webkit-desktop` — замер на Mac.

## Чему не верить

- Размер телефона в браузере компьютера — это не телефон.
- Playwright WebKit — это не Safari.
- Скорость на настоящем iPhone мы не меряли. Её меряет человек по ссылке `/?lab=bench`.

## Что чем проверено

| Механика | Проверка |
|---|---|
| Ходьба | `sim.test.js`: «walking stays on land…»; `check.py`; `smoke` |
| Прыжок | `sim-jump.test.js`: высота, длина, ранние и поздние нажатия; `smoke` |
| Падение в провал | `sim-jump.test.js`: «the hole takes a walker…»; `sim-temple.test.js` |
| Заросли у западной скалы | `sim-secrets.test.js`: в нишу ведёт только горло, кусты не пускают ни шагом, ни рывком, ни прыжком; после среза сундук `thicket` открывается |
| Камни в море | `sim-secrets.test.js`: прыжки на бегу туда и обратно, каждый промежуток короче прыжка; падение с каждого камня стоит сердце и ставит на этот камень; с последним сердцем — поражение; провал только между камнями |
| Башня и вид с неё | `sim-secrets.test.js`: подъём пешком и спуск, путь не срезать с земли и не покинуть с верха; камера не упирается в ствол, наверху отходит и смотрит на храм, после спуска обычная; `play.py look` наверху |
| Сундуки секретов | `sim-secrets.test.js`: открываются, только если герой стоит на их полу, не в прыжке и не в падении; сохранение и повтор после каждого секрета, также до зеркал |
| Все секреты проходимы | `npm run fights`: `explorer` открывает три сундука на всех 20 зёрнах; `sim-secrets.test.js` |
| На тропе всегда что-то рядом | `sim-secrets.test.js`: от каждого метра тропы не дальше 25 м до куста, секрета или его знака |
| Рывок | `sim.test.js`: «dash distance…»; `sim-jump.test.js`: рывок в воздухе |
| Три удара мечом | `sim.test.js`: «strike chain…», «strike assists…» |
| Знаки и попадания | инспектор в `npm run fights`; `lab.test.js` ловит шесть подложенных ошибок |
| Слизень: прыжок | `fights`: `blob-hop` |
| Разбойник: удар | `fights`: `raider-cut` |
| Кабан: разбег и удар о стену | `fights`: `tusker-charge`, `tusker-crash` |
| Страж: удар, взмах, камни, усталость | `fights`: `warden-slam`, `warden-sweep`, `warden-stones`; `sim.test.js` |
| Тень-разбойник храма | `fights`: `shade-cut`, `temple-waves` |
| Тень: удар, низкий взмах, последний удар | `fights`: `shadow-slam`, `shadow-sweep`, `shadow-last`; `sim-temple.test.js` |
| Очередь нападения | `sim.test.js`: «two attack tokens…»; инспектор |
| Сердца и повтор | `sim.test.js`: «a hit costs one heart…»; `check.py keys` (одно падение) |
| Зеркала | `sim.test.js`: «the mirror trace…»; `check.py` |
| Ворота | `sim.test.js`; `sim-temple.test.js` (двор и дым) |
| Сундуки и каждый подарок | `sim.test.js`: «cards freeze offers…»; `check.py`; `smoke` |
| Кусты | `sim-meadow-gifts.test.js`: место, срез, стена, твёрдость, повтор и смена шага; три старые записи |
| Сердце из куста | `sim-meadow-gifts.test.js`: зерно, шанс, касание, срок, прыжок, повтор и смертельный удар |
| Сундуки по имени | `sim-meadow-gifts.test.js`: старый пул, пятый сундук, ворота и испорченное сохранение |
| Ward Stone | `sim-meadow-gifts.test.js`: удар, защита, повторный удар, падение и пролог |
| Fleet Foot | `sim-meadow-gifts.test.js`: два рывка через 30 шагов (обычно 54) |
| Green Luck | `sim-meadow-gifts.test.js`: шанс сердца из куста и врага; здоровье героя |
| Seeker's Chime | `sim-meadow-gifts.test.js`: выбор и сохранение подарка; `meadow-gifts-view.test.js`: цель огонька и тишина без сундуков секретов; свет и звон — `play.py look`, `play.py sound` |
| Бой с подарками | `npm run fights`: 0, 2 и 5 подарков в боях двух волн двора и со Стражем; удар, который принял Ward Stone, инспектор проверяет как обычный. Ошибку повторяет `node tools/fights.mjs --fight court-wave-1 --bot masher --seeds 7 --loadout 2` |
| Осыпь лестницы и молния, с которой она начинается | `sim-temple.test.js`: «the stairs crumble…» |
| Четыре огня | `sim-temple.test.js`: «a careful player and a clumsy one…» |
| Пролог от лестницы до моря | `sim-temple.test.js`; `fights`: уровень `temple`; `check.py temple ftue` |
| Подъём по лестнице пальцем | `check.py temple_touch` |
| Сохранения | `sim-levels.test.js`; `sim-temple.test.js`: «each temple step survives JSON…»; `save.test.js`: «the save round-trips and broken values count as none»; `check.py ftue second pause` |
| Запись игры | `lab.test.js`: «a recording replays tick for tick» |
| Пауза | `check.py focus pause`; `smoke`; `flow.test.js`: «pause and settings return to the place they came from» |
| Темп кадров | `pace.test.js`; `npm run bench`; `/?lab=bench` |
| Первый запуск (FTUE) | `check.py ftue` (весь пролог клавиатурой, вода, берег, меню; картинка стоит до первого нажатия); `check.py second`; `flow.test.js`: «first launch goes from the prologue through the water and the shore to the meadow» |
| Пропуск | `check.py skip` (удержание Enter в прологе; одно нажатие на берегу); `smoke ftue` (первый запуск до меню через удержание Enter); `flow.test.js`: «skip works from every step of the prologue and from its pause and settings» |
| Берег | `check.py ftue skip`; `flow.test.js`: «first launch goes from the prologue through the water and the shore to the meadow» |
| Главное меню | `check.py menu second pause keys`; `flow.test.js`: «second launch opens the menu and continue restores the checkpoint» |
| Настройки | `check.py second pause menu`; `flow.test.js`: «pause and settings return to the place they came from»; `save.test.js`: «the save round-trips and broken values count as none» |
| Звук после первого нажатия | `smoke: sound`; `play.py sound` (сцена музыки, все звуки, которые прозвучали, и какие петли играют) |
| Живность луга: птицы, бабочки, рыба | `meadow-life.test.js`: места посадки у тропы, посадка не ближе 10 м от героя, рыба только у западного и южного берега; `sound.test.js`: звуки `birds` и `splash`; `play.py look` и `play.py sound` у стайки и у берега; `__lab.draws()` во время всплеска: на всю живность не больше 4 вызовов |
| Музыка: петля на сцену, куски встык, переходы, отказ петли | `music.test.js` |
| Скорость всего первого запуска | `npm run bench`, `/?lab=bench`: осыпь и прыжок на лестнице, двор, четыре огня, Тень, падение, берег и луг; время за тёмной водой считается отдельно |
| Потеря картинки (lost context) | `check.py lost` (после перезагрузки игра идёт с сохранённого шага `puzzle`); `flow.test.js`: «a lost graphics context reloads into the checkpoint» |
| Перезагрузка страницы | `check.py reloads`: в прологе, на берегу и на лугу после checkpoint игра возвращается туда же |
