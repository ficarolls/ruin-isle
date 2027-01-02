import { note, randomFrom, song } from './synth.js';

const effect = (seconds, draw, rate = 32000) => ({ seconds, rate, draw });
// Sustained low tones and chimes need less bandwidth than the blade and grit.
const low = (seconds, draw) => effect(seconds, draw, 12000);
const chime = (notes, gap, length = .46) => effect((notes.length - 1) * gap + length + .02,
  function* (_, s) { yield* s.chime(notes, 0, gap, .09, length); }, 16000);
const swing = (k, length) => effect(length + .02, function* (_, s) { s.hush(700 * k, 3400 * k, 1.1, 0, .30, length, .022); });
const gust = effect(.3, function* (_, s) { s.hush(1200, 4200, 1.4, 0, .25, .28, .012); });
const beat = (hz, gain, length) => effect(length + .02, function* (_, s) { s.thud(0, hz, gain, length); });

function* raiderHit(s, gain = 1) {
  s.hush(2600, 900, 1.6, 0, .24 * gain, .07, .002);
  yield;
  s.tone('triangle', 520, 190, 0, .16 * gain, .09);
}
function stoneHit(hz) {
  return effect(.32, function* (_, s) {
    yield* s.ring(hz, 0, .12, .30);
    s.hush(1800, 500, .8, 0, .22, .09, .002);
  });
}
function* shade(s, length) {
  s.hush(620, 200, .9, 0, .24, length * .72, .009);
  yield;
  s.breath(0, .16, length);
}
function* voice(s, at, gain, length) {
  s.hush(500, 440, 4, at, gain, length, length * .40);
  yield;
  s.hush(1500, 1320, 5, at, gain * .6, length, length * .48);
  yield;
  s.tone('sine', note(26), note(26), at, gain * .65, length, length * .32);
  yield;
  s.tone('sine', note(27), note(27), at, gain * .50, length, length * .40);
}
function thunder(seconds, near, tone) {
  return effect(seconds, function* (_, s) {
    if (near) { s.crack(0, .48); yield; }
    s.hush(tone * 2, tone * .52, .65, 0, .85, seconds - .025, near ? .037 : .18, 'lowpass');
    for (let at = .12; at < seconds - .7; at += .29 + s.random() * .33) {
      const hz = tone * (.65 + s.random());
      yield;
      s.hush(hz, hz * .47, 1.2, at, .38 + s.random() * .4, Math.min(1.15, seconds - at - .02), .23, 'lowpass');
    }
  }, 24000);
}
function stepGrass(hz) {
  return effect(.15, function* (_, s) { s.hush(hz, 1500, .8, 0, .28, .13, .009); });
}
function stepStone(hz) {
  return effect(.10, function* (_, s) {
    s.hush(900, 420, 1, 0, .13, .065, .003);
    yield;
    s.tone('sine', hz, 70, 0, .13, .07);
    yield;
    s.hush(2900, 1900, 2, .008, .11, .045, .003);
  });
}
function stepSand(hz) {
  return effect(.17, function* (_, s) { s.hush(hz, 530, .7, 0, .33, .15, .007); });
}

