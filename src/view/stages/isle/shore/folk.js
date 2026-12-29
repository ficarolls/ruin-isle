// Both boats, the reef's wheel and three brass-bound sea chests. One tinted
// mesh per moving piece. The two actors share the meadow's cast player.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { body } from '../meadow/full/folk.js';
import { MIREL, NIB, WHEEL } from '../../../../levels/isle/shore/folk.js';
import { SHELL, MAST, land } from '../../../../levels/isle/shore/land.js';
import { CHESTS, HALL_MIST, MIST } from '../../../../levels/isle/shore/script.js';
import { BACK, CABIN, DOOR, PLUG, ROAD, ROOF, STAIR } from '../../../../levels/isle/shore/secrets.js';
import { surface } from '../../../../levels/isle/shore/tide.js';

const oak = [.32,.13,.055], tar = [.079,.054,.064], jade = [.048,.32,.33], brass = [.87,.49,.11], cream = [.9,.72,.45];
function paint(geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, t = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < t.length; i += 3) t.set(color, i);
  g.deleteAttribute('uv');
  g.setAttribute('_tint', new THREE.BufferAttribute(t, 3));
  return g;
}
const box = (x,y,z,w,h,d,c) => paint(new THREE.BoxGeometry(w,h,d).translate(x,y,z), c);
const ring = (r,w,c) => paint(new THREE.TorusGeometry(r,w,6,24), c);

function boat() {
  const parts = [];
  // From keel to sheer the strakes grow wider and rise at both ends.
  for (let j = 0; j < 5; j++) {
    const g = new THREE.CylinderGeometry(1,.86,.18,14,1,true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), t = (p.getY(i) + .09) / .18, s = (j + t) / 5;
      p.setXYZ(i, x * (2.2 + .55 * s), -.33 + s * .82 + .55 * x ** 4, p.getZ(i) * (.46 + .66 * s));
    }
    g.computeVertexNormals();
    parts.push(paint(g, [tar,oak,jade,jade,cream][j]));
  }
  parts.push(box(0,0,0,3.65,.2,1.28,oak));
  for (const side of [-1,1]) {
    parts.push(box(1.37 * side,.36,0,.36,.12,1.55,oak));
    parts.push(box(2.53 * side,.56,0,.16,1.19,.22,tar).rotateZ(-side * .09));
  }
  return parts;
}

function wheelParts() {
  const parts = [ring(.51,.061,oak), ring(.565,.025,brass), ring(.16,.04,brass),
    paint(new THREE.CylinderGeometry(.105,.105,.24,10).rotateX(Math.PI / 2),jade)];
  for (let i = 0; i < 8; i++) {
    const turn = i * Math.PI / 4;
    parts.push(box(0,.4,0,.053,.66,.058,oak).rotateZ(turn),
      paint(new THREE.SphereGeometry(.065,7,5).scale(1,1.65,1).translate(0,.7,0).rotateZ(turn),brass));
  }
  return parts;
}

function chest() {
  const bottom = [box(0,.33,0,1.38,.66,.89,jade), box(0,.636,0,1.31,.08,.79,tar)];
  const lid = [], arch = new THREE.CylinderGeometry(.46,.46,1.38,14,1,false,0,Math.PI);
  lid.push(paint(arch.rotateZ(Math.PI / 2).translate(0,0,.45), oak));
  for (const x of [-.52,.52]) {
    bottom.push(box(x,.32,0,.12,.67,.94,brass));
    lid.push(paint(new THREE.TorusGeometry(.464,.064,6,12,Math.PI).rotateY(Math.PI / 2).translate(x,0,.45),brass));
  }
  for (const y of [.08,.61]) bottom.push(box(0,y,0,1.45,.1,.96,oak));
  lid.push(box(0,-.08,.94,.25,.33,.08,brass), box(0,-.1,1,.09,.12,.03,cream));
  return { bottom, lid };
}

