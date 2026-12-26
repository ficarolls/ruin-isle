// The hunt's picture (isle-hunt), in plain blocks for now: the King's hand as a dark palm and five fingers where the
// rules hold it, its fingers' embers bright in its reach; the arm a dark column up into the eye; the noon gone dark
// while it runs. Its true picture (the King's arm and hand from shadow.glb, smoke, embers) comes after the forest.
import * as THREE from 'three';
import { HOURS } from './mood.js';

/** Noon gone dark: the night's light and sky, its moon hidden, while the hand hunts. */
const DARK = { ...HOURS[4], stormEye: 1 };

export const huntView = {
  name: 'hunt',
  hour: run => run.tale?.hunt === 'active' || run.hunt?.phase === 'burn' ? DARK : null,
  build({ toon }) {
    const group = new THREE.Group();
    const smoke = toon({ key: 'hunt-hand', albedo: 'diffuseColor.rgb = vec3(.06, .05, .07);' });
    const ember = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .9, .25) });
    const hand = new THREE.Group();
    hand.add(new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 7), smoke));
    const tips = [];
    for (let i = 0; i < 5; i++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(.9, .9, i === 0 ? 4.5 : 7), smoke);
      finger.position.set(-2.4 + i * 1.2, -.3, i === 0 ? 1 : 6.8);
      if (i === 0) { finger.position.set(-3.6, -.3, 1); finger.rotation.y = .8; }
      const tip = new THREE.Mesh(new THREE.SphereGeometry(.5, 8, 6), ember);
      tip.position.copy(finger.position).add(new THREE.Vector3(0, -.2, i === 0 ? 2 : 3.6));
      hand.add(finger, tip);
      tips.push(tip);
    }
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4, 1, 10).translate(0, .5, 0), smoke);
    group.add(hand, arm);
    group.visible = false;
    const up = new THREE.Vector3();
    return {
      group,
      update(run, frame) {
        const h = run.hunt;
        group.visible = !!h && h.phase !== 'burn';
        if (!group.visible) return;
        const ground = frame?.ground?.(h.hand.x, h.hand.z) ?? run.hero.y;
        hand.position.set(h.hand.x, ground + h.hand.h + .6, h.hand.z);
        // The palm faces down, its fingers toward him.
        hand.rotation.y = Math.atan2(run.hero.x - h.hand.x, run.hero.z - h.hand.z);
        const burning = h.phase === 'reach' ? 1 + 2 * Math.min(1, h.t / 16) : h.phase === 'recoil' ? .4 : 1;
        for (const tip of tips) tip.scale.setScalar(burning);
        // The arm: from the palm up to the eye of the storm, high in the north.
        const top = up.set(h.hand.x * .3, 260, -560);
        const len = top.distanceTo(hand.position);
        arm.position.copy(hand.position);
        arm.scale.set(1, len, 1);
        arm.lookAt(top);
        arm.rotateX(Math.PI / 2);
      }
    };
  }
};