export const RECIPES = {
  swing0: swing(1, .16), swing1: swing(1.18, .16), swing2: swing(.74, .24),
  swingCut: effect(.18, function* (_, s) { s.hush(5200, 2400, .7, 0, .24, .16, .008); }),
  hitBlob: effect(.18, function* (_, s) {
    s.tone('sine', 320, 90, 0, .26, .16);
    yield;
    s.hush(900, 260, 1.2, 0, .22, .12);
  }),
  hitRaider: effect(.11, function* (_, s) { yield* raiderHit(s); }),
  hitStone: stoneHit(690), hitWarden: stoneHit(540),
  hitSmall: beat(165, .24, .14), hitBig: beat(120, .42, .26),
  kill: effect(.44, function* (_, s) {
    s.hush(700, 180, .7, 0, .24, .42);
    yield;
    s.tone('triangle', 420, 110, 0, .12, .30);
  }),
  dash: effect(.26, function* (_, s) { s.hush(500, 1900, .7, 0, .33, .24, .025); }),
  // The cloak catches the air: a snap of cloth over a soft low push; folding is the same cloth, short and dull.
  cloakOpen: effect(.4, function* (_, s) {
    s.hush(320, 1500, .9, 0, .30, .30, .012);
    yield;
    s.thud(0, 74, .16, .16);
  }),
  cloakFold: effect(.2, function* (_, s) { s.hush(900, 360, .8, 0, .18, .16, .006); }),
  hurt: effect(.34, function* (_, s) {
    s.thud(0, 110, .5, .32);
    yield;
    s.tone('sawtooth', 190, 90, 0, .07, .2);
  }),
  down: low(.97, function* (_, s) {
    for (const [i, n] of [5, 3, 1, 0].entries()) {
      s.tone('triangle', song[n] / 2, song[n] / 2.02, i * .19, .15, .38);
      yield;
    }
  }),
  heal: chime([2, 4, 6], .07),
  heartDrop: effect(.25, function* (_, s) { yield* s.ring(760, 0, .085, .23); }, 16000),
  heartTake: effect(.20, function* (_, s) { s.tone('sine', 530, 990, 0, .11, .18, .012); }, 16000),
  // A bell listening under his nose (the cave): his heart, twice.
  heartbeat: effect(.65, function* (_, s) { s.tone('sine', 72, 44, 0, .5, .2, .008); s.tone('sine', 68, 42, .3, .38, .19, .008); }, 4000),
  tellWarden: low(.72, function* (_, s) {
    s.tone('sine', 62, 88, 0, .30, .7, .2);
    yield* s.grind(0, .5, .10);
    s.tone('triangle', 124, 100, 0, .095, .10);
  }),
  tellTusker: low(.52, function* (_, s) {
    s.hush(220, 420, 3, 0, .22, .5, .12);
    yield;
    s.tone('sawtooth', 70, 96, 0, .18, .5, .025);
  }),
  tellRaider: effect(.26, function* (_, s) { s.tone('triangle', 620, 940, 0, .105, .24, .046); }),
  tellBlob: effect(.32, function* (_, s) { s.tone('sine', 190, 330, 0, .16, .30, .055); }),
  strikeWarden: low(.62, function* (_, s) {
    s.thud(0, 78, .62, .6);
    yield;
    s.hush(900, 160, .6, 0, .30, .5, .005);
  }),
  strikeRaider: effect(.16, function* (_, s) { s.hush(900, 2600, 1, 0, .31, .14, .011); }),
  strikeTusker: low(.62, function* (_, s) {
    s.hush(160, 260, 1, 0, .42, .6, .025);
    yield;
    s.hush(900, 420, 1, 0, .16, .15, .006);
  }),
  strikeBlob: effect(.16, function* (_, s) { s.tone('sine', 240, 90, 0, .14, .14); }),
  stone: effect(.38, function* (_, s) {
    s.thud(0, 92, .46, .36);
    yield;
    s.hush(1500, 300, .7, 0, .18, .25, .003);
  }),
  crash: low(.52, function* (_, s) {
    s.thud(0, 84, .55, .5);
    yield* s.ring(310, 0, .06, .3);
  }),
  mirror: effect(.60, function* (_, s) {
    s.hush(480, 240, 2, 0, .32, .22, .012);
    yield* s.ring(1170, .018, .085, .56, [1, 2.76, 5.4]);
  }, 16000),
  fedEye: chime([2, 4], .08),
  fed: chime([3], .08),
  seeker: effect(.56, function* (_, s) { yield* s.ring(1480, 0, .065, .52); }, 16000),
  solved: chime([0, 2, 3, 5, 6], .13, .78),
  gate: low(.62, function* (_, s) { s.thud(0, 70, .60, .6); }),
  grind: low(1.62, function* (_, s) {
    yield* s.grind(0, 1.6, .27);
    s.hush(630, 200, 1.4, 0, .32, .18, .005);
  }),
  bushCut: effect(.22, function* (_, s) {
    s.hush(3800, 1250, .9, 0, .22, .20, .008);
    yield;
    s.hush(1800, 600, 1.8, .018, .15, .12, .004);
  }),
  chest: effect(.99, function* (_, s) {
    yield* s.chime([1, 3, 4, 6], 0, .09, .09, .70);
    s.hush(400, 900, 2, 0, .12, .3, .05);
  }, 16000),
  card: chime([2, 5], .06),
  gust,
  ward: effect(.40, function* (_, s) {
    yield* s.ring(880, 0, .13, .38);
    s.hush(1450, 430, .9, 0, .14, .13, .004);
  }),
  waveClear: chime([0, 3], .12),
  wake: low(1.52, function* (_, s) {
    yield* s.grind(0, 1.5, .34);
    s.hush(800, 280, .8, 0, .30, .19, .006);
    yield;
    s.thud(.1, 58, .50, .9);
  }),
  tired: low(.92, function* (_, s) {
    s.tone('sine', 150, 52, 0, .22, .9, .05);
    yield* s.ring(440, 0, .085, .9);
  }),
  light: chime([0, 2, 4, 5, 6], .18, 1.15),
  start: chime([2, 4], .1),
  jump: effect(.26, function* (_, s) {
    s.hush(1200, 2400, .75, 0, .34, .125, .009);
    yield;
    s.breath(.012, .12, .22);
  }),
  land: effect(.16, function* (_, s) {
    s.thud(0, 107, .20, .14);
    yield;
    s.hush(3200, 1300, 1.2, 0, .18, .07, .004);
  }),
  landHard: effect(.31, function* (_, s) {
    s.thud(0, 82, .42, .28);
    yield;
    s.hush(2900, 920, .9, 0, .32, .14, .004);
  }),
  fell: low(1.2, function* (_, s) { s.hush(2400, 160, .6, 0, .42, 1.18, .033, 'lowpass'); }),
  back: effect(.4, function* (_, s) {
    s.hush(850, 2120, 1, 0, .48, .38, .29);
    yield;
    s.hush(1600, 700, 1, 0, .18, .09, .005);
  }),
  crumble: effect(.67, function* (_, s) {
    s.crack(0, .36);
    yield;
    s.thud(.025, 131, .34, .20);
    yield;
    s.thud(.16, 87, .41, .25);
    yield;
    s.thud(.39, 76, .39, .25);
    yield;
    s.hush(1100, 320, .65, .03, .29, .61, .08);
  }),
  fireOut: low(1.4, function* (_, s) {
    s.hush(1250, 620, .8, 0, .23, .17, .009);
    yield;
    s.breath(0, .42, 1.38);
    yield;
    s.hush(2300, 880, .7, .66, .17, .72, .21);
  }),
  door: low(2.5, function* (_, s) {
    s.hush(690, 180, 1.2, 0, .34, .20, .009);
    yield* s.grind(0, 2.26, .42);
    s.thud(2.02, 71, .54, .46);
  }),
  rise: effect(3, function* (_, s) {
    s.tone('triangle', 132, 75, 0, .14, .44);
    yield;
    yield* voice(s, 0, .55, 2.98);
  }, 24000),

  sweepTell: low(.88, function* (_, s) {
    s.hush(1500, 480, .9, 0, .36, .86, .035);
    yield;
    s.hush(280, 440, 2, .05, .23, .72, .17);
  }),
  lastTell: low(1.55, function* (_, s) {
    s.hush(930, 470, .75, 0, .25, .14, .008);
    yield;
    s.hush(420, 1650, 1, 0, .53, 1.52, 1.05);
    yield;
    s.tone('sine', 54, 79, 0, .29, 1.45, .9);
  }),
  slam: effect(.9, function* (_, s) {
    s.crack(0, .31);
    yield;
    s.thud(0, 62, .71, .87);
    yield;
    s.hush(320, 94, .6, 0, .63, .80, .016, 'lowpass');
  }, 16000),
  sweep: low(.72, function* (_, s) {
    s.hush(850, 160, .6, 0, .52, .70, .026);
    yield;
    s.hush(230, 96, 1.5, .04, .42, .61, .08);
  }),
  // The King's last blow: a low, heavy blow, no ring of its own (the sword's breaking follows it).
  lastBlow: low(1.2, function* (_, s) {
    s.thud(0, 52, .78, 1.05);
    yield;
    s.hush(620, 80, .6, 0, .46, 1.0, .008, 'lowpass');
    yield;
    s.crack(0, .18);
  }),
  // The sword breaks and the night is lost: a deep blow, the ring of steel that breaks and dies away (low, near
  // harmonic, long; no thin bright partials: the "tin can" the author heard, 23 December 2026), then a held breath.
  broken: effect(3.4, function* (_, s) {
    s.thud(0, 44, .7, 1.3);
    yield;
    s.hush(520, 70, .55, 0, .38, 1.1, .01, 'lowpass');
    yield;
    yield* s.ring(262, .05, .14, 3.1, [1, 2.01, 2.99, 4.03]);
    s.hush(240, 55, .5, .5, .14, 2.8, .9, 'lowpass');
  }, 12000),
  // The flame's film: the blade snaps in the King's fist. One clear, dry crack and nothing after it: the silence is
  // part of the sound (synthesised, like the others).
  bladeSnap: effect(.7, function* (_, s) {
    s.crack(0, .95);
    s.hush(3800, 2600, 2.2, 0, .5, .07, .002);
    yield;
    s.thud(.004, 150, .45, .12);
  }),
  dark: low(.9, function* (_, s) {
    s.thud(0, 64, .30, .87);
    yield;
    s.hush(480, 105, .6, 0, .29, .75, .026, 'lowpass');
  }),
  sea: low(2, function* (_, s) {
    s.hush(4200, 630, .8, 0, .58, .46, .006);
    yield;
    s.hush(250, 43, .6, .04, .83, 1.93, .18, 'lowpass');
    yield;
    s.thud(.025, 69, .35, .84);
  }),
  thunder0: thunder(3.3, true, 280), thunder1: thunder(3.6, false, 160), thunder2: thunder(3.9, false, 117),
  shadeTell: low(.42, function* (_, s) {
    s.tone('triangle', 342, 490, 0, .16, .30, .032);
    yield;
    yield* shade(s, .4);
  }),
  shadeStrike: effect(.26, function* (_, s) {
    s.hush(620, 1590, 1, 0, .36, .14, .012);
    yield;
    yield* shade(s, .24);
  }),
  shadeHit: effect(.22, function* (_, s) {
    yield* raiderHit(s, .66);
    yield* shade(s, .2);
  }),
  shadeKill: low(.58, function* (_, s) {
    s.tone('triangle', 280, 75, 0, .14, .39);
    yield;
    yield* shade(s, .56);
  }),
  fireSwing: effect(.31, function* (_, s) { s.hush(440, 960, .85, 0, .41, .29, .015); }),
  fireHit: effect(.25, function* (_, s) { s.hush(7200, 2400, .8, 0, .29, .23, .004); }),
  burn: effect(.18, function* (_, s) { s.hush(5900, 1500, 1, 0, .34, .16, .006); }),
  move: effect(.06, function* (_, s) {
    s.tone('triangle', 440, 310, 0, .15, .05, .002);
    yield;
    s.hush(1100, 560, 2, 0, .13, .042, .002);
  }),
  confirm: effect(.12, function* (_, s) {
    s.tone('triangle', 415, 280, 0, .20, .075, .002);
    yield* s.ring(760, .015, .09, .095, [1, 2.7, 4.6]);
  }),
  stepGrass0: stepGrass(2860), stepGrass1: stepGrass(3530),
  stepStone0: stepStone(120), stepStone1: stepStone(104),
  stepSand0: stepSand(1240), stepSand1: stepSand(1530),
  // The meadow's folk (isle-meadow), made here like the rest. The swarm out of a dropped hive: six close saw voices
  // a little apart in pitch, wavering, through a nasal band, rising then fading as it chases.
  bees: effect(1.8, function* (_, s) {
    for (let i = 0; i < 6; i++) {
      const hz = 205 + i * 9 + s.random() * 6;
      for (let k = 0, at = 0; k < 9; k++, at += .19) s.tone('sawtooth', hz * (1 + .025 * Math.sin(k * 2.1 + i)), hz * (1 + .025 * Math.sin(k * 2.1 + i + 1)), at, .022 * Math.max(.45, Math.sin(Math.PI * (k + .5) / 9)), .21, .006);
      yield;
    }
    s.hush(620, 520, 3, 0, .07, 1.75, .01);
  }, 16000),
  // Taking the hive and setting it home: straw rustle and a small hum from inside.
  hive: effect(.6, function* (_, s) {
    s.hush(3200, 1500, .9, 0, .16, .22, .01);
    yield;
    s.tone('sawtooth', 210, 214, .08, .03, .45, .08);
    s.hush(600, 560, 3, .08, .04, .45, .08);
  }, 16000),
  // The goat: a bleat, short wobbles of a nasal pulse, then the dull knock of its head.
  goatBleat: effect(.75, function* (_, s) {
    for (let k = 0, at = 0; k < 8; k++, at += .075) {
      const hz = 470 + (k % 2 ? 28 : -18) - k * 6;
      s.tone('square', hz, hz * .985, at, .11 * (1 - k / 10), .085, .004);
      if (k % 2) yield;
    }
    s.hush(1150, 900, 4, 0, .15, .62, .006);
  }, 16000),
  goatButt: effect(.4, function* (_, s) { s.thud(0, 92, .34, .3); yield; s.hush(1400, 600, 1.1, 0, .14, .08, .002); }),
  // Nib: a hand waving over grass, two soft high notes; gone, a breath of dust.
  nibWave: effect(.7, function* (_, s) { s.hush(3600, 2400, 1.2, 0, .09, .3, .006); yield* s.ring(1568, .16, .035, .45, [1, 2.01]); yield* s.ring(1976, .3, .03, .4, [1, 2.01]); }, 16000),
  nibGone: effect(1.1, function* (_, s) { s.hush(900, 260, .8, 0, .16, 1.05, .008, 'lowpass'); yield; s.tone('sine', 660, 330, .05, .03, .9, .2); }, 16000),
  // The first fire: a breath drawn in, then the column takes: a low drum under a high bell, then a long rush of
  // wind as the ring of colour leaves the bowl.
  fireBreath: effect(1.4, function* (_, s) { s.hush(500, 900, .7, 0, .05, .5, .006); yield; s.hush(300, 1800, .7, 0, .12, 1.35, 1.1); }, 16000),
  fireTake: low(3.4, function* (_, s) { s.thud(0, 55, .42, 1.6); yield; s.thud(.02, 82, .22, 1.1); yield* s.ring(466, .04, .10, 3.2, [1, 2.4, 3.01, 4.2]); }),
  waveWind: effect(2, function* (_, s) { s.hush(700, 1200, .6, 0, .06, .5, .006); yield; s.hush(400, 2200, .6, 0, .16, 1.95, .4); yield; s.hush(2600, 900, .9, .3, .07, 1.6, .5); }, 16000),
  // The sleeping Hearth's bell in the wind: no hand rings it, the wind knocks its clapper once, softly.
  bell: low(3.6, function* (_, s) { yield* s.ring(311, 0, .14, 3.5, [1, 2.4, 3.01, 4.2, 5.43]); }),
  // The shore's two bells (isle-shore), each its own pitch and length: the flood's small bell high, the great bell of
  // the ebb low and long; a blow that can do nothing now is a dull short knock.
  // (Rates kept low and lengths short: the isle's decoded sounds stand at the PCM limit.)
  shoreBellHigh: effect(1.4, function* (_, s) { yield* s.ring(622, 0, .12, 1.35, [1, 2.4, 3.01, 4.2]); }, 8000),
  shoreBellLow: effect(2.4, function* (_, s) { s.thud(0, 70, .18, .6); yield* s.ring(207, 0, .16, 2.35, [1, 2.4, 3.01, 4.2, 5.43]); }, 8000),
  shoreBellDull: effect(.4, function* (_, s) { s.thud(0, 160, .16, .18); yield* s.ring(330, 0, .05, .3, [1, 2.76]); }, 8000),
  // The sea far out while it lies out: a deep sound from beyond the reef, more often as the wall comes near.
  surge: effect(2.5, function* (_, s) {
    // The lip breaks at once, then the low swell reaches him.
    s.hush(520, 125, .7, 0, .14, .55, .004, 'lowpass');
    yield;
    s.hush(80, 200, .7, 0, .1, 2.4, .9, 'lowpass');
  }, 6000),
  // The goat's small bell as it lowers its head, twice: the warning before its butt.
  goatBell: effect(.36, function* (_, s) { yield* s.ring(1450, 0, .06, .2, [1, 2.4, 3.01]); yield* s.ring(1450, .16, .04, .2, [1, 2.4, 3.01]); }),
  // Gulls over the shore: three calls falling away.
  gulls: effect(1.6, function* (_, s) {
    for (const [at, hz, g] of [[0, 1850, .12], [.32, 1720, .1], [.95, 1900, .08]]) {
      s.tone('triangle', hz, hz * .72, at, g, .26, .006);
      s.hush(hz * 1.6, hz, 3, at, g * .5, .24, .02);
      yield;
    }
  }, 16000),
  // A flock bursting up: a dozen quick wingbeats that thin out, and two alarm chirps.
  birds: effect(1.3, function* (_, s) {
    for (let i = 0, at = 0; i < 13; i++, at += .045 + i * .007) {
      const hz = 1300 + s.random() * 1500;
      s.hush(hz, hz * .62, 1.3, at, .30 * (1 - i / 16), .05, .004);
      if (i % 4 === 3) yield;
    }
    s.tone('sine', 3900, 4700, .05, .045, .07, .004);
    yield;
    s.tone('sine', 4300, 3600, .21, .038, .06, .004);
  }),
  // A fish back into the water: a slap, the hollow plop, and a few drops falling after it.
  // A heavy cloak swung up and settling on the shoulders: a low rush of cloth, then its softer fall.
  cloak: effect(1.0, function* (_, s) {
    s.hush(700, 2300, .6, 0, .20, .34, .012);
    yield;
    s.hush(2000, 420, .5, .30, .24, .5, .03);
    s.hush(320, 160, .7, .34, .14, .3, .02, 'lowpass');
  }),
  splash: effect(.95, function* (_, s) {
    s.hush(5200, 2600, .7, 0, .30, .09, .002, 'highpass');
    yield;
    s.tone('sine', 520, 180, .012, .20, .13, .004);
    s.hush(1500, 380, .9, .01, .26, .32, .006, 'lowpass');
    yield;
    for (let i = 0; i < 5; i++) {
      const hz = 1100 + s.random() * 1400, at = .2 + i * .1 + s.random() * .06;
      s.tone('sine', hz, hz * 1.6, at, .05, .05, .002);
      if (i % 2) yield;
    }
  })
};