function span(b, colour) {
  const p = b.pose, len = b.hl / Math.cos(p.pitch), n = Math.ceil(len * 2);
  const parts = [box(0,-.24,0,2*len,.43,2*b.hw,tar)];
  for (let i = 0; i < n; i++) {
    const x = -len + (2*i + 1) * len/n;
    parts.push(box(x,-.055,0,2*len/n-.025,.11,b.hw*2,colour.map(c => c*(.94+.09*Math.sin(34*i)))));
    for (const k of [-1,1]) parts.push(box(x,.006,k*(b.hw-.17),.11,.015,.15,brass));
  }
  return parts.map(g => g.rotateZ(p.pitch).rotateY(-p.yaw).translate(p.x,p.y,p.z));
}

export function shoreFolk(toon, tinted, files) {
  const group = new THREE.Group(), wood = tinted('shore-jetsam');
  const put = (pieces, at, mat = wood, parent = group) => {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    if (at) mesh.position.set(at.x, at.y, at.z);
    parent.add(mesh);
    return mesh;
  };
  const hull = put(boat(), MIREL);
  hull.material.side = THREE.DoubleSide;
  const overturned = put(boat(), NIB);
  overturned.rotation.x = Math.PI - .38;
  overturned.position.z -= 1.63;
  overturned.position.y += .76;
  const nib = body(toon, files.nib, 'nib', {
    head: 'varying float vEyes;\n', vertexHead: 'attribute float _eyes;\n', vertex: 'vEyes = _eyes;\n',
    albedo: 'glow += vec3(.115,.061,.245) + vEyes * smoothstep(.04, .14, diffuseColor.b - diffuseColor.g) * vec3(.9, .5, 1.6) * 1.4;'
  });
  const mirel = body(toon, files.mirel, 'mirel');
  group.add(nib.group, mirel.group);
  mirel.group.position.copy(hull.position).y += .09;
  const wheel = put(wheelParts(), WHEEL);
  const left = new THREE.Vector3(), right = new THREE.Vector3(), across = new THREE.Vector3();
  const up = new THREE.Vector3(), forward = new THREE.Vector3(), basis = new THREE.Matrix4();
  const rib = [];
  for (let i = 0; i < 4; i++) for (const side of [-1,1]) {
    rib.push(box(side*1.35,.35,0,.16,2.15-i*.34,.2,i%2?oak:tar).rotateZ(-side*.39).translate(0,0,-2+i*.94));
  }
  put([...rib,box(0,.1,-1.4,3,.25,.44,oak)], WHEEL);
  const chests = CHESTS.map((c,i) => {
    const base = new THREE.Group(), { bottom, lid } = chest();
    group.add(base);
    base.position.set(c.x,c.y,c.z);
    base.rotation.y = [0,Math.PI/2,-Math.PI/2][i];
    put(bottom, null, wood, base);
    return put(lid, { x:0,y:.66,z:-.45 }, wood, base);
  });
  const shell = [];
  for (let i = -5; i <= 5; i++) shell.push(paint(new THREE.SphereGeometry(1,7,6)
    .scale(.115,.485,.17).translate(0,.42,0).rotateZ(i*.202),i%2?cream:[1,.42,.23]));
  put(shell, { ...SHELL, y:land(SHELL.x,SHELL.z) });
  // The inverted hull, brass portholes and binnacle. Keep the landing itself clear.
  const boards = [];
  for (let i = 0; i < 16; i++) boards.push(box(128, 7, -389.75 + i*.5, 12, .06, .484, i%3 ? oak : tar));
  for (const z of [-389.8, -382.2]) {
    boards.push(box(128, 7, z, 12, .42, .21, jade));
    for (let x = 123; x < 134; x += 2) boards.push(ring(.27, .07, brass).translate(x, 6.33, z + Math.sign(z + 386)*.24));
  }
  for (const x of [130, 133.8]) for (const z of [-388,-384]) {
    boards.push(box(x,8.5,z,.34,3.1,.34,jade),box(x,9.86,z,.42,.23,.42,brass));
  }
  boards.push(box(130,9.94,-386,.44,.28,4.65,tar), ring(.33,.079,brass).rotateY(Math.PI/2).translate(129.75,9.85,-386));
  // The nest and the ratlines follow the steep face of the reef.
  for (let i = 0; i < 10; i++) boards.push(box(MAST.x,8,MAST.z-2.25+i*.5,5,.07,.485,i%3 ? oak : tar));
  for (let i = 0; i < 27; i++) {
    const z = MAST.z+2.5+i*.57;
    boards.push(box(MAST.x,land(MAST.x,z),z,2.12,.12,.17,cream));
  }
  for (const side of [-1,1]) {
    const x = MAST.x+side;
    boards.push(box(0,0,0,.09,.1,20.2,tar).rotateX(Math.atan(13/15.5)).translate(x,1.6,MAST.z+10.25));
  }
  for (let i = 0; i < 7; i++) boards.push(ring(.36,.065,i%2 ? brass : cream).rotateX(Math.PI/2).translate(MAST.x,8.15+i*.125,MAST.z));
  for (const z of [-437,-427]) {
    for (const x of [-147,-141,-133]) {
      boards.push(box(x,-5,z,.75,6,.75,[.19,.2,.24]));
      for (const y of [-7.65,-2.5]) boards.push(box(x,y,z,1.1,.37,1.1,brass));
    }
  }
  for (let i = 0; i < 10; i++) boards.push(box(-147+i*1.45,-7.985,-432,1.4,.04,3,i%2?jade:tar));
  for (const z of [-433.6,-430.4]) boards.push(box(-140,-7.96,z,15,.08,.14,brass));
  for (const z of [-437,-427]) for (const x of [-147,-141,-133]) {
    boards.push(box(x,.75,z,1.3,.35,1.3,tar),box(x,1.17,z,.96,.62,.96,jade),box(x,1.55,z,1.02,.14,1.02,brass));
  }
  for (const b of CABIN) for(let k=0;k<9;k++) boards.push(box(b.x,b.low+.16+k*.33,b.z,b.hx*2,.315,b.hz*2,k%3?oak:tar));
  put(boards);
  const planks = [];
  for (let i=0;i<5;i++) planks.push(box(0,0,0,.18,3,.18,brass).rotateX(i%2?.45:-.45).translate(DOOR.x,8.5,DOOR.z+(i-2)*.43));
  const bars = put(planks);
  const ceiling = put(ROOF.map(p => box((p.x0+p.x1)/2,(p.low+p.top)/2,(p.z0+p.z1)/2,p.x1-p.x0,p.top-p.low,p.z1-p.z0,[.24,.24,.27])));
  const crack = span(PLUG,[.31,.32,.38]);
  for(let i=0;i<11;i++) crack.push(box(0,0,0,.095,.035,1.3,brass).rotateY(i%2?.6:-.6).translate(-135,.63,-437+i));
  const lid = put(crack), stair = put(span(STAIR,oak));
  const way = put([...span({ hl: 1.49, hw: .98, pose: { x: 48, y: 26, z: -433.2, yaw: 0, pitch: 0 } },jade), ...BACK.flatMap(b=>span(b,jade)), ...ROAD.flatMap(b=>span(b,[.38,.32,.27]))]);
  const veil = toon({ key: 'shore-veil', ash:false, albedo: `
    float w = vnoise(vAt.zy * vec2(1.8,.6) - uTime*.6);
    diffuseColor.rgb = vec3(.035,.012,.068);
    glow += vec3(.38,.06,.58) * pow(w, 4.);
  ` });
  const columns = 16;
  const mist = [HALL_MIST,MIST].map(m=>put(Array.from({length:columns},(_,i)=>{
    const g = new THREE.SphereGeometry(1,8,6);
    if (m === MIST) {
      // On the spiral side a spear tip can show through the grooves between columns.
      // Widen only the inner diagonals of the three middle rings, just short of the full radius.
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), z = p.getZ(k);
        const between = (z > .5 && i < columns - 1) || (z < -.5 && i > 0);
        if (between && x < 0 && Math.abs(p.getY(k)) <= .5) p.setX(k, x * 1.38);
      }
    }
    return paint(g.scale(m.hx,3.6+i%3,m.hz*.27).translate(m.x,m.low+2.2,m.z+m.hz*(i/8-.94)),tar);
  }), null, veil));
  return { group, update(run, s, frame) {
    const dt = frame?.dt ?? 1/60;
    const { hero:h, tick, friends } = run, awake = run.lit.includes('shore');
    const age = t => t > tick || !t ? Infinity : tick - t;
    const face = p => Math.atan2(h.x-p.x,h.z-p.z);
    const near = p => Math.hypot(h.x-p.x,h.z-p.z)<32;
    nib.group.visible = friends?.nib !== 'gone' && near(NIB);
    if (nib.group.visible) {
      const hide = tick < s.nib.hide && s.nib.hide - tick <= 120;
      nib.group.position.set(NIB.x,NIB.y,NIB.z-(hide ? .85 : 0));
      nib.group.rotation.y = face(NIB);
      nib.play(hide?'Hide':age(s.nib.at) < 144?'Wave':'Peek');
      nib.update(dt);
    }
    mirel.group.visible = near(MIREL);
    if (mirel.group.visible) {
      mirel.group.rotation.y = awake ? face(MIREL) : .35;
      mirel.uniforms.uStill.value = awake ? 0 : 1;
      mirel.play(!awake ? 'Statue' : age(s.thanks) < 180 ? 'Laugh' : age(s.woke) < 90 ? 'Wake' : age(s.woke) < 230 ? 'Talk' : age(s.askedWheel) < 170 ? 'Point' : 'Idle');
      mirel.update(dt);
    }
    wheel.visible = awake;
    wheel.scale.setScalar(1);
    wheel.rotation.set(0, 0, 0);
    if (s.wheel) {
      // The two palms define the axle's transverse line. Keep the rim just
      // outside the knuckles, including the lean and turn of the walking clip.
      const bones = frame?.heroBones;
      if (bones?.mixamorigLeftHand && h.state === 'move' && !h.cloak) {
        (bones.mixamorigLeftHandMiddle1 ?? bones.mixamorigLeftHand).getWorldPosition(left);
        (bones.mixamorigRightHandMiddle1 ?? bones.mixamorigRightHand).getWorldPosition(right);
        across.subVectors(left, right);
        wheel.scale.setScalar(THREE.MathUtils.clamp(across.length() / 1.03, .52, .79));
        across.normalize();
        forward.set(across.z, 0, -across.x).normalize();
        if (forward.x * h.fx + forward.z * h.fz < 0) forward.negate();
        up.crossVectors(forward, across);
        wheel.quaternion.setFromRotationMatrix(basis.makeBasis(across, up, forward));
        wheel.position.lerpVectors(left, right, .5).addScaledVector(forward, .035);
      } else {
        wheel.position.set(h.x - h.fx * .35, h.y + .91, h.z - h.fz * .35);
        wheel.rotation.y = Math.atan2(h.fx,h.fz);
        wheel.scale.setScalar(.67);
      }
    } else if (friends?.mirel==='helped') wheel.position.set(MIREL.x+.78,MIREL.y+.94,MIREL.z+.4);
    else if (s.drift && tick-s.drift.at<180 && tick>=s.drift.at) {
      const k = (tick-s.drift.at)/180, x = THREE.MathUtils.lerp(s.drift.x,WHEEL.x,k), z = THREE.MathUtils.lerp(s.drift.z,WHEEL.z,k);
      wheel.position.set(x,surface(s.tide,x,z)+.28,z);
      wheel.rotation.y = k*5;
    } else wheel.position.set(WHEEL.x,WHEEL.y+.9,WHEEL.z);
    chests.forEach((mesh,i) => { mesh.rotation.x = s.found.includes(CHESTS[i].name)||run.offerFrom===CHESTS[i].name ? -1.7 : 0; });
    bars.visible = !s.cabinOpen;
    ceiling.visible = h.y > -.4 || !near(PLUG.pose);
    lid.visible = !s.roofOpen && ceiling.visible;
    stair.visible = !!s.roofOpen;
    way.visible = s.fight?.state === 'won' && !s.fight.lift;
    mist[0].visible = s.hallMist === 'standing';
    mist[1].visible = s.mist === 'standing';
    if (mist[1].visible) {
      // Give his head room as he leans into the Dawn. Hold the far face in place.
      const gap = Math.hypot(Math.max(0, Math.abs(h.x - MIST.x) - MIST.hx),
        h.z - MIST.z - MIST.hz, Math.max(0, MIST.low - h.y, h.y - MIST.high));
      const lip = .23 * (1 - THREE.MathUtils.smoothstep(gap, .4, 1.65));
      mist[1].scale.z = 1 - lip;
      mist[1].position.z = (MIST.z - MIST.hz) * lip;
    }
  } };
}
