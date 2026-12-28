// The terrace after the last keeper has gone. A single warm light changes hands.
import * as THREE from 'three';
import { TERRACE, TOWARD } from '../../../../levels/isle/terrace/place.js';
import { SPARK } from '../../../../levels/isle/terrace/spark.js';
import { makeOrrinPose } from './winters.js';

const step = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);
export function sparkNight(dusk) {
  return { ...dusk, skyTop: [.003, .005, .035], middleAway: [.013, .024, .084], middleSun: [.04, .055, .16],
    horizonAway: [.023, .037, .105], horizonSun: [.048, .065, .16], sunlight: [.12, .18, .4],
    skylight: [.16, .22, .47], bounce: [.065, .08, .18], side: [.24, .28, .58], moteColor: [.7, .85, 1.6],
    clouds: { ...dusk.clouds, hot: [.12, .15, .32], hotSun: [.16, .2, .39], mid: [.035, .052, .12], dark: [.01, .015, .06] } };
}

export function sparkPose(run, mix) {
  const s = run.story;
  if (s.phase !== 'gift') return null;
  const t = run.tick + mix - s.gift;
  return { yaw: Math.atan2(run.hero.fx, run.hero.fz), clip: 'Idle', moment: (t / 220) % 1 };
}

const eye = new THREE.Vector3(), aim = new THREE.Vector3();
export function sparkShot(run, rig, at, o, real, calm) {
  const s = run.story, shot = rig.shot, tall = rig.camera.aspect < 1;
  const dx = o.x - at.x, dz = o.z - at.z, d = Math.hypot(dx, dz);
  const fx = d ? dx / d : TOWARD.x, fz = d ? dz / d : TOWARD.z;
  const t = s.phase === 'gift' ? run.tick - s.gift : 0;
  const low = step(0, 140, t), close = step(210, 395, t) - step(820, 1030, t);
  const first = 1 - step(0, SPARK.intro, run.tick - s.at);
  // From behind the pupil into profile. Orrin's open left palm faces the lens.
  const knee = s.down == null ? 0 : step(0, 36, run.tick - s.down);
  // Look over the pupil's raised blade while Orrin waits. Settle back into
  // profile before the spark leaves his palm.
  const waiting = knee * (1 - low);
  const angle = .45 + knee * .72 + low * .25 - close * .44 + waiting * .78;
  const focus = Math.min(d * .5, 1.7) + close * (tall ? .59 : .38);
  aim.set(at.x + fx * focus, at.y + 1.05 - .16 * low + .14 * close, at.z + fz * focus);
  const dist = (tall ? 6.2 : 4.65) + Math.max(0, d - 3) * .43
    - low * (tall ? .85 : 1.35) - close * (tall ? 1.63 : .95);
  eye.set(aim.x - dist * (fx * Math.cos(angle) + fz * Math.sin(angle)), aim.y + 1.4 + first * 2 - low * 1.04 + waiting * (tall ? 3 : 2.05),
    aim.z - dist * (fz * Math.cos(angle) - fx * Math.sin(angle)));
  const k = !shot.memory || calm ? 1 : 1 - Math.exp(-9 * real);
  shot.at.lerp(eye, k); shot.to.lerp(aim, k);
  shot.lens = 46 - 4 * close; shot.on = 1; shot.memory = shot.free = true;
  rig.yaw = Math.atan2(shot.to.x - shot.at.x, shot.to.z - shot.at.z);
}

export function buildSpark() {
  const group = new THREE.Group();
  group.visible = false;
  const pose = makeOrrinPose(group, TERRACE.y);
  const flame = new THREE.Group();
  const bead = new THREE.Mesh(new THREE.IcosahedronGeometry(.068, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.65, .58) }));
  bead.scale.y = 1.36;
  // A soft aureole and four fine rays. No texture or separate light pass.
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 p; void main(){p=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 p;
      void main() {
        float r = length(p);
        float crossLight = exp(-abs(p.x * p.y)*1650.) * exp(-r*10.);
        float a = (1.-smoothstep(.28,.5,r)) * (exp(-r*10.) + .7*crossLight);
        gl_FragColor = vec4(vec3(2.2,.77,.105)*a,1.);
      }`
  }));
  flame.add(bead, rays);
  group.add(flame);
  const to = new THREE.Vector3(), hand = new THREE.Vector3(), tip = new THREE.Vector3();
  let hero = null;
  return {
    group,
    hold(body) { hero = body; },
    lights() {
      if (!flame.visible || !group.visible) return [];
      const { x, y, z } = flame.position;
      return [{ x, y, z, r: 3.4, strength: 2.15 * flame.scale.x }];
    },
    update(run, frame) {
      const s = run.part === 'terrace' && run.story.n === 3 && run.story;
      if (!s) {
        if (group.visible) pose.release();
        group.visible = false;
        hero = null;
        return;
      }
      group.visible = true;
      const o = run.enemies.find(e => e.type === 'orrin');
      const t = run.tick + frame.mix, age = t - s.gift;
      flame.visible = false;
      if (!o || s.down == null) return;
      const gift = s.phase === 'gift', chest = gift ? step(35, SPARK.chest, age) : 0;
      const out = gift ? step(SPARK.draw, SPARK.speak, age) * .52 + step(SPARK.give, SPARK.warm, age) * .48 : 0;
      const palm = pose(o, step(0, 32, t - s.down), 0, { chest, out });
      if (!palm?.on) return;
      if (!gift) {
        // The glint over the kneeling teacher beats again in the second window.
        const beat = (t - s.down) % (s.again ? 60 : 100);
        if (s.finished) return;
        flame.position.set(o.x, TERRACE.y + 1.7, o.z);
        flame.scale.setScalar(.27 + .36 * Math.sin(Math.min(45, beat) * Math.PI / 45));
      } else {
        if (age < SPARK.draw) return;
        // heroPose holds this frame's model. Both matrices are read after the clip
        // has posed the arm, even before the unlit sword has a fire of its own.
        const fly = step(SPARK.warm, SPARK.blade, age);
        flame.position.copy(palm.at);
        if (hero?.keeper && fly > 0) {
          hero.group.updateWorldMatrix(true, true);
          hero.sword.getWorldPosition(hand);
          hero.tip(tip);
          to.lerpVectors(hand, tip, .67);
          flame.position.lerp(to, fly);
          flame.position.y += .26 * Math.sin(Math.PI * fly);
        }
        flame.scale.setScalar(.74 * step(SPARK.draw, SPARK.draw + 32, age) * (1 + .075 * Math.sin(age * .13) + .33 * Math.sin(Math.PI * fly)));
      }
      flame.visible = true;
      rays.quaternion.copy(frame.camera.quaternion);
      bead.rotation.y = t * .035;
    }
  };
}
