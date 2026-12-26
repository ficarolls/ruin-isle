// The forest's picture: its frame for the stage. The land and its big forms are land.js, its light light.js (isle-wood);
// Old Antler, Pip and the scene of the power are beings.js (isle-forest).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUNDS, EMBER, FLOOR, GLADE } from '../../../../levels/isle/forest/land.js';
import { flameHeroPose, flameShot, makeAntler, makePip } from './beings.js';
import { buildLand, eyeInTrunk } from './land.js';
import { bend, lights } from './light.js';

export const forestView = {
  name: 'forest',
  // The forest's foes, the most that stand at once (one group awake at a time; soldiers from two fires).
  foes: { thornling: 4, pretender: 2, soldier: 2 },
  files: ['husk', 'forest', 'antler', 'thornling', 'mimic', 'pip'],
  eyeBlock: eyeInTrunk,
  // Its fire on Old Antler's back in his glade: the colour wave runs from there over the whole forest.
  fire: { x: GLADE.x, y: FLOOR + 4, z: GLADE.z, reach: 170, box: { x0: BOUNDS.x0, z0: BOUNDS.z0, x1: BOUNDS.x1, z1: -158 } },
  bend,
  lights,
  // The scene of the power and the hero in it (beings.js, isle-forest's).
  shot: flameShot,
  heroPose: flameHeroPose,
  build({ toon }, files) {
    const group = new THREE.Group();
    buildLand(group, toon, files);
    // The burning tree's crown of flame, and the small person of light of the power's scene (stand-in).
    const tongues = [[0, 0, 2.2, 7], [1.2, .6, 1.3, 5], [-1.1, -.5, 1.4, 5.5], [.3, -1.2, 1.1, 4.4], [-.4, 1.1, 1, 4]]
      .map(([dx, dz, r, h]) => new THREE.ConeGeometry(r, h, 7).translate(EMBER.x + dx, FLOOR + 6.5 + h / 2, EMBER.z + dz));
    const flame = new THREE.Mesh(mergeGeometries(tongues), new THREE.MeshBasicMaterial({ color: 0xffb648 }));
    flame.name = 'forest-flame';
    const spark = new THREE.Group(), light = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
    spark.add(new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8).translate(0, .62, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.2, .55, 8).translate(0, .27, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.06, .4, 5).rotateZ(1.1).translate(-.2, .38, 0), light),
      new THREE.Mesh(new THREE.ConeGeometry(.06, .4, 5).rotateZ(-1.1).translate(.2, .38, 0), light));
    spark.visible = false;
    group.add(flame, spark);
    const antler = makeAntler(files.antler, toon);
    group.add(antler.group);
    const pip = makePip(files.pip, toon);
    group.add(pip.group);
    return {
      group,
      update(run) {
        const s = run.parts?.forest && (run.part === 'forest' ? run.story : run.parts.forest.story);
        if (!s?.board) return;
        spark.visible = run.part === 'forest' && s.flame === 'scene';
        if (spark.visible) {
          const t = s.flameTick / 60, h = run.hero, crown = { x: EMBER.x, y: FLOOR + 8, z: EMBER.z };
          const lantern = { x: h.x + h.fz * .5, y: h.y + 1.4, z: h.z - h.fx * .5 }, blade = { x: h.x + h.fx * .6, y: h.y + 2.4, z: h.z + h.fz * .6 };
          const lerp3 = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
          const ease = k => k * k * (3 - 2 * k);
          const p = t < 1.2 ? crown : t < 2.8 ? lerp3(crown, lantern, ease((t - 1.2) / 1.6)) : t < 3.8 ? lantern : lerp3(lantern, blade, ease(Math.min(1, (t - 3.8) / .8)));
          spark.position.set(p.x, p.y + (t < 1.2 ? Math.sin(t * 5) * .15 : 0), p.z);
          spark.lookAt(lantern.x, spark.position.y, lantern.z);
          spark.scale.setScalar(t > 4.6 ? Math.max(.01, 1 - (t - 4.6) * 2.5) : 1);
        }
        antler.update(run, s);
        pip.update(run);
      }
    };
  }
};

