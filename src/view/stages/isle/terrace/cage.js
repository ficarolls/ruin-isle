// M4. From inside the King's breast: ribs close round a small field of
// cold ash. The hand's fingertips follow the contact point in the rules.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TERRACE, TOWARD } from '../../../../levels/isle/terrace/place.js';
import { hand } from '../../../../levels/isle/terrace/cage.js';

const yaw = Math.atan2(TOWARD.x, TOWARD.z);
const turn = Math.PI / 3;
const smooth = THREE.MathUtils.smoothstep;

export function cageShot(run, rig) {
  // A high orbit leaves the near hand visible too. The right stick and
  // drag still turn the eye. The movement stick turns his sword.
  const tall = typeof innerWidth === 'number' && innerHeight > innerWidth;
  const { shot, yaw } = rig, h = run.hero;
  const call = smooth(run.story.age, 38 * 60, 42 * 60);
  const back = (tall ? 7.4 : 5.8) - call * 2;
  const angle = yaw + call * 2.66;
  shot.at.set(h.x - Math.sin(angle) * back, h.y + (tall ? 11 : 8) - call * 5, h.z - Math.cos(angle) * back);
  shot.to.set(h.x, h.y + .91 + .2 * call, h.z);
  // On a wide screen a late hit keeps the flame tall through the
  // close-up. Leave its tip room even at the top of its sway.
  if (!tall) shot.at.lerp(shot.to, -.2 * call);
  shot.lens = (tall ? 75 : 58) - call * 8;
  shot.on = 1;
  shot.free = shot.memory = true;
}

// Vary the girth along a curve. A bony knuckle, a point on the nail.
function bone(points, radius) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const n = points.length * 4, g = new THREE.TubeGeometry(path, n, 1, 8);
  const p = g.attributes.position, off = g.attributes.normal;
  for (let i = 0; i <= n; i++) {
    const c = path.getPointAt(i / n), r = radius(i / n);
    for (let j = 0; j <= 8; j++) {
      const k = i * 9 + j;
      p.setXYZ(k, c.x + r * off.getX(k), c.y + r * off.getY(k), c.z + r * off.getZ(k));
    }
  }
  g.computeVertexNormals();
  return g;
}

function claw() {
  const pieces = [
    bone([[0,0,.9],[.18,-.18,2.8],[-.12,-.45,5],[.3,.7,8]], t => .24 + t * .56),
    new THREE.SphereGeometry(1, 10, 8).scale(.53,.26,.62).translate(0,0,.85)
  ];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * .24, end = .07 * Math.abs(i - 1) + (i === 3 ? .16 : 0);
    pieces.push(bone([[x,0,.72],[x*1.2,.12,.39],[x*1.37,.06,end],[x*1.14,-.24,end-.18]],
      t => (.12 + .019 * Math.cos(t * 17)) * (1 - .96 * smooth(t,.63,1))));
  }
  pieces.push(bone([[-.3,0,1],[-.68,-.14,.71],[-.71,-.28,.43],[-.52,-.4,.25]], t => .17 * (1 - smooth(t,.39,1))));
  return mergeGeometries(pieces);
}

