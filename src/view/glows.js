// Glows the game and the lab's cast page share (no imports: the lab bundles its own three.js).

// The Watcher (public/watcher.glb): his eyes and seams glow violet while he is sick, his eyes gold once he wakes.
// His four places (`_piece`, tools/watcher.py) break away by `uBroken` (one component each): the skin above each
// place's cut (`uCut`, a plane in his rest pose, `_rest`) is not drawn, and the closed rock under it (`_piece` negative)
// is, with one gold seam (`_gold`);
// `uWound` (0 to 1, his life lost to open blows) spreads the glow over his dark stone and opens cracks on him; `uBlaze`
// makes the cracks blaze at a border while the world stands still, before the pieces go.

/** Which of the four places this fragment belongs to has gone: the skin above a broken place's cut (along a clean,
 *  slightly wavy line) and the rock under a whole one are not drawn, in the light and in the shadow alike. */
export const PIECE_CUT = `
float pk = abs(vPiece);
float gone = pk < .5 ? 0. : pk < 1.5 ? uBroken.x : pk < 2.5 ? uBroken.y : pk < 3.5 ? uBroken.z : uBroken.w;
if (vPiece > .5 && gone > .5) {
  vec4 cut = pk < 1.5 ? uCut[0] : pk < 2.5 ? uCut[1] : pk < 3.5 ? uCut[2] : uCut[3];
  float wave = uWave * (sin(dot(vRest, vec3(23., 17., 29.))) * .6 + sin(dot(vRest, vec3(-41., 37., 13.))) * .4);
  if (dot(vRest, cut.xyz) - cut.w + wave > 0.) discard;
}
if (vPiece < -.5 && gone < .5) discard;
`;
const CUT_HEAD = 'varying float vPiece; varying vec3 vRest; uniform vec4 uBroken; uniform vec4 uCut[4]; uniform float uWave;\n';

export const GLOW_DARK = {
  head: CUT_HEAD + 'varying float vEyes; varying float vSeams; varying float vGold; uniform float uSick; uniform float uFight; uniform float uWound; uniform float uBlaze; uniform float uHit; uniform vec3 uHitAt;\n',
  vertexHead: 'attribute float _eyes; attribute float _seams; attribute float _piece; attribute vec3 _rest; attribute float _gold;\n',
  vertex: 'vEyes = _eyes; vSeams = _seams; vPiece = _piece; vRest = _rest; vGold = _gold;\n',
  albedo: `
// His pieces (tools/watcher.py's _piece): a piece that has broken away is gone, and its inside shows where it was.
${PIECE_CUT}
// The break shows his healthy stone, never weathered: his own plain stone, a little brighter and warmer.
float inside = step(vPiece, -.5);
diffuseColor.rgb *= mix(vec3(1.), vec3(1.2, 1.12, .98), inside);
// The wounds of the fight: as his life falls under open blows, more of his dark stone glows and cracks open on him.
float wound = uWound * uSick;
float late = smoothstep(.45, 1., wound);
float dark = 1. - smoothstep(.1 + .14 * late, .2 + .2 * late, dot(diffuseColor.rgb, vec3(.3, .59, .11)));
// At a border the cracks blaze through the world's stop (uBlaze), before the pieces go.
// Thin hairlines at first; they open wide only in the last third of his life. The blaze brightens, never widens.
float crack = 1. - smoothstep(.0, .008 + .05 * smoothstep(.6, 1., wound), abs(vnoise(vAt.xz * 1.6 + vAt.y * 1.9) - .5));
vec3 violet = vec3(.75, .32, 1.6), gold = vec3(2.2, 1.45, .45);
// In his fight the sickness burns twice as strong: he comes forward out of the ruin's stone.
glow += dark * (1. - inside) * (vEyes * mix(gold, violet, uSick) * 1.4 + vSeams * violet * uSick * (.9 + 1.6 * late)) * (1. + uFight);
glow += violet * uSick * crack * (wound * .9 + uBlaze * 2.2) * (1. - inside);
// One bent crack on each rock along its lowest valley, and the gaps of his arm: the old fire still in him, faint.
glow += gold * inside * vGold * .2;
// Healed, his breaks grow moss and the first pale flowers.
float healed = (1. - uSick) * inside;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .42, .2), healed * smoothstep(.5, .62, vnoise(vAt.xz * 3.1 + vAt.y * 2.3)));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .92, .82), healed * step(.86, vnoise(vAt.xz * 19. + vAt.y * 17.)));
// A blow lights him where it lands, not all over: a giant must not flash the whole screen.
glow += vec3(1.6, 1.45, 1.2) * uHit * (1. - smoothstep(.3, 2., distance(vAt, uHitAt)));
`
};

/** The shadow of a body with pieces: what has gone casts none, the insides cast theirs once shown. `THREE` is the
 *  caller's own (the lab has its own copy). */
export function pieceDepth(THREE, uniforms) {
  const material = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = shader => {
    for (const name of ['uBroken', 'uCut', 'uWave']) shader.uniforms[name] = uniforms[name];
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _piece; attribute vec3 _rest; varying float vPiece; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPiece = _piece; vRest = _rest;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CUT_HEAD}`)
      .replace('void main() {', `void main() {\n${PIECE_CUT}`);
  };
  material.customProgramCacheKey = () => 'piece-depth';
  return material;
}
