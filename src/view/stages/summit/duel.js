import * as THREE from 'three';
import { STANCE } from '../../../levels/summit/teacher.js';
import { king } from '../../../levels/summit/king.js';
import { record } from '../../../arsenal.js';
import { blowPhase, WEAPON_NODES } from '../../arms.js';
import { cast } from './cast.js';
import { transfer, circlet } from './transfer.js';

const sequences = {
  pair: ['slash', 'backslash'], exchange: ['slash', 'backslash', 'lunge', 'crack'],
  rush: ['lunge'], plunge: ['plunge'], dawn: ['dawn']
};
const swings = {
  claws: ['Rake', 'Back', 'Crush'], wave: ['Sweep'], leap: ['Leap'], rush: ['Rush'],
  breath: ['Breath'], pillars: ['Pillars'], hands: ['Rake', 'Back'], spear: ['Rush']
};

export function keeperPose(run, g, blows) {
  const keeper = { level: 'vigil', tuning: run.tuning, story: { powers: { spear: true, hammer: true, dawn: true } } };
  let t = Math.max(0, g.stateTick - STANCE);
  for (const name of sequences[g.move]) {
    const move = record(keeper, name);
    const length = move.times[0] + move.times[1] + move.times[2];
    if (t < length) return { ...blowPhase(blows, move, t), weapon: move.weapon };
    t -= length;
  }
  return { clip: 'Idle', at: 0, weapon: 'sword' };
}

// The Shadow's authored contact is .6 into each clip. Bend the recovery
// before a second swing, keeping the forward stroke on the exact mark.
function attack(body, g) {
  const clips = swings[g.move], hits = king.moves[g.move].hits;
  const tick = g.stateTick;
  let start = 0;
  for (let i = 0; i < clips.length; i++) {
    const hit = hits[i].at;
    const end = i + 1 < clips.length ? hit + (hits[i + 1].at - hit) * .3 : g.stateTicks;
    if (tick <= end) {
      const at = tick <= hit ? .6 * (tick - start) / (hit - start) : .6 + .4 * (tick - hit) / (end - hit);
      body.pose(clips[i], at);
      return;
    }
    start = end;
  }
}