// The Shadow's voice in code: what plays until its recordings (public/sound/shadow*.ogg) are ready, or without them.
const growl = (hz, seconds, gain = .34, attack = seconds * .2) => low(seconds + .02, function* (_, s) {
  s.tone('sawtooth', hz, hz * .72, 0, gain * .55, seconds, attack);
  yield;
  s.hush(hz * 6, hz * 3.4, 1.4, 0, gain, seconds, seconds * .25);
  yield;
  s.breath(0, gain * .4, seconds);
});
const stomp = hz => low(.4, function* (_, s) {
  s.thud(0, hz, .5, .36);
  yield;
  s.hush(700, 180, .7, 0, .12, .2, .004);
});
Object.assign(RECIPES, {
  shadowRise: growl(44, 3, .3), shadowRoar: growl(74, 1.7, .5), shadowDie: growl(62, 2.6, .5),
  shadowTell0: growl(96, .6), shadowTell1: growl(70, .8), shadowTell2: growl(130, .6, .26), shadowTell3: growl(110, .9, .3), shadowTell4: growl(58, 1.2),
  shadowFire: low(1.2, function* (_, s) { s.hush(420, 1300, .7, 0, .6, 1.15, .08); yield; s.hush(180, 90, .8, 0, .4, 1.1, .05, 'lowpass'); }),
  shadowPillar: low(.8, function* (_, s) { s.thud(0, 66, .5, .7); yield; s.hush(300, 1500, .7, 0, .42, .7, .03); }),
  shadowStep0: stomp(72), shadowStep1: stomp(64), shadowHurt0: growl(150, .4, .3), shadowHurt1: growl(132, .5, .3), shadowTired: growl(52, 1.1, .2),
  // The crowd's glints: each blow of the vigil sounds its own way a moment before it lands, from the side it comes.
  glintClaw: effect(.16, function* (_, s) { s.hush(2600, 5200, 2.2, 0, .3, .14, .004); }),
  glintFlurry: effect(.16, function* (_, s) { s.tone('triangle', 900, 1250, 0, .12, .06, .002); s.tone('triangle', 1150, 1500, .07, .12, .07, .002); }),
  glintPounce: low(.3, function* (_, s) { s.tone('sine', 170, 320, 0, .22, .26, .02); yield; s.hush(500, 1800, 1, .05, .22, .24, .03); }),
  glintCleave: effect(.26, function* (_, s) { s.tone('triangle', 1320, 1180, 0, .16, .24, .002); s.tone('sine', 660, 590, 0, .1, .22, .002); }),
  glintThrust: effect(.2, function* (_, s) { s.hush(1400, 6200, 3, 0, .3, .18, .01); }),
  glintSpin: low(.36, function* (_, s) { s.hush(700, 2300, 1.4, 0, .26, .34, .008); yield; s.hush(1900, 800, 1.4, .12, .2, .22, .02); }),
  glintGuardian: low(.22, function* (_, s) { s.hush(340, 900, 2.8, 0, .42, .20, .006); yield; s.hush(1600, 520, 3, .03, .24, .17, .008); }),
  glintKing: low(.22, function* (_, s) { s.hush(430, 1400, .8, 0, .48, .20, .008); yield; s.hush(180, 100, 1, 0, .32, .19, .01, 'lowpass'); }),
  glintLast: effect(.25, function* (_, s) { s.tone('triangle', 880, 1320, 0, .3, .16, .002); s.tone('sine', 1760, 1320, 0, .24, .22, .002); yield; s.hush(1800, 5600, 2, 0, .36, .18, .004); })
});
const glints = { claw: 'glintClaw', flurry: 'glintFlurry', pounce: 'glintPounce', cleave: 'glintCleave', thrust: 'glintThrust', spin: 'glintSpin' };

