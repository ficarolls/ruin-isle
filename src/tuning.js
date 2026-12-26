export const TUNING = {
  hero: { speed: 5.5, sprint: 8, haste: 12, ramp: 5, radius: .35, hearts: 5, immune: 54 },
  sword: {
    times: [[5, 6, 9], [5, 6, 9], [7, 6, 17]],
    quick: [[4, 5, 7], [4, 5, 7], [6, 5, 13]],
    damage: [10, 10, 20], arcs: [120, 120, 200], freeze: [3, 3, 6],
    reach: 2.2, advance: .3, aimRange: 2.8, aimAngle: 50
  },
  dash: { distance: 3.6, time: 30, airTime: 12, guard: 21, cooldown: 54 },
  jump: { apex: 1.25, air: 40, grace: 6, keep: 8, low: .35, hard: 9 },
  fall: { depth: .35, ticks: 36, margin: .8, immune: 30 },
  blob: { hp: 20, radius: .35, speed: 2.7, range: 2.1, tell: 52, reach: .9, recover: 38 },
  raider: { hp: 40, radius: .45, speed: 3.5, range: 2.1, tell: 57, reach: 2, arc: 100, recover: 48 },
  shade: { hp: 250, radius: .45, speed: 3.5, range: 2.1, tell: 57, reach: 2, arc: 100, recover: 48, leash: 9.55 },
  // The vigil's crowd: a husk falls to one blow of a burning sword, a soldier holds two and falls to the third.
  // Those not striking keep a ring of `ring` metres round the hero and circle it. Each blow: the distances it is
  // chosen at, its warning (one time a swing), its shape and its harm (see `harm`). Decision 17 of the last-keeper design.
  husk: { hp: 20, radius: .4, speed: 4, recover: 44, crowd: true, ring: [3, 5], attacks: {
    claw: { near: 0, far: 1.9, times: [56], kind: 'sector', reach: 1.7, arc: 100, harm: 'light' },
    flurry: { near: 0, far: 1.9, times: [58, 74], kind: 'sector', reach: 1.7, arc: 90, turns: [-40, 40], harm: 'light' },
    pounce: { near: 2.6, far: 4.6, times: [54], kind: 'circle', reach: .9, leap: 22, harm: 'medium', rest: 150 }
  } },
  soldier: { hp: 70, big: true, radius: .55, speed: 3.4, recover: 50, crowd: true, ring: [3.4, 5], attacks: {
    cleave: { near: 0, far: 2.3, times: [58], kind: 'sector', reach: 2.3, arc: 120, harm: 'heavy' },
    thrust: { near: 2.5, far: 4.6, times: [58], kind: 'line', reach: 4.5, width: .45, step: 1, lunge: 10, harm: 'medium', rest: 240 },
    spin: { near: 0, far: 2.3, times: [62], kind: 'circle', reach: 2.3, around: true, harm: 'heavy' }
  } },
  // The meadow's foes on the isle (isle-meadow): two blows each, told apart by body, glint and sound. White can be
  // answered by a counter, violet only escaped. Each keeps a ring round the hero and steps in to strike. A wind-up
  // of at least 52 ticks leaves the hero his reaction and a way out (enemies.js crowdEscape).
  blot: { hp: 20, radius: .36, speed: 3, recover: 40, crowd: true, ring: [2.2, 3.6], attacks: {
    bite: { near: 0, far: 1.5, times: [52], kind: 'sector', reach: 1.3, arc: 110, harm: 'light', glint: 'white' },
    slam: { near: 1.6, far: 4.2, times: [62], kind: 'circle', reach: 1.1, leap: 24, harm: 'medium', glint: 'violet', rest: 140 }
  } },
  slasher: { hp: 40, radius: .45, speed: 3.6, recover: 46, crowd: true, ring: [2.8, 4.4], attacks: {
    slash: { near: 0, far: 2.3, times: [54], kind: 'sector', reach: 2.15, arc: 120, harm: 'light', glint: 'white' },
    bash: { near: 1.2, far: 3.4, times: [58], kind: 'line', reach: 3, width: .9, step: 1.6, lunge: 10, harm: 'medium', glint: 'violet', rest: 160 }
  } },
  tusk: { hp: 60, big: true, radius: .6, speed: 3.1, recover: 52, crowd: true, ring: [3.6, 6], attacks: {
    gore: { near: 0, far: 2.6, times: [54], kind: 'sector', reach: 2.4, arc: 80, harm: 'medium', glint: 'white' },
    charge: { near: 3.5, far: 10, times: [64], kind: 'line', reach: 9, width: 1, step: 6.5, lunge: 16, harm: 'heavy', glint: 'violet', rest: 220 }
  } },
  // Orrin in memory 1: the teacher. One blow, white, slow enough to learn to meet it; nothing hurts him.
  orrin: { hp: 1e6, radius: .45, speed: 2.2, recover: 70, crowd: true, ring: [2, 2.8], attacks: {
    teach: { near: 0, far: 2.6, times: [66], kind: 'sector', reach: 2.2, arc: 110, harm: 'light', glint: 'white' }
  } },
  // The forest's foes (isle-forest; rules of their own in src/levels/isle/forest/foes.js). The thornling rolls at the
  // hero along a line (white: a counter sends it back into its own) and shoots needles all round close by (violet);
  // the pretender stands as a tree, then strikes with two branches crosswise (white) or roots all round (violet).
  thornling: { hp: 30, radius: .45, speed: 3.2, recover: 44, crowd: true, ring: [3.2, 6], attacks: {
    roll: { near: 3, far: 9, times: [54], kind: 'line', reach: 10, width: .9, step: 8, lunge: 14, harm: 'light', glint: 'white', rest: 120 },
    needles: { near: 0, far: 2.4, times: [58], kind: 'circle', reach: 2.6, around: true, harm: 'light', glint: 'violet' }
  } },
  pretender: { hp: 60, radius: .6, speed: 3.2, recover: 50, crowd: true, ring: [2.4, 4], attacks: {
    cross: { near: 0, far: 2.4, times: [56, 70], kind: 'sector', reach: 2.6, arc: 140, turns: [-30, 30], harm: 'light', glint: 'white' },
    roots: { near: 0, far: 3, times: [60], kind: 'circle', reach: 3, around: true, harm: 'medium', glint: 'violet', rest: 150 }
  } },
  // What a blow with a harm does where nobody dies: how far it throws the hero, how long he cannot walk (`still`) or
  // act at all (`down`), and how many fourteenths of the Dawn's charge he loses.
  harm: {
    light: { push: .25, still: 10, charge: 1 }, medium: { push: 1.1, still: 16, charge: 2 },
    heavy: { push: 2, still: 22, charge: 4 }, crush: { push: .6, down: 40, charge: 7 }
  },
  tusker: { hp: 50, big: true, radius: .6, speed: 3, range: 3.7, tell: 54, reach: 8, width: .65, charge: 11, crash: 72, recover: 48 },
  warden: {
    hp: 420, big: true, radius: .85, speed: 2.2, wake: 110, recover: 36, tired: 132, vulnerable: 1.5,
    slam: { tell: 60, reach: 2.4 }, sweep: { tell: 63, reach: 3, arc: 180 },
    stones: { times: [54, 90, 126], distances: [1.8, 3.8, 5.8], reach: 1 }
  },
  colossus: {
    hp: 850, radius: 2.8, speed: 0, wake: 270, open: 95, vulnerable: 1.25, range: 8, reaction: 26,
    kneel: 240, finish: 150, deadline: 4200,
    fist: { tell: 64, reach: 3, ahead: 6.5, far: 8.2, harm: 'crush' },
    sweep: { tell: 64, reach: 7.5, far: 7.5, harm: 'crush' },
    stomp: { times: [60, 84], reach: [2.7, 3], ahead: [4, 6.5], far: 8, harm: 'crush' }
  },
  king: {
    hp: 2500, radius: 1.4, leash: 38, gap: 240, loss: 1500, deadline: 6600,
    // He comes down himself after `come` ticks if the Keeper has not climbed; a deep step from the door every `stepEvery`.
    // catch: the hammer's taking, a small film of 4.2 s (its beats: src/levels/vigil/takings.js).
    come: 1500, stepEvery: 75, catch: 252, fade: 60, still: 60, wake: 120,
    // While the row of fires shows a loss (1.6 s) none of his blows lands and he waits before the next.
    spare: 96,
    // Risen, he stands where he rose this long before he moves or strikes.
    stance: 48,
    lateKneel: 120, rage: { speed: 1.25, tell: .95, link: .85 },
    breath: { harm: 'medium', tell: 60, reach: 9.5, arc: 56, far: 9, weight: 2, open: 60 }
  },
  shadow: {
    hp: 2000, radius: 1.1, speed: 2.6, stride: 4.6, leash: 10.5, wake: 360, recover: 20, chain: 4, link: .35, vulnerable: 1.5, reaction: 26,
    // Each blow it lands puts out a part of the sword's fire; with the fire out it breaks the sword.
    flame: 5, roar: 100, kneel: 600, rage: { speed: 1.25, tell: .75, link: .85 },
    // near, far: how far the hero may be; short: how far ahead of the body the blow lands; open: how long it stands open after it.
    rake: { harm: 'light', tell: 42, reach: 3.5, arc: 140, step: 1.4, far: 4.2, weight: 4 },
    back: { harm: 'light', tell: 28, reach: 3.5, arc: 140, step: 1.2, far: 5 },
    crush: { harm: 'heavy', tell: 36, reach: 2.6, short: 2, step: 1.2, far: 5.5, open: 72 },
    sweep: { harm: 'medium', tell: 50, reach: 9, far: 7, weight: 1.6 },
    leap: { harm: 'heavy', tell: 50, reach: 2.8, short: 1.4, step: 12, far: 14, weight: 2, open: 51 },
    rush: { harm: 'heavy', tell: 48, width: .95, claw: 2.6, short: 1.6, step: 9, near: 3.6, far: 11, weight: 3, open: 56 },
    breath: { harm: 'medium', tell: 50, reach: 9.5, arc: 56, far: 9, weight: 2, open: 60 },
    pillars: { harm: 'medium', times: [74, 90, 106, 122], reach: 1.5, spread: 3.2, far: 14, weight: 3, phase: 2, open: 54 },
    last: { harm: 'crush', tell: 60, reach: 3, short: 1.9, pace: .35 }
  },

  // Waves of the square: their sizes, the soldiers among them, how long the bowls let a wave live, the pause between.
  vigil: {
    waves: [{ husk: 12, soldier: 0 }, { husk: 18, soldier: 0 }, { husk: 22, soldier: 2 }],
    wave: 2400, pause: 150, spawnGap: 4, bridge: 2400, enter: 3, passage: 2022,
    // The first six shades meet the Keeper on the bridge, a few seconds in.
    first: { at: 330, count: 6, z: 44 },
    // The Keeper's life (run.story.life, 0 to 1): what a blow takes by its harm; in the crowd it stops at `floor`; between
    // fights it comes back at `back` a second. In the King's duel an empty bar costs one of the four fires.
    // king: how much harder the King's blows take it than the crowd's.
    life: { light: .06, medium: .12, heavy: .2, crush: .3, floor: .15, back: .5, king: 10 },
    // The bridge behind the hero falls when the guardian is up: `after` ticks into the step, then a metre every `metre`.
    collapse: { after: 60, metre: 2 }
  },
  // The Keeper of the prologue: times are wind-up, contact and recovery in ticks; freeze is the hit-stop of a blow that lands.
  keeper: {
    // How the Keeper moves: a man of 2.2 m, mighty and fast; the meadow's hero keeps hero.speed and its kin.
    gait: { speed: 7, sprint: 11, haste: 8, ramp: 3 },
    slash: { times: [5, 6, 9], damage: 10, reach: 2.6, arc: 140, freeze: 3 },
    whirl: { times: [8, 8, 14], damage: 14, reach: 3.4, freeze: 4 },
    smash: { times: [13, 4, 24], damage: 22, reach: 3, ahead: 1.2, freeze: 7 },
    // after: how many ticks after a roll a strike still lunges; tip: how far the spear reaches past the body.
    lunge: { times: [5, 18, 14], damage: 14, length: 7, width: .8, tip: 1.2, freeze: 3, after: 12 },
    // In the air the hammer is raised for the wind-up but one tick, then falls at drop m/s; contact on landing.
    plunge: { times: [8, 3, 22], damage: 24, reach: 3.5, freeze: 8, drop: 22 },
    // hits: landed blows and kills that fill it (about once a wave); burns: the foes it ends, the whole crowd in its
    // reach at once; stagger: how long the others reel; freeze: the stillness before its sound.
    dawn: { times: [24, 3, 30], damage: 30, reach: 12, freeze: 16, hits: 28, burns: ['husk', 'soldier', 'shade'], stagger: 50 }
  },
  // big: a foe Tavi can finish once it is stunned (blows.js); guardians always can.
  // Tavi on the isle. reach and scale: his sword's reach and the weight of every blow by the fires lit (0 to 4).
  // The cuts are the meadow's three; whirl, smash, lunge, plunge and dawn are the Keeper's weapons, as Halden left them.
  // dive: the sword's fall from the air before the hammer. lit: how long any open flame keeps the blade burning.
  tavi: {
    reach: [1.9, 2.05, 2.2, 2.35, 2.5], scale: [1, 1.25, 1.5, 1.75, 2], lit: 600,
    cut: { times: [[5, 6, 9], [5, 6, 9], [7, 6, 17]], quick: [[4, 5, 7], [4, 5, 7], [6, 5, 13]], damage: [10, 10, 20], arcs: [120, 120, 200], freeze: [3, 3, 6] },
    whirl: { times: [8, 8, 14], quick: [7, 7, 11], damage: 14, reach: 3.4, freeze: 4 },
    smash: { times: [13, 4, 24], quick: [11, 4, 19], damage: 22, reach: 3, ahead: 1.2, freeze: 7, cracks: true },
    // rise: how much higher than his feet the far side of a gap may be for a lunge to fly to it.
    lunge: { times: [5, 18, 14], damage: 14, length: 7, width: .8, tip: 1.2, freeze: 3, after: 12, rise: 1 },
    dive: { times: [8, 3, 20], damage: 16, reach: 2, freeze: 6, drop: 22 },
    plunge: { times: [8, 3, 22], damage: 24, reach: 3.5, freeze: 8, drop: 22 },
    dawn: { times: [24, 3, 30], damage: 30, reach: 12, freeze: 10, hits: 14, burns: ['husk', 'shade'], stagger: 50, slow: 180 },
    // The counter: a fresh press `window` ticks or fewer before a white blow lands, facing within `angle`, after
    // `rest` ticks without a press. glint: how long before the landing the blow shines. help: the forgiving window.
    // open: how long the foe stands open; double: how long his next hit on it counts twice. freeze: the white stop.
    counter: { window: 8, glint: 12, help: 14, helpGlint: 18, rest: 24, angle: 60, open: 60, double: 60, freeze: 6, times: [1, 4, 16], reach: 2.6, damage: 0 },
    // The finish: one press on a stunned big foe within `reach`; the hero cannot be hurt for all of it.
    finish: { times: [6, 60, 18], damage: 60, reach: 2.8, freeze: 10 },
    // A cause of harm is forgotten after this long on firm ground.
    forget: 180
  },
  fire: { damage: 2 },
  // The world that answers (toys.js). Ticks at 60 a second; hurt in hearts for the hero, in hit points for foes.
  // spread: how long a burning cell waits before it lights its neighbours (2 m in 40
  // ticks is 3 m/s, slower than a walk); burn: how long a cell burns; cells: how many burn at once; reach: how far
  // from where it began a fire may go; wet: how long wet grass will not burn.
  toys: {
    spread: 40, burn: 300, cells: 48, reach: 30, wet: 1800, fireGap: 30,
    // How long each burning thing lasts before it is ash, falls or lets go.
    burns: { wood: 300, bush: 180, tree: 300, rope: 90, deadwood: 300, thorn: 240 },
    // warn: a fall shows and groans this long before it moves; ticks: how long the arc takes. hurt: hearts and foe hp.
    tree: { warn: 40, ticks: 30, length: 9, width: 1.1, top: .45, hearts: 2, foe: 30, weight: 'heavy' },
    // The forest's dead tree, the riddle's bridge: 1.6 m wide and flat on top, one runs over it without thinking.
    log: { warn: 40, ticks: 30, length: 13, width: 1.6, top: .5, hearts: 2, foe: 30, weight: 'heavy' },
    column: { warn: 40, ticks: 26, length: 6, width: 1.4, top: 1.3, hearts: 3, foe: 60, weight: 'crush', rubble: .3 },
    // A gourd hisses `fuse` ticks, the next in a chain `chain`; its blast reaches `r`.
    gourd: { fuse: 40, chain: 30, r: 3, hearts: 2, foe: 30, push: 2.2 },
    // A load falls with the hero's gravity; on a seesaw it throws whoever stands on the far end `lift` m/s up.
    load: { hearts: 2, foe: 30, r: 1.1 }, seesaw: { lift: 19, hard: 3, end: 2.6 },
    // A barrel rolls `speed` m/s from a spear, gains on a slope, and stops below `rest`.
    barrel: { speed: 6, slope: 14, drag: 2.5, rest: .6, hearts: 1, foe: 20 },
    // The cannon: its fuse, its ball (m/s, metres), its small blast, how soon it is loaded again; a hero inside flies.
    cannon: { fuse: 40, speed: 30, range: 40, r: 2, hearts: 2, foe: 40, reload: 300, seat: .9, fly: { up: 13, ahead: 14 } },
    crystal: { warm: 600, glow: 3600, call: 14 }, smoke: { recede: 180 }, ring: 9,
    // The hit-stop when the hero breaks a thing, in ticks: a small thing, and one that falls or lasts.
    freeze: [2, 5],
    // A thing of the world hurts the hero only this long after it first showed itself (spec falls).
    warning: 30
  },
  enemy: { gap: 24, spawn: 40, corpse: 40, flinch: 9, flinchGap: 90, push: .3, notice: 8, leash: 11 },
  meadow: { heartChance: .33, teach: 1 / 3 },
  pickup: { life: 600, reach: .8 },
  cards: {
    edgeReach: .35, edgeArc: 20, windRange: 6, windSpeed: 18, windDamage: 15,
    emberTime: 180, emberGap: 15, stormDamage: 15, stormGap: 150, heart: 2,
    wardGap: 720, fleetCooldown: 30, luckBush: .67, luckFoe: .33, seekerRange: 20,
    // The eight gifts of the powers. twinGap: how soon a second lunge may follow; skewer: how far it drags, and up to
    // what hp a foe is light; wildfire: how near a burning foe sets the next alight; warm: burnt foes to a heart;
    // aftershock: the second ring, its delay and reach; stonebreaker: what a felled thing weighs more; morning: the slow.
    twinGap: 30, skewerHp: 40, wildfire: 1.6, warm: 8, aftershock: { delay: 12, reach: 4.6, share: .6 }, stonebreaker: 2, morning: .5
  },
  stage: { gate: 100, wavePause: 90, chestRise: 40, chestReach: 1.75, wakePause: 60, win: 60, retry: 90 }
};
