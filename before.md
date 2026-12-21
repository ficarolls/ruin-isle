# Луг до изменений (задача 1.1)

База: 56bda63 (game/living-meadow после слияния с main 61272d8).

- Бой: `fights-before.txt` (`npm run fights`). Ошибок правил нет. Известное: Warden на лугу падает от `masher` (18/20), docs/known-issues.md, правило 1.
  Court-wave-1, court-wave-2, story-warden, все боты, 20 зёрен: 356/420 побед, в среднем 1,6 сердца урона.
- Скорость, этот компьютер (RTX 2080, Chrome 158): `bench2-pc-before.json`, `bench3-base-1.json`, `bench3-base-3.json`.
  pc-desktop Steady 0,00 %; pc-phone Steady 0,00 %; pc-slow (CPU x4) Steady 0,12–0,22 %.
- Скорость, Mac автора: `bench-mac-before.json`. Chrome desktop Almost steady 0,04 %; WebKit desktop Steady 0,12 %; WebKit phone Steady 0,21 %.
- Вызовы рисования базы отдельно не записаны. Камни руин на базе — один вызов около 47k треугольников (мир + тень), по замеру ветки секретов.

Размер телефона — не телефон. Playwright WebKit — не Safari. iPhone не мерился.