// The Keeper's arsenal in code: what plays until its recordings (public/sound/sword*, spear*, hammer*, plunge*, dawn*)
// are ready, or without them. They belong to the Keeper's place (places.js).
Object.assign(RECIPES, {
  swordSlash: effect(.24, function* (_, s) { s.hush(900, 4200, 1.2, 0, .30, .18, .02); yield* s.ring(1850, .03, .05, .2, [1, 2.7]); }),
  swordBack: effect(.24, function* (_, s) { s.hush(1100, 3600, 1.2, 0, .30, .18, .02); yield* s.ring(1650, .03, .05, .2, [1, 2.7]); }),
  swordHit: effect(.2, function* (_, s) { s.hush(3200, 1100, 1.4, 0, .26, .12, .002); yield; s.thud(0, 140, .22, .16); }),
  spearWhirl: effect(.5, function* (_, s) { s.hush(500, 1900, .9, 0, .30, .22, .03); yield; s.hush(700, 2400, .9, .2, .34, .26, .03); }),
  spearLunge: effect(.34, function* (_, s) { s.hush(600, 2800, 1, 0, .38, .3, .012); }),
  spearHit: effect(.2, function* (_, s) { s.hush(2400, 800, 1.2, 0, .28, .1, .002); yield; s.thud(0, 160, .2, .14); }),
  hammerSwing: low(.32, function* (_, s) { s.hush(240, 700, .8, 0, .42, .3, .05); }),
  hammerBoom: effect(1, function* (_, s) {
    s.crack(0, .4);
    yield;
    s.thud(0, 58, .7, .9);
    yield;
    s.hush(900, 160, .6, .02, .3, .8, .01, 'lowpass');
  }, 16000),
  // keeper-weapons: the soldier's armour turns a blade (a bright clang), and bursts under the hammer.
  armorClang: effect(.5, function* (_, s) { s.hush(4600, 2600, 1.8, 0, .2, .05, .001); yield* s.ring(1320, 0, .09, .42, [1, 2.76, 5.4]); }, 16000),
  armorBreak: effect(.7, function* (_, s) { s.crack(0, .3); yield* s.ring(980, .01, .07, .3, [1, 2.76, 5.4, 8.93]); yield; s.hush(2400, 700, 1, .02, .28, .4, .004); }, 16000),
  plungeFall: effect(.32, function* (_, s) { s.tone('sine', 2400, 900, 0, .07, .3, .04); yield; s.hush(1600, 700, 2, 0, .2, .3, .1); }),
  plungeSlam: low(.5, function* (_, s) { s.thud(0, 74, .6, .48); yield; s.hush(600, 140, .7, 0, .3, .3, .004); }),
  dawnSwell: effect(.44, function* (_, s) { s.hush(500, 3600, 1.5, 0, .3, .42, .38); yield; s.tone('sine', 330, 660, 0, .06, .42, .38); }, 16000),
  dawnBurst: effect(1.3, function* (_, s) {
    s.hush(7000, 1800, .7, 0, .34, .5, .004);
    yield* s.chime([2, 4, 6], 0, .03, .08, 1.2);
    s.thud(0, 90, .3, .5);
  }, 24000),
  dawnReady: chime([4, 6], .09, .7),
  // A press of the Dawn before it is full: a dull, dry knock, short.
  dawnDry: low(.22, function* (_, s) { s.thud(0, 120, .18, .2); yield; s.hush(900, 300, .8, 0, .06, .12, .004); })
});

// Tavi's fight on the isle (src/blows.js, src/guardian.js). The two glints differ by ear as much as by eye: white is
// a high, clean bell that rises, the call to answer; violet is a low, sour swell that falls, the call to get away.
Object.assign(RECIPES, {
  glintWhite: effect(.34, function* (_, s) {
    yield* s.ring(2960, 0, .085, .3, [1, 2.01, 3.03]);
    s.tone('sine', 1480, 2220, 0, .07, .16, .002);
  }, 32000),
  glintViolet: low(.5, function* (_, s) {
    // A dull knock at once, then the sour swell: the sound starts where the glint does.
    s.thud(0, 70, .22, .18);
    yield;
    s.tone('sawtooth', 196, 139, 0, .11, .46, .09);
    yield;
    s.tone('sine', 277, 196, .02, .12, .44, .12);
    yield;
    s.hush(900, 260, 3, 0, .16, .46, .16, 'lowpass');
  }),
  // The counter: steel on steel, a hard stop, then a ring of gold that opens out.
  counterClang: effect(.9, function* (_, s) {
    s.crack(0, .5);
    yield* s.ring(2350, 0, .2, .55, [1, 2.76, 5.4]);
    s.thud(0, 96, .55, .3);
    yield* s.chime([3, 5, 6], .07, .045, .08, .7);
  }, 32000),
  finishBlow: effect(1.4, function* (_, s) {
    // A ring of the blade at once, the rush of the swing, then the blow lands.
    yield* s.ring(1760, 0, .06, .3, [1, 2.7]);
    s.hush(500, 2600, 1, 0, .3, .32, .2);
    yield;
    s.crack(.34, .45);
    s.thud(.34, 52, .75, .9);
    yield* s.chime([1, 4, 6], .4, .06, .07, .9);
  }, 24000),
  aftershock: low(.6, function* (_, s) { s.thud(0, 64, .5, .55); yield; s.hush(500, 120, .7, 0, .26, .5, .01, 'lowpass'); }),
  guardianShift: low(1.2, function* (_, s) { s.thud(0, 44, .5, 1.1); yield; s.hush(300, 90, .6, 0, .3, 1.1, .3, 'lowpass'); }),
  guardianWake: chime([0, 2, 4, 6], .16, 1.1),
  grow: chime([2, 4, 5, 6], .12, 1)
});