export function duel(temple, files, teacher) {
  const story = transfer(temple, files, teacher);
  const fighter = cast(files.keeper, 'keeper');
  const weapons = {};
  for (const [weapon, name] of Object.entries(WEAPON_NODES)) {
    if (!name) continue;
    const node = fighter.model.getObjectByName(name);
    node.traverse(o => { o.visible = true; });
    weapons[weapon] = node;
  }
  const cape = fighter.model.getObjectByName('Cape');
  if (cape) cape.visible = false;
  const frame = new THREE.Group(), fog = new THREE.Group(), shade = new THREE.Group();
  const crown = circlet();
  temple.add(frame, fighter.group);
  frame.add(fog, shade, crown);
  const gem = new THREE.IcosahedronGeometry(1, 1);
  function jewel(group, color, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(gem, new THREE.MeshBasicMaterial({ color }));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    group.add(mesh);
    return mesh;
  }
  // A hood and two claws remain playable even if shadow.glb never arrives.
  jewel(shade, 0x332239, 0, 1.52, 0, 1.05, 1.65, .73);
  jewel(shade, 0x573252, 0, 3, .3, .72, .83, .76);
  for (const side of [-1, 1]) {
    jewel(shade, 0x392541, side * 1.1, 1.85, .57, .39, 1.23, .51);
    jewel(shade, 0xffcf6c, side * .29, 3.11, 1, .19, .059, .08);
  }
  const whorls = Array.from({ length: 12 }, (_, i) =>
    jewel(fog, i % 2 ? 0x795394 : 0xa77bcd, 0, 0, 0, 1, 1, 1));
  const sun = jewel(frame, 0xffeda3, 0, 1.8, .43, .57, .57, .57);
  const opening = new THREE.Mesh(new THREE.TorusGeometry(.33, .038, 6, 16), new THREE.MeshBasicMaterial({ color: 0x77ffe6 }));
  opening.rotation.x = Math.PI / 2;
  frame.add(opening);

  // The bright lance is held high in the stance. On a thrust use the true
  // end of this tick's reach, including a stride shortened by the rim.
  const shaft = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.034, .051, 2.35, 7), new THREE.MeshBasicMaterial({ color: 0xffda84 }));
  pole.position.y = -1.17;
  shaft.add(pole);
  jewel(shaft, 0x8cecff, 0, -.17, 0, .116, .24, .116);
  frame.add(shaft);
  const head = new THREE.Vector3();
  function draw(run, pair, shadow) {
    story.draw(run, pair);
    const g = !pair && run.enemies.find(e => e.guardian && e.hp > 0);
    const monarch = pair ? pair.king && (run.stepName !== 'crown' || run.story.age < 222) : g?.guard === 'king';
    const tell = g?.state === 'tell', smoke = tell && g.move === 'smoke';
    const body = monarch && !g?.airy && !smoke;
    if (shadow) shadow.group.visible = !!body;
    fighter.group.visible = !!g && !monarch;
    frame.visible = !!g || !!monarch;
    if (!frame.visible) return;
    const { x, y, z } = pair?.other ?? g;
    frame.position.set(x, y + (g?.lift ?? 0), z);
    frame.rotation.y = pair ? pair.other.yaw : Math.atan2(g.fx, g.fz);
    const low = g?.state === 'stun' || g?.state === 'open';
    shade.visible = !!body && !shadow;
    shade.scale.y = pair || low ? .72 : 1;
    opening.visible = low;
    opening.position.y = monarch ? 3.67 : 2.17;
    sun.visible = smoke || tell && g.move === 'dawn';
    sun.position.set(0, smoke ? 1.8 : 1.25, smoke ? .43 : .52);
    sun.scale.setScalar(smoke ? .57 : .27);
    fog.visible = !!g?.airy || smoke;
    if (fog.visible) whorls.forEach((w, i) => {
      const a = i * 2.4 + run.tick * .079;
      w.position.set(Math.sin(a) * (smoke ? 1.21 : .57), .42 + (i * .68) % 2.95, smoke ? Math.cos(a) * 1.21 : -.21 * i);
      w.scale.set(.48, smoke ? .98 : .33, smoke ? .51 : 1.16);
    });
    shaft.visible = false;
    crown.visible = !!g && !fog.visible;
    const actor = monarch ? shadow : fighter;
    if (!actor || fog.visible) {
      crown.position.set(0, 3.7, .26);
      crown.scale.setScalar(2);
      return;
    }
    actor.group.position.copy(frame.position);
    actor.group.rotation.copy(frame.rotation);
    if (monarch) {
      actor.group.scale.setScalar(pair ? 3.65 : king.tall);
      if (pair) actor.pose('Kneel', .94);
      else if (tell) attack(actor, g);
      else if (low) actor.pose('Tired', .46);
      else if (g.state === 'shift') actor.pose('Roar', g.stateTick / g.stateTicks);
      else actor.pose(g.state === 'move' ? 'Walk' : 'Idle', (run.tick % 84) / 84);
    } else {
      const pose = tell ? keeperPose(run, g, actor.model.userData.keeper.blows)
        : { clip: low ? 'Knockback' : 'Idle', at: low ? .37 : (run.tick % 96) / 96, weapon: 'sword' };
      actor.pose(pose.clip, pose.at);
      for (const [name, node] of Object.entries(weapons)) node.visible = name === pose.weapon && name !== 'spear';
      shaft.visible = pose.weapon === 'spear';
      if (shaft.visible) {
        const braced = g.stateTick < STANCE;
        const angle = braced ? 1.15 : 0;
        const tip = g.path[g.stateTick]?.tip ?? (braced ? .18 + 2.35 * Math.cos(angle) : 1.2);
        shaft.position.set(.61, braced ? 1 + 2.35 * Math.sin(angle) : 1.56, tip);
        shaft.rotation.x = Math.PI / 2 - angle;
      }
    }
    if (crown.visible) {
      crown.scale.setScalar(monarch ? 1.82 : .79);
      if (actor.bones.Head) {
        actor.bones.Head.getWorldPosition(head);
        crown.position.copy(frame.worldToLocal(head));
        crown.position.y += monarch ? .4 : .17;
      } else crown.position.set(0, monarch ? 3.74 : 1.85, .05);
    }
  }
  return { draw, event: story.event, reset: story.reset };
}
