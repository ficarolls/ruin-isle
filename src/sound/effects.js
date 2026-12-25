import { note, song } from './synth.js';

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
const growl = (hz, seconds, gain = .34) => low(seconds + .02, function* (_, s) {
  s.tone('sawtooth', hz, hz * .72, 0, gain * .55, seconds, seconds * .2);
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

const swings = ['swing0', 'swing1', 'swing2'].map(name => [name, [name, 'swingCut'], [name, 'fireSwing'], [name, 'swingCut', 'fireSwing']]);
const hits = Object.fromEntries(['hitBlob', 'hitRaider', 'hitStone', 'hitWarden', 'shadeHit'].map(name => [
  name, [[name, 'hitSmall'], [name, 'hitBig'], [name, 'hitSmall', 'fireHit'], [name, 'hitBig', 'fireHit']]
]));
const hitBy = { blob: 'hitBlob', raider: 'hitRaider', tusker: 'hitStone', warden: 'hitWarden', shade: 'shadeHit', shadow: 'hitStone', colossus: 'hitWarden', husk: 'shadeHit', soldier: 'shadeHit' };
const tellBy = { warden: 'tellWarden', colossus: 'tellWarden', tusker: 'tellTusker', raider: 'tellRaider', blob: 'tellBlob', shade: 'shadeTell', husk: 'shadeTell', soldier: 'shadeTell' };
const strikeBy = { warden: 'strikeWarden', colossus: 'strikeWarden', tusker: 'strikeTusker', raider: 'strikeRaider', blob: 'strikeBlob', shade: 'shadeStrike', husk: 'shadeStrike', soldier: 'shadeStrike' };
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
export const SOUNDS = {
  back: fixed('back'), broken: sound(e => e.film ? 'bladeSnap' : 'broken', 3), burn: fixed('burn'), bushCut: fixed('bushCut'), card: fixed('card', 3, 'menu'),
  checkpoint: null, // The action that earned it already speaks.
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
  gate: fixed('gate'), heal: fixed('heal'), heartDrop: fixed('heartDrop'), heartTake: fixed('heartTake'),
  hit: sound(e => e.armor ? ['armorClang', 'hitSmall'] : keeperHits[e.move] ? keeperHits[e.move][Number(!!e.fire)] : e.enemyType === 'shadow' ? shadowHits[e.index] ?? shadowHits[0] : hits[hitBy[e.enemyType]]?.[Number(e.index === 2) + (e.fire ? 2 : 0)], 2),
  hurt: fixed('hurt', 3), jump: fixed('jump', 2),
  kill: sound(e => ['shade', 'husk', 'soldier'].includes(e.enemyType) ? (e.fire ? shadeKillFire : 'shadeKill') : (e.fire ? killFire : 'kill'), 2),
  land: sound(e => e.hard ? 'landHard' : 'land', 2), mirror: fixed('mirror'),
  offer: null, // The chest chime covers the offer.
  out: fixed('fireOut'),
  retry: null, // A retry clears old sounds.
  rise: sound(() => ['rise', 'shadowRise'], 3), bellow: fixed('shadowRoar', 3), roar: sound(() => ['shadowRoar', 'thunder0'], 3),
  // The vigil's duels: the King catches the hammer; the guardian is finished on its knee and falls as stone.
  // The hammer's film: the swing, the claw closing round its head, the stone bursting in his hand.
  catch: sound(() => ['hammerSwing'], 3), grip: sound(() => ['slam'], 3), burst: sound(() => ['hammerBoom', 'crumble', 'shadowRoar'], 3), pierce: sound(() => ['spearHit', 'shadowHurt0'], 3), cast: sound(() => ['dawnBurst'], 3), river: sound(() => ['burn'], 3), dawnHit: sound(() => ['shadowHurt0'], 3), ribs: sound(() => ['shadowRoar'], 3), eaten: sound(() => ['shadowFire'], 3), snap: sound(() => ['crumble', 'shadowFire'], 3), finish: sound(() => ['hammerBoom', 'thunder0'], 3), felled: sound(() => ['slam', 'stone'], 3),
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
  strike: sound(e => e.enemyType === 'shadow' ? shadowStrike[e.move] : e.enemyType === 'warden' && e.move === 'stones' ? noSound : strikeBy[e.enemyType], 3),
  // The meadow chooses by `index`; the Keeper's blows by `move`.
  swing: sound(e => keeperSwings[e.move] ? keeperSwings[e.move][Number(!!e.fire)] : (swings[e.index] ?? swings[0])[Number(!!e.cut) + (e.fire ? 2 : 0)], 2),
  tell: sound(e => e.enemyType === 'shadow' ? shadowTell[e.move] : tellBy[e.enemyType], 3),
  tired: sound(e => e.enemyType === 'shadow' ? 'shadowTired' : 'tired'), wake: fixed('wake'), ward: fixed('ward', 3),
  wave: null, // Each wave opens with enemy warnings.
  horde: null, // So does each wave of the vigil's crowd.
  glint: sound(e => e.enemyType === 'colossus' ? 'glintGuardian' : e.enemyType === 'shadow' ? e.move === 'last' ? 'glintLast' : 'glintKing' : glints[e.move] ?? glints.claw, 3),
  flare: fixed('burn', 3), // The statues' bowls burn the rest of a wave; its kills crackle with it.
  // The Keeper's arsenal. A spear's power speaks in its swing alone; a power the King takes goes out as a fire does.
  power: sound(e => keeperPower[e.name] ?? noSound, 3), dawnReady: fixed('dawnReady', 3), dawnDry: fixed('dawnDry', 1, 'menu'), lost: fixed('fireOut', 3),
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
  birds: fixed('birds', 0), splash: fixed('splash', 0), cloak: fixed('cloak', 0)
};

export function place(e, ear, out = {}) {
  const located = ear && Number.isFinite(e.x) && Number.isFinite(e.z);
  const dx = located ? e.x - ear.x : 0, dz = located ? e.z - ear.z : 0;
  const distance = Math.hypot(dx, dz);
  out.distance = distance;
  out.pan = Math.max(-.85, Math.min(.85, located ? (dx * ear.rx + dz * ear.rz) / Math.max(4, distance) : 0));
  out.gain = 1 / (1 + Math.max(0, distance - 6) / 14);
  return out;
}