// The world's things (src/toys.js): wood, clay, stone, glass, ropes, fuses and blasts. Each break has takes of its
// own, chosen in turn, so ten pots in a row never sound twice alike in a row. All of them begin with `toy`.
const woodBreak = k => effect(.5, function* (_, s) {
  s.crack(0, .3 * k);
  yield;
  s.hush(2100 * k, 520, .9, 0, .34, .3, .003);
  yield;
  s.thud(.01, 150 * k, .3, .22);
  yield;
  for (let i = 0; i < 4; i++) s.hush(2600 + i * 600 * k, 900, 3, .05 + i * .06 * k, .12, .07, .002);
});
const potBreak = k => effect(.42, function* (_, s) {
  yield* s.ring(1260 * k, 0, .09, .16, [1, 2.3, 4.1]);
  s.crack(0, .22);
  yield;
  s.hush(4600 * k, 1800, 1.1, .004, .26, .2, .002);
  yield;
  for (let i = 0; i < 3; i++) s.tone('sine', 2400 * k + i * 380, 1900 * k, .07 + i * .05, .05, .05, .002);
});
const stoneSplit = k => low(.9, function* (_, s) {
  s.crack(0, .42);
  yield;
  s.thud(0, 78 * k, .55, .7);
  yield* s.grind(.05, .7, .22);
});
const glassBreak = k => effect(1.1, function* (_, s) {
  yield* s.ring(1880 * k, 0, .16, .9, [1, 2.41, 3.77, 5.93]);
  s.hush(7200, 3200, .8, 0, .3, .35, .002, 'highpass');
  yield;
  for (let i = 0; i < 6; i++) s.tone('sine', (3100 + i * 470) * k, (2800 + i * 300) * k, .06 + i * .05, .05, .09, .002);
});
const leaves = k => effect(.4, function* (_, s) { s.hush(2600 * k, 900, .8, 0, .26, .36, .01); yield; s.hush(5200 * k, 2400, 1.2, .03, .12, .2, .005); });
const ropeSnap = k => effect(.42, function* (_, s) { s.crack(0, .24); yield; s.tone('triangle', 900 * k, 180, 0, .16, .3, .002); yield; s.hush(1800, 400, 1.4, 0, .14, .3, .004); });
Object.assign(RECIPES, {
  toyWood0: woodBreak(1), toyWood1: woodBreak(1.12), toyWood2: woodBreak(.9),
  toyPot0: potBreak(1), toyPot1: potBreak(1.09), toyPot2: potBreak(.93), toyPot3: potBreak(1.17),
  toyStone0: stoneSplit(1), toyStone1: stoneSplit(1.13),
  toyGlass0: glassBreak(1), toyGlass1: glassBreak(1.12), toyGlass2: glassBreak(.91),
  toyLeaves0: leaves(1), toyLeaves1: leaves(1.15),
  toyRope0: ropeSnap(1), toyRope1: ropeSnap(1.14),
  toyKnock0: effect(.22, function* (_, s) { s.thud(0, 190, .34, .18); yield; s.hush(1500, 600, 1.4, 0, .18, .1, .002); }),
  toyKnock1: effect(.22, function* (_, s) { s.thud(0, 215, .32, .16); yield; s.hush(1700, 640, 1.4, 0, .18, .1, .002); }),
  toyClang: effect(.5, function* (_, s) { yield* s.ring(1460, 0, .15, .45, [1, 2.06, 2.92, 4.3]); s.hush(6200, 3000, 1, 0, .2, .08, .001); }),
  toyChime: chime([4, 6], .07, .9),
  toyGlow: chime([1, 3, 5, 6], .11, 1.3),
  toyGroan: low(.72, function* (_, s) {
    // Wood or stone about to go: a long low creak that rises in pitch, cracks in it.
    s.tone('sawtooth', 62, 96, 0, .12, .7, .2);
    yield* s.grind(0, .7, .2);
    s.crack(.42, .12);
  }),
  // A fall's rush: a soft knock as it lets go, then air rising in pitch.
  toyWhoosh: effect(.6, function* (_, s) { s.thud(0, 140, .12, .1); yield; s.hush(280, 1100, .8, 0, .3, .56, .3); }),
  toyThud: low(1.3, function* (_, s) {
    s.crack(0, .3);
    yield;
    s.thud(0, 52, .8, 1.1);
    yield;
    s.hush(420, 70, .6, 0, .55, 1.2, .006, 'lowpass');
    yield;
    for (let i = 0; i < 5; i++) s.hush(1400 + i * 300, 500, 2, .08 + i * .09, .1, .08, .003);
  }),
  toyHiss: effect(.7, function* (_, s) {
    s.hush(6200, 5200, .7, 0, .16, .66, .02, 'highpass');
    for (let t = 0; t < .6; t += .09) {
      yield;
      s.hush(3800 + t * 2000, 3000, 3, t, .08, .05, .003);
    }
  }),
  toyBoom: low(1.6, function* (_, s) {
    s.crack(0, .55);
    yield;
    s.thud(0, 46, .9, 1.4);
    yield;
    s.hush(1100, 60, .6, 0, .75, 1.5, .004, 'lowpass');
    yield;
    for (let i = 0; i < 6; i++) s.hush(2200 + i * 350, 600, 2.5, .2 + i * .11, .08, .09, .003);
  }),
  toyCannon: low(1.5, function* (_, s) { s.crack(0, .5); yield; s.thud(0, 40, .95, 1.3); yield; s.hush(700, 55, .5, 0, .7, 1.4, .004, 'lowpass'); }),
  toyCreak: effect(.5, function* (_, s) { s.crack(0, .12); yield; s.tone('sawtooth', 180, 110, 0, .08, .46, .008); yield* s.grind(0, .45, .14); }),
  toyClack: effect(.3, function* (_, s) { s.thud(0, 170, .4, .2); yield; s.tone('triangle', 320, 190, 0, .14, .12, .002); }),
  toyLaunch: effect(.5, function* (_, s) { s.hush(420, 2600, .7, 0, .32, .45, .02); yield; s.thud(0, 120, .3, .2); }),
  toyRoll: low(.9, function* (_, s) { yield* s.grind(0, .85, .3); s.thud(0, 95, .2, .3); }),
  toyCatch: effect(.5, function* (_, s) { s.hush(700, 2400, .7, 0, .26, .3, .03); yield; s.hush(5400, 1800, 1, .05, .16, .4, .02); }),
  toyGrass0: effect(.2, function* (_, s) { s.hush(4600, 2200, .7, 0, .2, .17, .006); }),
  toyGrass1: effect(.2, function* (_, s) { s.hush(5200, 2500, .7, 0, .2, .16, .006); }),
  toySteam: effect(.8, function* (_, s) { s.hush(5400, 3600, .6, 0, .24, .75, .03, 'highpass'); }),
  toyRecede: low(.8, function* (_, s) { s.hush(900, 400, .9, 0, .12, .1, .004); yield; s.hush(520, 180, .7, 0, .3, .75, .25, 'lowpass'); })
});

const swings = ['swing0', 'swing1', 'swing2'].map(name => [name, [name, 'swingCut'], [name, 'fireSwing'], [name, 'swingCut', 'fireSwing']]);
const hits = Object.fromEntries(['hitBlob', 'hitRaider', 'hitStone', 'hitWarden', 'shadeHit'].map(name => [
  name, [[name, 'hitSmall'], [name, 'hitBig'], [name, 'hitSmall', 'fireHit'], [name, 'hitBig', 'fireHit']]
]));
const hitBy = { blob: 'hitBlob', raider: 'hitRaider', tusker: 'hitStone', warden: 'hitWarden', shade: 'shadeHit', shadow: 'hitStone', colossus: 'hitWarden', husk: 'shadeHit', soldier: 'shadeHit', guardian: 'hitStone', watcher: 'hitStone', blot: 'hitBlob', slasher: 'hitRaider', tusk: 'hitStone', orrin: 'hitRaider' };
const tellBy = { warden: 'tellWarden', colossus: 'tellWarden', tusker: 'tellTusker', raider: 'tellRaider', blob: 'tellBlob', shade: 'shadeTell', husk: 'shadeTell', soldier: 'shadeTell', blot: 'tellBlob', slasher: 'tellRaider', tusk: 'tellTusker',
  // The isle's guardians (the Stone Watcher) speak with the Warden's stone; Orrin's lesson blow with the raider's swing.
  guardian: 'tellWarden', watcher: 'tellWarden', orrin: 'tellRaider' };
const strikeBy = { warden: 'strikeWarden', colossus: 'strikeWarden', tusker: 'strikeTusker', raider: 'strikeRaider', blob: 'strikeBlob', shade: 'shadeStrike', husk: 'shadeStrike', soldier: 'shadeStrike', blot: 'strikeBlob', slasher: 'strikeRaider', tusk: 'strikeTusker',
  guardian: 'strikeWarden', watcher: 'strikeWarden', orrin: 'strikeRaider' };
const shadowTell = { rake: 'shadowTell0', back: 'shadowTell0', crush: 'shadowTell1', leap: 'shadowTell1', rush: 'shadowTell2',
  sweep: ['shadowTell2', 'sweepTell'], breath: 'shadowTell3', pillars: 'shadowTell4', last: ['shadowTell4', 'lastTell'] };
const shadowStrike = { rake: 'sweep', back: 'sweep', crush: 'slam', leap: ['slam', 'crash'], rush: ['sweep', 'fireSwing'], sweep: 'sweep',
  breath: 'shadowFire', pillars: 'shadowPillar', last: 'lastBlow' };
const shadowHits = [['hitStone', 'hitSmall', 'fireHit'], ['hitStone', 'hitSmall', 'fireHit', 'shadowHurt0'], ['hitStone', 'hitBig', 'fireHit', 'shadowHurt1']];
const killFire = ['kill', 'fireHit'], shadeKillFire = ['shadeKill', 'fireHit'];
const thunderNames = ['thunder0', 'thunder1', 'thunder2'];
// The Keeper's blows (src/arsenal.js) by move: its wind-up, its swing and what a hit sounds like. The weight of a
// power blow lands with its `power` event, on the same tick as the swing.
const keeperWindup = { smash: 'hammerSwing', crack: 'hammerSwing', heave: 'hammerSwing', ram: 'hammerSwing', upswing: 'hammerSwing', plunge: 'plungeFall', dive: 'plungeFall', dawn: 'dawnSwell' };
const keeperSwing = { slash: 'swordSlash', backslash: 'swordBack', whirl: 'spearWhirl', lunge: 'spearLunge', plunge: 'plungeSlam',
  thrust: 'spearLunge', rise: 'swordBack', sweep: 'swordSlash', launch: 'swordSlash', air1: 'swordSlash', air2: 'swordBack', air3: 'swordSlash',
  storm: 'spearLunge', wheel: 'spearWhirl', dive: 'plungeSlam' };
const keeperHit = { slash: 'swordHit', backslash: 'swordHit', whirl: 'spearHit', lunge: 'spearHit', smash: 'hitBig', plunge: 'hitBig', dawn: 'fireHit',
  throw: 'spearHit', volley: 'spearHit', crack: 'hitBig', thrust: 'spearHit', rise: 'swordHit', sweep: 'swordHit', launch: 'swordHit',
  air1: 'swordHit', air2: 'swordHit', air3: 'swordHit', storm: 'spearHit', wheel: 'swordHit',
  heave: 'hitBig', ram: 'hitBig', upswing: 'hitBig', dive: 'spearHit' };
const keeperPower = { hammer: 'hammerBoom', dawn: 'dawnBurst' };
const keeperSwings = Object.fromEntries(['slash', 'backslash', 'whirl', 'lunge', 'smash', 'plunge', 'dawn'].map(move => {
  const blade = keeperSwing[move] ? [keeperSwing[move]] : [];
  return [move, [blade, [...blade, 'fireSwing']]];
}));
const keeperHits = Object.fromEntries(Object.entries(keeperHit).map(([move, name]) => {
  const blow = name === 'hitBig' || name === 'fireHit' ? [name] : [name, 'hitSmall'];
  return [move, [blow, blow.includes('fireHit') ? blow : [...blow, 'fireHit']]];
}));


