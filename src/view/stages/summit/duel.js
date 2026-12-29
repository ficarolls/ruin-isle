import * as THREE from 'three';

// Block poses belong to the stage, as do the other island guardians.
// The smoke in flight has no solid centre. The stationary smoke holds a sun.
export function duel(temple, block) {
  const body = new THREE.Group(), trail = new THREE.Group(), veil = new THREE.Group();
  temple.add(body, trail, veil);
  const dark = 0x372343, gold = 0xffc971, light = 0xffefa2;
  const coat = block(0, .47, 0, .72, 1, .48, dark, false, body);
  block(0, 1.47, 0, .5, .5, .45, 0x80516c, false, body);
  block(0, 1.69, .24, .38, .08, .06, light, true, body);
  for (const side of [-1, 1]) {
    block(side * .2, 0, 0, .24, .54, .32, dark, false, body);
    block(side * .45, .75, 0, .19, .62, .27, 0x804060, false, body);
    block(side * .25, 1.91, 0, .13, .32, .32, gold, true, body);
    for (let i = 0; i < 4; i++) {
      block(side * (.5 + .08 * i), .65 + .43 * i, -.56 * i, .3, .45, 1.1, 0xab7ae5, true, trail);
      block(side * 1.07, i, 0, .86, .9, 1, 0x815997, false, veil);
    }
  }
  const lamp = block(0, 1.03, .27, .26, .32, .1, gold, true, body);
  const cloak = block(0, .4, 0, .91, 1.05, .64, 0x55a3be, false, body);
  const sun = block(0, 1.5, .48, .9, .9, .9, light, true, veil);
  const shaft = block(.47, .9, .4, .08, .08, 1.25, light, true, body);
  const hammer = block(.47, .7, .98, .5, .5, .4, gold, true, body);
  const bar = block(0, 2.44, 0, 1.45, .08, .12, 0xff5668, true, body);
  const open = block(0, 2.24, 0, .66, .09, .14, 0x77ffe6, true, body);
  return run => {
    const g = run.enemies.find(e => e.guardian);
    const wait = ['lantern', 'crown', 'let', 'dawn'].includes(run.stepName);
    const king = g ? g.guard === 'king' : ['lantern', 'crown'].includes(run.stepName);
    const smoke = g?.state === 'tell' && g.move === 'smoke';
    body.visible = !!(g || wait) && !g?.airy && !smoke;
    trail.visible = !!g?.airy;
    veil.visible = smoke;
    if (!g && !wait) return;
    const x = g?.x ?? 0, y = (g?.y ?? (king ? 0 : 18)) + (g?.lift ?? 0);
    const z = g?.z ?? (king ? 0 : -56);
    for (const group of [body, trail, veil]) {
      group.position.set(x, y, z);
      group.rotation.y = g ? Math.atan2(g.fx, g.fz) : 0;
    }
    sun.rotation.z = run.tick * .05;
    const scale = king ? 2 : 1;
    const low = wait || ['open', 'stun', 'shift'].includes(g?.state);
    body.scale.set(scale, scale * (low ? .66 : 1), scale);
    bar.visible = !!g && !wait;
    bar.scale.x = g ? 1.45 * g.hp / g.maxHp : 0;
    open.visible = !wait && ['open', 'stun'].includes(g?.state);
    cloak.visible = !king && (run.stepName === 'dawn' || run.story.n === 4);
    coat.visible = !cloak.visible;
    lamp.visible = king && run.stepName !== 'crown';
    shaft.visible = !king && !wait;
    const weapon = g?.state === 'tell' && (g.weapon ?? g.path?.find(Boolean)?.weapon);
    shaft.scale.z = weapon === 'spear' ? 2.35 : 1.25;
    shaft.position.z = shaft.scale.z / 2;
    hammer.visible = shaft.visible && weapon === 'hammer';
  };
}
