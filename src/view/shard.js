// The rest of Tavi's blade, made of Flick's light (arms.js bladeLight): pale gold and see-through with a clear edge,
// from the break of the steel to the reach of the cut. It stands there from the first active tick of a sword blow and
// fades over about 8 ticks after it; the swing's own gold arc (effects.js) is its trail, at the cut's reach.
// No flame, no sparks of fire, and it lights nothing: burning is
// the forest's power. Between blows a tiny living glow sits at the break. All of it is drawn here; hero.js says where.
import * as THREE from 'three';

// The look: pale gold, a hard bright edge, a thin see-through body.
const PALE = 'vec3(1.55, 1.3, .78)', EDGE = 'vec3(2.1, 1.85, 1.25)', DEEP = 'vec3(1.6, 1.08, .34)', HOT = 'vec3(2.2, 1.7, .75)';
// Whether the picture has its glow (tiers.js): without it (a phone's tier) the gold and the see-through body are carried
// by the colour itself, so the light does not burn to a flat grey-white; no pass is added.
const glowing = { value: 1 };
export const lightGlow = on => { glowing.value = on ? 1 : 0; };
const glass = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** A ribbon along +Y of the hand's frame from uFrom to uTo, broad uWidth in metres, always turned to the eye. */
function makeBlade() {
  const at = [], uv = [], index = [], ROWS = 10;
  for (let i = 0; i <= ROWS; i++) {
    for (const s of [-1, 1]) { at.push(0, i / ROWS, 0); uv.push(s, i / ROWS); }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const uniforms = { uFrom: { value: 0 }, uTo: { value: 1 }, uWidth: { value: .04 }, uShow: { value: 0 }, uWhite: { value: 0 }, uGlow: glowing };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...glass, uniforms,
    vertexShader: /* glsl */`
uniform float uFrom, uTo, uWidth; varying vec2 vB;
void main() {
  vB = uv;
  vec4 at = modelViewMatrix * vec4(0., mix(uFrom, uTo, position.y), 0., 1.);
  vec3 axis = normalize((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz);
  // Safe when the eye is on the ribbon: the cross of the axis with the raw view vector, checked before it is normalised.
  vec3 side = cross(axis, at.xyz);
  side = dot(side, side) < 1e-10 ? normalize(cross(axis, abs(axis.x) < .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))) : normalize(side);
  // A blade's shape: full width along it, to a point at its tip.
  float taper = 1. - smoothstep(.82, 1., position.y);
  at.xyz += side * uv.x * uWidth * (.15 + .85 * taper);
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: /* glsl */`
uniform float uShow, uWhite, uGlow; varying vec2 vB;
void main() {
  float x = abs(vB.x), edge = smoothstep(.72, .9, x) * (1. - smoothstep(.93, 1., x));
  float body = (1. - smoothstep(.9, 1., x)) * mix(.2, .42, uGlow);
  // Born at the break: it grows out of the steel, faint at the very break so the seam reads as light leaving metal.
  float root = smoothstep(.0, .06, vB.y);
  float a = (edge + body) * root * uShow;
  if (a < .004) discard;
  // Without the glow: a deeper gold in the body, which lets what is behind it show, and a hot gold edge.
  vec3 pale = mix(${DEEP} * body * 2.2 + ${HOT} * edge * 1.9, ${PALE} * (body * 1.2 + edge * 1.6), uGlow);
  vec3 c = mix(pale, ${EDGE} * (edge + body), uWhite);
  gl_FragColor = vec4(c * a, a * mix(.22, .5, uGlow));
}` }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 8;
  mesh.name = 'Light blade';
  return { mesh, uniforms };
}

/** The tiny living glow at the break between blows: a soft point that breathes. */
function makeSpark() {
  const uniforms = { uShow: { value: 0 }, uTime: { value: 0 }, uSize: { value: 1 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...glass, uniforms,
    vertexShader: 'uniform float uTime, uSize; varying vec2 vP; void main() { vP = position.xy * 2.; vec4 at = modelViewMatrix * vec4(0., 0., 0., 1.); at.xy += position.xy * (.07 + .012 * sin(uTime * 5.3)) * uSize; gl_Position = projectionMatrix * at; }',
    fragmentShader: /* glsl */`
uniform float uShow, uTime; varying vec2 vP;
void main() {
  float d = length(vP), a = (1. - smoothstep(.0, 1., d)) * (.55 + .2 * sin(uTime * 3.1)) * uShow;
  if (a < .004) discard;
  gl_FragColor = vec4(${PALE} * a * 1.4, a * .35);
}` }));
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 8;
  mesh.name = 'Shard glow';
  return { mesh, uniforms };
}

/**
 * The light blade of Tavi, in `hand` (his sword's frame: +Y along the blade from the grip, `unit` metres a unit).
 * Each picture: update({ steel, light, swinging, flare, idle, visible, real, time }) with steel and light in metres.
 */
export function makeShard(hand, unit) {
  const blade = makeBlade(), spark = makeSpark();
  hand.add(blade.mesh, spark.mesh);
  let show = 0, after = 1;
  return {
    meshes: [blade.mesh, spark.mesh],
    get shown() { return show; },
    /** Back to nothing shown: a new run, a retry, a place. */
    reset() { show = 0; after = 1; blade.uniforms.uWhite.value = 0; blade.mesh.visible = spark.mesh.visible = false; },
    update({ steel, light, swinging, flare, idle, visible, real, time, width = .045, glint = 0, pale = 0, fade = 1 }) {
      // On from the first active tick; after the blow it fades over about 8 ticks (.13 s).
      if (swinging || flare) { show = 1; after = 0; } else { after += real; show = Math.max(0, 1 - after / (8 / 60)); }
      const on = visible && light > .01 && show > .002;
      blade.mesh.visible = on;
      blade.uniforms.uFrom.value = steel / unit;
      blade.uniforms.uTo.value = (steel + light) / unit;
      blade.uniforms.uWidth.value = width;
      // As steel grows into it, what is left of the light is paler than the new steel.
      blade.uniforms.uShow.value = show * (1 - .82 * pale) * fade;
      blade.uniforms.uWhite.value = blade.uniforms.uWhite.value + ((flare ? 1 : 0) - blade.uniforms.uWhite.value) * (1 - Math.exp(-30 * real));
      // Between blows: the living glow at the break. While the steel grows it is the glint that runs up the edge with it.
      spark.mesh.visible = visible && (glint > 0 || idle && light > .01 && show < .5);
      spark.mesh.position.set(0, steel / unit, 0);
      spark.uniforms.uSize.value = 1 + glint * .8;
      spark.uniforms.uShow.value = (glint > 0 ? 1 + glint * 1.5 : 1 - show) * fade;
      spark.uniforms.uTime.value = time;
    }
  };
}