const noSound = [];
const sound = (choose, priority = 1, bus = 'world') => ({ choose, priority, bus });
const fixed = (name, priority, bus) => sound(() => name, priority, bus);
// Who speaks on the isle: a short sound of each voice under the words (story.md, rules for words 6). The speakers
// with recordings (tools/sounds.py voices, public/sound/voice*.ogg) have takes, and each take a stand-in in code
// for a browser without the files: two syllables, the speaker's own pitch and grain, a little higher or lower.
function speaker(hz, wave, grit, length = .22) {
  return effect(length + .03, function* (_, s) {
    s.tone(wave, hz, hz * 1.18, 0, .11, length * .45, .012);
    yield;
    s.tone(wave, hz * 1.12, hz * .94, length * .5, .09, length * .5, .02);
    yield;
    if (grit) s.hush(hz * 3, hz * 2.2, 1.4, 0, .05 * grit, length, .01);
  }, 16000);
}
// Flick crackles: a little fire that talks too fast.
const flick = k => effect(.2, function* (_, s) {
  s.tone('triangle', 880 * k, 1240 * k, 0, .09, .07, .006);
  yield;
  s.tone('triangle', 1180 * k, 930 * k, .08, .08, .08, .01);
  yield;
  s.hush(4200, 2600, 1.8, 0, .07, .17, .004);
}, 24000);
const PITCHES = [1, 1.08, .93, 1.15, .97];
const TAKES = {
  voiceFlick: [5, flick], voiceTavi: [5, k => speaker(330 * k, 'triangle', 0)], voiceHalden: [5, k => speaker(170 * k, 'triangle', .4, .26)],
  voiceOrrin: [4, k => speaker(150 * k, 'sine', .6, .3)], voiceKing: [4, k => speaker(95 * k, 'sine', 1.4, .36)],
  voiceOdd: [5, k => speaker(420 * k, 'sine', .3, .2)],
  // The Hearth's child and the tall one (tools/sounds.py voices: the same women's hms, higher and lower).
  voiceChild: [3, k => speaker(620 * k, 'sine', .2, .14)], voiceHeart: [3, k => speaker(300 * k, 'sine', .4, .24)]
};
const VOICES = {
  ...Object.fromEntries(Object.entries(TAKES).flatMap(([name, [count, make]]) =>
    PITCHES.slice(0, count).map((k, i) => [name + i, make(k)]))),
  // They come later, and speak in code until then.
  voicePip: speaker(560, 'triangle', 0, .16), voiceDorn: speaker(130, 'triangle', .8, .28), voiceMirel: speaker(260, 'sine', .5, .26),
  // The card of a fall lands: a slap of paper on the table; a page found for the first time: paper and a small bell.
  slap: effect(.16, function* (_, s) { s.hush(1400, 380, .7, 0, .34, .12, .002, 'lowpass'); yield; s.tone('sine', 140, 70, 0, .14, .09); }),
  page: effect(.5, function* (_, s) { s.hush(3200, 1800, 1.2, 0, .12, .3, .05); yield; yield* s.chime([4, 6], 0, .09, .05, .4); }, 16000)
};
Object.assign(RECIPES, VOICES);
// A take of the speaker at random, never the one just heard: the same sound under two lines is a machine.
function anyTake(names, random) {
  let last = -1;
  return () => {
    let take = Math.floor(random() * names.length);
    if (names.length > 1 && take === last) take = (take + 1) % names.length;
    last = take;
    return names[take];
  };
}
const voiceRandom = randomFrom(0x51c3a7e5);
// Who speaks: the keeper and the crown are Halden and the King by the time a line reaches the sound (words.js VOICES).
const voices = { flick: 'voiceFlick', tavi: 'voiceTavi', orrin: 'voiceOrrin', halden: 'voiceHalden',
  keeper: 'voiceHalden', king: 'voiceKing', crown: 'voiceKing', odd: 'voiceOdd', pip: 'voicePip', dorn: 'voiceDorn', mirel: 'voiceMirel', child: 'voiceChild', heart: 'voiceHeart' };
// Preparing a speaker must not draw from the sequence of takes.
export function voiceTakes(who) {
  const name = voices[who] ?? voices.flick;
  return TAKES[name] ? PITCHES.slice(0, TAKES[name][0]).map((_, i) => name + i) : [name];
}
const VOICE_OF = Object.fromEntries(Object.keys(voices).map(who => {
  const names = voiceTakes(who);
  return [who, names.length === 1 ? () => names[0] : anyTake(names, voiceRandom)];
}));