export function buildCage(toon) {
  const group = new THREE.Group();
  group.position.set(TERRACE.x, TERRACE.y, TERRACE.z);
  group.visible = false;
  const light = { value: 1 }, pulse = { value: 0 }, flash = { value: 0 };
  const uniforms = { uCandle: light, uBeat: pulse, uFlare: flash };
  const head = 'uniform float uCandle, uBeat, uFlare;\n';
  const stone = (key, albedo) => toon({
    key: 'cage-' + key, head, uniforms, ash: false, air: 0, albedo,
    after: 'outgoingLight = mix(outgoingLight, vec3(.007,.004,.017), smoothstep(7.,15.,length(vAt.xz-vec2(330.))));'
  });
  const mesh = (g,m,parent=group) => {
    const o = new THREE.Mesh(g,m);
    parent.add(o);
    return o;
  };
  const dark = new THREE.MeshBasicMaterial({ color: 0x140e23, side: THREE.BackSide });
  mesh(new THREE.SphereGeometry(30,18,10),dark);
  const floor = stone('ash', `
    vec2 q = vAt.xz - vec2(${TERRACE.x.toFixed(1)}, ${TERRACE.z.toFixed(1)});
    float d = length(q), a = atan(q.y, q.x);
    float ash = vnoise(q * 2.7) * .6 + vnoise(q * 13.) * .4;
    float vein = abs(sin(a * 9. + ash + d * .65));
    float gold = exp(-d*d*.48) * (.055 + uCandle + uFlare * 1.3);
    diffuseColor.rgb = vec3(.017,.01,.026) * (.22 + ash);
    glow += vec3(.21,.018,.049) * (1. - smoothstep(.0,.16,vein)) * smoothstep(1.7,5.,d) * (.4+uBeat);
    glow += vec3(.025,.017,.054) * ash + vec3(.74,.29,.057) * gold * (.21+ash);
    glow += vec3(.56,.21,.045) * (1. - smoothstep(.01,.04,abs(d-1.48))) * (uCandle + uFlare);
    float shadow = length((q - vec2(.0,.11))*vec2(1.45,1.14));
    glow *= .27 + .73 * smoothstep(.25,.68,shadow);
    float dark = smoothstep(3., 11., d);
    diffuseColor.rgb *= (1. - dark);
    glow = mix(glow, vec3(.007,.004,.017), dark);
  `);
  mesh(new THREE.CircleGeometry(18,80).rotateX(-Math.PI/2),floor);
  const ribs = [];
  for (let i=0; i<6; i++) for (const k of [-1,1]) {
    const a = yaw + i * turn;
    for (let j=0; j<3; j++) {
      const r = 5.7 + j*1.7;
      ribs.push(bone([[k*.62,-.54,r-1.4],[k*1.38,.33,r-.68],[k*1.61,1.55,r],
        [k*1.49,2.56,r+.78],[k*.44,4.1,r+1.45],[0,4.9,r+1.92]],
      t => (.26 + .3*t) * smooth(t,0,.24)).rotateY(a));
    }
  }
  const cage = mesh(mergeGeometries(ribs), stone('bone', `
    float grain = vnoise(vAt.xz*4.+vAt.y*.73);
    float rim = 1. - abs(dot(normal, normalize(vViewPosition)));
    diffuseColor.rgb = vec3(.19,.126,.15) * (.21 + grain);
    glow += vec3(.04,.016,.045) * grain + vec3(.7,.045,.035) * (uBeat + .4) * rim * rim;
    glow += vec3(.37,.12,.03) * uFlare;
  `));
  const arm = mesh(claw(), stone('fingers', `
    float edge = 1. - abs(dot(normal, normalize(vViewPosition)));
    diffuseColor.rgb = vec3(.095,.063,.136);
    glow += vec3(.1,.085,.18) + vec3(.55,.48,.78) * pow(edge, 2.) + vec3(1.,.46,.06) * uFlare;
  `));
  const white = new THREE.MeshBasicMaterial({color: new THREE.Color(3,3,4)});
  const star = mesh(mergeGeometries([new THREE.OctahedronGeometry().scale(.085,.64,.085),
    new THREE.OctahedronGeometry().scale(.43,.075,.075), new THREE.OctahedronGeometry().scale(.07,.07,.49)]),white,arm);
  star.position.set(-.13,.25,.12);
  const wick = new THREE.LatheGeometry([[0,-1],[.65,-.8],[.94,-.34],[.77,.3],[.24,.94],[0,1.49]]
    .map(([x,y]) => new THREE.Vector2(x,y)),8);
  const core = mesh(wick,new THREE.MeshBasicMaterial({color: new THREE.Color(3,1.63,.4)}));
  // A halo with no texture seam and a soft falloff even when the flame is low.
  const halo = mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, uniforms,
    vertexShader: 'varying vec2 q; void main(){ q=position.xy; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); p.xy+=q; gl_Position=projectionMatrix*p; }',
    fragmentShader: head + 'varying vec2 q; void main(){ float g=pow(max(0.,1.-length(q)),3.); gl_FragColor=vec4(vec3(1.,.37,.04)*g*(uCandle+uFlare*3.),1.); }'
  }));
  return { group, update(s) {
    group.visible = s?.n === 4;
    if (!group.visible) return;
    const age = s.age, p = hand(s), call = smooth(age,2400,2550);
    const t = age % 72;
    pulse.value = (Math.exp(-t/8) + .57*Math.exp(-Math.abs(t-18)/5)) * (1-call);
    light.value = s.light * (1-.38*pulse.value) + call;
    flash.value = Math.max(0,1-(age-s.flash)/34);
    cage.scale.setScalar(1-.023*pulse.value);
    const size = .033 + light.value*.09 + flash.value*.15;
    core.scale.set(size,size*(1.48+.13*Math.sin(age*.19)),size);
    core.rotation.z = .12*Math.sin(age*.11);
    core.position.set(.43*Math.cos(yaw),2.51+.062*Math.sin(age*.064),-.43*Math.sin(yaw));
    halo.position.copy(core.position);
    arm.visible = !!p;
    if (p) {
      arm.rotation.set(.04*Math.sin(age*.063),p.a,.16*Math.cos(age*.05),'YXZ');
      arm.position.set(p.x-TERRACE.x,1.21+.085*Math.sin(age*.09),p.z-TERRACE.z);
      const out = s.struck === p.i ? (age-s.flash)/42 : (p.tick-288)/66;
      arm.scale.setScalar(Math.min(1,smooth(p.tick,0,24),1-smooth(out,.52,1)));
      star.scale.setScalar(.43+.61*(1-smooth(p.tick,56,126))+.14*Math.cos(age*.17));
      star.rotation.y = age*.04;
    }
  } };
}