export const SOUNDS = {
  voice: sound(e => (VOICE_OF[e.who] ?? VOICE_OF.flick)(), 2), slap: fixed('slap', 3, 'menu'), page: fixed('page', 2, 'menu'),
  back: fixed('back'), broken: sound(e => e.film ? 'bladeSnap' : 'broken', 3), burn: fixed('burn'), bushCut: fixed('bushCut'), card: fixed('card', 3, 'menu'),
  checkpoint: null, // The action that earned it already speaks.
  // The isle's glide opens and folds the cloak (open true or false); the shore's and the meadow's cue is a cloth in the wind.
  cloak: sound(e => e.open === undefined ? 'cloak' : e.open ? 'cloakOpen' : 'cloakFold', 2),
  part: null, // The isle goes on without a seam: only the picture changes.
  // The meadow's court on the isle (isle-meadow): the spear rising and drawn, the Watcher tearing a column out and
  // throwing the court's wall down. Their own sounds come with the meadow's sound rows; until then the engine's.
  spear: sound(e => e.state === 'taken' ? 'guardianWake' : 'guardianShift', 2),
  torn: fixed('guardianShift', 3),
  save: null, // The story's mark that a lasting thing changed (story.js): the game saves, nothing sounds.
  wallFalls: fixed('guardianShift', 3),
  // The awake Watcher sweeps the wall's heap off the ledge: its blocks roll over the cliff.
  heapSwept: fixed('guardianShift', 2),
  // A guardian braces against blows on his guard: the warning before his shove, a low grind of stone.
  brace: fixed('guardianShift', 2),
  // The shore: the broken sword trembles (the cloak's rustle stands in), the spark leaps into the lantern (the fire's breath).
  shard: sound(e => e.state === 'leap' ? 'fireBreath' : 'nibWave', 2),
  // A socket of the four fires comes to the isle's screen: a soft sound of ash (the fire's going out, kept low).
  socket: fixed('fireOut', 1, 'menu'),
  // The film of the first fire: its music from the score (sceneOf); its beats (`film`) sound below, `scene` is quiet.
  // Its beats: a breath at the leap, the flame, the sun and the span; the column taking with a low drum and a bell;
  // the wave's rush of wind.
  film: sound(e => e.beat === 'column' ? 'fireTake' : e.beat === 'wave' ? 'waveWind' : 'fireBreath', 1), scene: null,
  // The meadow's folk (levels/isle/meadow/folk.js): the hive taken and home, its swarm when dropped; Nib's wave and
  // his going; the goat's bleat and butt. The Hearth's bell in the wind and gulls come from the pictures (cues).
  hive: sound(e => e.state === 'calm' ? noSound : e.state === 'dropped' ? 'bees' : 'hive', 2),
  cageBeat: fixed('heartbeat', 3),
  nib: sound(e => e.state === 'gone' ? 'nibGone' : 'nibWave', 1),
  goat: sound(e => e.state === 'butt' ? 'goatButt' : e.state === 'tell' ? 'goatBell' : 'goatBleat', 2),
  bell: sound(e => !e.bell ? 'bell' : e.answer === 'none' ? 'shoreBellDull' : { high: 'shoreBellHigh', low: 'shoreBellLow' }[e.bell] ?? 'bell', 1),
  surge: fixed('surge', 1), gulls: fixed('gulls', 1),
  // The shore's tide changing its way (src/levels/isle/shore/tide.js): the sea's own breath and roar are the place's
  // sound, drawn from its state (the shore's stage), not one cue.
  tide: null,
  // The floater settles across the gut: its creak and thump come with the shore's own sounds (shore stage).
  floated: null,
  // Mother Tide's fight (isle-shore): her sounds come with her picture (step C); a wall's splash is the splash.
  tideFight: null, withdraw: null,
  // The crab's crate takes a blow: a hard wooden clank.
  shieldBlock: fixed('stone', 1),
  // The Dawn at the bottom of its hole: its scene and its rising light; the black mist burned away by it.
  dawnLight: sound(e => e.state === 'rise' ? 'fireTake' : 'fireBreath', 1),
  mist: fixed('waveClear', 1),
  // The wall of water lays a crab on its back; it takes a Drowned home (the wave's own roar is their sound).
  flip: null, swept: null,
  // The crab heaves a hero off its shield: the shield's thud.
  heave: fixed('stone', 1),
  // The shell on the reef says its line: a hollow sea-sound under the old voice.
  shell: fixed('bell', 1),
  bench: null, // Resting at the Hearth's bench: the save's own soft sound and the hearts filling say it.
  // The Hearth wakes (isle-hearth): its camp fire takes from the lantern, a door opens (wood, as a chest's lid), the
  // window lamp takes fire, the lectern's book opens a page.
  hearthFire: fixed('fireTake', 1), hearthLook: null, // the eye's turn to the fire: Flick's line is its sound
  cloakHint: fixed('cloak', 1), // the cloak flutters as Flick shouts that it opens again
  warmCatch: fixed('cloak', .7), // the warm air takes a shut cloak's fall near the ground
 
  hearthDoor: fixed('chest', 1), lamp: fixed('fireBreath', 1), lectern: fixed('page', 1),
  // The Hearth's people: a stone one knocked on answers with a soft knock; the warmer's words and her startle are
  // her line and her face.
  // The tall one's stone breaks as she wakes: the stone's knock.
  stoneKnock: fixed('stepStone0', 1), heartWakes: fixed('stepStone0', 1), folkTalk: null, folkStartle: null,
  // The bridge's foot struck or leapt at before the fourth fire: a dull short knock, shut, not broken.
  footShut: fixed('toyKnock0', 1),

  firstLook: null, // The eye's glance at the mountain: Flick's line is its sound.
  deedLook: null, // The eye going after the Watcher to the breach: his steps are its sound.
  wayLook: null, // The eye's way from the swept heap to the bowl: the sweep and Flick's line are its sounds.
  title: null, // The game's name on the first flight: the wind and the open cloak already speak there.
  memory: null, // A memory begins and ends with its own scene and words (the terrace); the music's side takes it.
  bowl: sound(e => e.state === 'words' ? noSound : e.state === 'lit' ? 'guardianWake' : 'guardianShift', 3),
  pushed: null, // A lift's push against a wall is felt in the picture.
  lifeOut: null, // The guardian's catch that follows has its own sounds.
  unveil: null, // The hammer's film hands the screen back: the row of fires speaks with its own break.
  spare: null, // The King lets go while the row of fires shows a loss: the loss has its own sound.
  chest: fixed('chest'), crash: fixed('crash'), dark: fixed('dark'),
  // The stairs crumble 4 times a second: one take plays out, and the next overlaps its last .3 s.
  crumble: { ...fixed('crumble'), hold: .3 },
  dash: fixed('dash', 2), dashHit: fixed('gust', 2), door: fixed('door'), down: fixed('down', 3),
  fed: sound(e => e.name === 'eye' ? 'fedEye' : 'fed'), fell: fixed('fell', 2),
  flinch: null, // The sword hit already sounds.
  say: null, // A spoken line is text; its scene carries the sound.
  // Memory 2's shield (isle-hunt): a fall on it is heard by its hit. The snow's puff comes with M2's sound rows.
  shield: null,
  gate: fixed('gate'), heal: fixed('heal'), heartDrop: fixed('heartDrop'), heartTake: fixed('heartTake'),
  // A blow on a guardian's guard: a dull clang of stone, not the cut's ring (it takes only a share of the blow).
  hit: sound(e => e.guarded ? 'ward' : e.armor ? ['armorClang', 'hitSmall'] : keeperHits[e.move] ? keeperHits[e.move][Number(!!e.fire)] : e.enemyType === 'shadow' ? shadowHits[e.index] ?? shadowHits[0] : hits[hitBy[e.enemyType]]?.[Number(e.index === 2) + (e.fire ? 2 : 0)], 2),
  hurt: fixed('hurt', 3), jump: fixed('jump', 2),
  kill: sound(e => ['shade', 'husk', 'soldier'].includes(e.enemyType) ? (e.fire ? shadeKillFire : 'shadeKill') : (e.fire ? killFire : 'kill'), 2),
  land: sound(e => e.hard ? 'landHard' : 'land', 2), mirror: fixed('mirror'),
  offer: null, // The chest chime covers the offer.
  out: fixed('fireOut'),
  retry: null, // A retry clears old sounds.
  rise: sound(() => ['rise', 'shadowRise'], 3), bellow: fixed('shadowRoar', 3), roar: sound(() => ['shadowRoar', 'thunder0'], 3),
  // The vigil's duels: the King catches the hammer; the guardian is finished on its knee and falls as stone.
  // The hammer's film (the vigil): the swing, the claw closing round its head, the stone bursting in his hand.
  catch: sound(() => ['hammerSwing'], 3), grip: sound(() => ['slam'], 3), burst: sound(() => ['hammerBoom', 'crumble', 'shadowRoar'], 3), pierce: sound(() => ['spearHit', 'shadowHurt0'], 3), cast: sound(() => ['dawnBurst'], 3), river: sound(() => ['burn'], 3), dawnHit: sound(() => ['shadowHurt0'], 3), ribs: sound(() => ['shadowRoar'], 3), eaten: sound(() => ['shadowFire'], 3), snap: sound(() => ['crumble', 'shadowFire'], 3), finish: sound(e => e.tavi ? 'finishBlow' : ['hammerBoom', 'thunder0'], 3), felled: sound(() => ['slam', 'stone'], 3),
  // Tavi's finishing blow on the isle rings (blows.js marks it `tavi`); every finish of the vigil booms.
  still: null,
  doom: null, // The last blow's glint speaks.
  kneel: sound(() => ['slam', 'shadowHurt1'], 3), slain: sound(() => ['shadowDie', 'thunder0', 'shadowPillar'], 3),
  stride: sound(e => e.foot ? 'shadowStep1' : 'shadowStep0', 1),
  caught: fixed('tired'), stuck: fixed('stone'), stagger: fixed('tired'),
  block: fixed('stone'), blockLand: fixed('stone'), blockBreak: fixed('stone'), blockReturn: fixed('stone'),
  shed: fixed('stone'), armLost: fixed('stone'), armorBreak: sound(() => ['armorBreak', 'hitBig'], 3),
  partCracked: fixed('stone'), partBroken: fixed('stone', 2), downed: sound(() => ['slam', 'stone'], 3),
  coreStrike: fixed('hammerBoom', 3), goldCracks: fixed('stone'), pieceFall: fixed('stone'), dustWave: fixed('slam', 3),
  stomp: sound(e => e.foot ? 'shadowStep1' : 'shadowStep0', 1), sea: fixed('sea'), seeker: fixed('seeker'), solved: fixed('solved'),
  spawn: null, // Room for the first warning.
  step: null, // This marks a level change. Feet are driven by movement.
  stone: fixed('stone', 3),
  // A Warden stone's strike lands on the same tick as its `stone` event, which alone speaks for it.
  strike: sound(e => e.follow ? noSound : e.enemyType === 'shadow' ? shadowStrike[e.move] : e.enemyType === 'warden' && e.move === 'stones' ? noSound : strikeBy[e.enemyType], 3),
  // The meadow chooses by `index`; the Keeper's blows by `move`.
  swing: sound(e => keeperSwings[e.move] ? keeperSwings[e.move][Number(!!e.fire)] : (swings[e.index] ?? swings[0])[Number(!!e.cut) + (e.fire ? 2 : 0)], 2),
  tell: sound(e => e.enemyType === 'shadow' ? shadowTell[e.move] : tellBy[e.enemyType], 3),
  tired: sound(e => e.enemyType === 'shadow' ? 'shadowTired' : 'tired'), wake: fixed('wake'), ward: fixed('ward', 3),
  wave: null, // Each wave opens with enemy warnings.
  horde: null, // So does each wave of the vigil's crowd.
  // The isle's glints say by colour whether to answer or to get away; the vigil's colossus and King have their own;
  // the vigil's crowd glints by its blow.
  glint: sound(e => e.color === 'violet' ? 'glintViolet' : e.color === 'white' ? 'glintWhite'
    : e.enemyType === 'colossus' ? 'glintGuardian' : e.enemyType === 'shadow' ? e.move === 'last' ? 'glintLast' : 'glintKing' : glints[e.move] ?? glints.claw, 3),
  counter: fixed('counterClang', 3), aftershock: fixed('aftershock', 2),
  kindle: fixed('burn', 2), grow: fixed('grow', 3, 'menu'), chestHeal: fixed('heal', 2), skewer: fixed('gust', 2),
  foeFall: null, // The throw that sent it speaks; its landing below does too.
  foeLand: sound(e => e.height > 3 ? 'landHard' : 'land', 1),
  contactEnd: null, // Contact bookkeeping only. The swing and the hit carry their own cues.
  aid: null, // Blockout only. Stage C gives each helper one cue per action, including Nib's rescue.
  guardian: null, // A guardian comes with its place's own scene and music.
  shrug: fixed('aftershock', 3), // A guardian throws off a hero who only mashes: a heavy thump.
  guardianPart: sound(e => e.begun ? noSound : 'guardianShift', 3), awake: fixed('guardianWake', 3),
  flare: fixed('burn', 3), // The statues' bowls burn the rest of a wave; its kills crackle with it.
  // The Keeper's arsenal. A spear's power speaks in its swing alone; a power the King takes goes out as a fire does.
  power: sound(e => keeperPower[e.name] ?? noSound, 3), dawnReady: fixed('dawnReady', 3), dawnDry: fixed('dawnDry', 1, 'menu'), lost: fixed('fireOut', 3),
  wayHint: null, // The lantern points without the King's fire-out cue.
  dropped: null, // A blow cut short by a lost power: the King's grab speaks for it.
  waveClear: fixed('waveClear'), wind: fixed('gust'), windHit: fixed('gust'),
  // A sword or spear is heard from its swing; a hammer, a plunge and the Dawn already as they wind up.
  // A switch blow (keeper-weapons) is heard at once: the new weapon comes in with fire.
  windup: sound(e => e.swap ? ['spearLunge', 'fireHit'] : keeperWindup[e.move] ?? noSound, 2),
  // A weapon taken into the hand: a short swish.
  weapon: fixed('swing0', 2),
  // The thrown spear: its whoosh on release, the burst where it stops, a knock on a wall; a block it meets speaks
  // through the burst, the guardian's own sounds through its script.
  throw: fixed('spearLunge', 2), spearBurst: sound(() => ['spearHit', 'fireHit'], 2),
  spearEnd: fixed('spearHit', 1), spearBlock: null, crack: null,
  won: null, // The stage handles the ending cue.
  hover: fixed('move', 3, 'menu'), confirm: fixed('confirm', 3, 'menu'),
  light: fixed('light'), start: fixed('start'), grind: fixed('grind'),
  flash: sound(e => thunderNames[e.variant ?? 0]),
  // The meadow's life (view cues): quiet, and the first to give way.
  birds: fixed('birds', 0), splash: fixed('splash', 0)
};

// The world's things. A take in turn for what breaks often, so the same sound never comes twice in a row.
const takes = names => {
  let n = 0;
  return () => names[n++ % names.length];
};
const woodTakes = takes(['toyWood0', 'toyWood1', 'toyWood2']), potTakes = takes(['toyPot0', 'toyPot1', 'toyPot2', 'toyPot3']);
const knockTakes = takes(['toyKnock0', 'toyKnock1']), grassTakes = takes(['toyGrass0', 'toyGrass1']);
const BREAKS = { pot: potTakes, crystal: takes(['toyGlass0', 'toyGlass1', 'toyGlass2']), stone: takes(['toyStone0', 'toyStone1']),
  bush: takes(['toyLeaves0', 'toyLeaves1']), loaf: takes(['toyLeaves1', 'toyLeaves0']), rope: takes(['toyRope0', 'toyRope1']), smoke: () => 'toyRecede', gourd: () => noSound };
Object.assign(SOUNDS, {
  break: sound(e => e.how === 'fire' ? 'fireOut' : (BREAKS[e.kind] ?? woodTakes)(), 2),
  wear: sound(e => e.kind === 'column' ? 'toyStone0' : knockTakes(), 2), spark: fixed('toyClang', 2), ring: fixed('toyChime', 2),
  glow: fixed('toyGlow', 2), warm: fixed('burn', 1), recede: fixed('toyRecede', 1), noise: null, rest: null, burnt: null, peril: null,
  topple: fixed('toyGroan', 3), fall: fixed('toyWhoosh', 2), thud: fixed('toyThud', 3), hiss: fixed('toyHiss', 3),
  blast: fixed('toyBoom', 3), shot: fixed('toyCannon', 3), creak: fixed('toyCreak', 2), seesaw: fixed('toyClack', 2),
  launch: fixed('toyLaunch', 2), roll: fixed('toyRoll', 1), quench: fixed('toySteam', 2),
  // A fire catches cell by cell: one take plays out before the next, so a field is a roar and not a hail.
  ignite: { ...fixed('toyCatch', 0), hold: .45 },
  grass: sound(() => grassTakes(), 1)
});
// The cave (isle-cave): a prism turns with its chime; the blind foes' doings; the hammer's echo; the seal. Their own
// recordings come with the cave's sound rows (step C); `heard` is the picture's ring, silent on purpose.
Object.assign(SOUNDS, {
  turn: fixed('toyChime', 2), heard: null, roostWake: null, roost: null, grounded: fixed('toyThud', 2), lurkWake: null,
  dig: fixed('toyRoll', 1), surface: fixed('toyThud', 2), swell: fixed('toyGroan', 2), thrownOut: fixed('toyThud', 3),
  echo: fixed('toyBoom', 3), hammer: null, seal: fixed('toyGlow', 3), listen: fixed('heartbeat', 3), bellSmash: fixed('toyBoom', 3), listenerWake: null, giveUp: null, dorn: null, whistle: null,
  guardianFinale: fixed('guardianShift', 3), vaultDown: fixed('toyBoom', 3),
  vaultFall: sound(e => e.what === 'column' ? noSound : 'toyStone0', 2),
  echoNote: fixed('toyChime', 2), echoFlat: fixed('toyClang', 1), echoBack: fixed('toyGlow', 3)
});

// The forest's events (isle-forest). Stand-ins from the sounds there are until the forest's own rows come with its
// sound step: the thornling rolled back and what it hits, the pretender dropping its pretence, the ring of thorns
// burnt open, the flame's scene, the glade breathing and rising, its torches and roots, Old Antler's panic and throw.
Object.assign(SOUNDS, {
  rollBack: fixed('toyRoll', 2), rollHit: fixed('toyThud', 2), reveal: fixed('toyGroan', 2), ringOpen: fixed('fireOut', 2),
  flame: sound(e => e.state === 'taken' ? 'fireTake' : 'fireBreath', 2), breathe: fixed('fireBreath', 1),
  rise: fixed('guardianWake', 3), torch: fixed('toyCatch', 2), rootBurn: fixed('burn', 2), rootBurnt: fixed('guardianShift', 3),
  flare: fixed('fireBreath', 1), panic: fixed('guardianShift', 2), thrown: fixed('toyWhoosh', 2), gladeTurned: null,
  // Part 2: a dry patch starts smoking where his stamp struck sparks (a hiss); his step back from it (a groan of wood).
  smoulder: fixed('toyHiss', 2), shy: fixed('toyGroan', 2),
  // The burning tree's crackle, placed at it: louder as one comes nearer.
  crackle: fixed('burn', 1)
});

// The hunt (isle-hunt, src/hunt.js): the King's hand. Each is placed at the hand (or where it struck), so it comes from
// its side. The dark falls with thunder and his roar; the reach (its fingers opening, the warning) is his roar, the
// touch a slam; the Ward's burn his hurt and a fire going out; what holds it up groans by its kind. The rumble while it
// stalks is the picture's cue (view/stages/isle/hunt.js), louder (`loud`) as its fingers open. Fleeing foes are silent:
// the hand speaks; one swept up by its touch dies as a kill does.
// The vigil replaces these recipes with long recordings. Bring up only the hand's low note sooner
// so the start of the dive is audible while the breath and noise still swell at their own pace.
Object.assign(RECIPES, { huntRoar: growl(74, 1.7, .5, .055), huntRise: growl(44, 3, .3, .034), huntCrumble: RECIPES.crumble });
const huntSounds = { begin: ['thunder0', 'huntRoar'], again: 'huntRise', take: ['slam', 'huntCrumble'], reach: 'huntRoar',
  caught: ['slam', 'huntRoar'], burnt: ['shadowHurt0', 'fireOut'], beat: ['gust', 'slam'], missed: 'aftershock' };
const snagSounds = { heavy: ['toyGroan', 'shadowHurt1'], wood: ['toyWood0', 'shadowHurt1'], fire: ['toyHiss', 'shadowHurt1'] };
Object.assign(SOUNDS, {
  hunt: sound(e => huntSounds[e.state] ?? 'huntRoar', 3),
  slam: sound(() => ['slam', 'aftershock'], 3),
  snag: sound(e => snagSounds[e.kind] ?? snagSounds.heavy, 3),
  rumble: fixed('guardianShift', 1),
  flee: null, swept: fixed('kill', 2)
});

export function place(e, ear, out = {}) {
  const located = ear && Number.isFinite(e.x) && Number.isFinite(e.z);
  const dx = located ? e.x - ear.x : 0, dz = located ? e.z - ear.z : 0;
  const distance = Math.hypot(dx, dz);
  out.distance = distance;
  out.pan = Math.max(-.85, Math.min(.85, located ? (dx * ear.rx + dz * ear.rz) / Math.max(4, distance) : 0));
  out.gain = 1 / (1 + Math.max(0, distance - 6) / 14);
  return out;
}
