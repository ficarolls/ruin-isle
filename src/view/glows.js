// Glows the game and the lab's cast page share (no imports: the lab bundles its own three.js).

// Project the bark onto Tavi's plane. A branch beside the eye then opens only
// the same small oval as a trunk beside him. Keep the outline and the wind-up.
export const BARK_WINDOW = `
  vec3 line = uSee.xyz - cameraPosition, ray = vAt - cameraPosition;
  float share = dot(ray, line) / max(dot(line, line), .0001);
  if (share > 0. && share < 1.) {
    float rim = length((ray / share - line) * vec3(1., .54, 1.));
    if (rim < .50 || (rim < .68 && hash1(floor(gl_FragCoord.xy)) > smoothstep(.50, .68, rim))) discard;
  }`;

// The Watcher (public/watcher.glb): his eyes and seams glow violet while he is sick, his eyes gold once he wakes.
// His four places (`_piece`, tools/watcher.py) break away by `uBroken` (one component each): the skin above each
// place's cut (`uCut`, a plane in his rest pose, `_rest`) is not drawn, and the closed rock under it (`_piece` negative)
// is, with one gold seam (`_gold`);
// `uWound` (0 to 1, his life lost to open blows) spreads the glow over his dark stone and opens cracks on him; `uBlaze`
// makes the cracks blaze at a border while the world stands still, before the pieces go.

/** Which of the four places this fragment belongs to has gone: the skin above a broken place's cut (along a clean,
 *  slightly wavy line) and the rock under a whole one are not drawn, in the light and in the shadow alike. */
export const PIECE_CUT = `
float pk = abs(vPiece), cutD = -1.;
float gone = pk < .5 ? 0. : pk < 1.5 ? uBroken.x : pk < 2.5 ? uBroken.y : pk < 3.5 ? uBroken.z : uBroken.w;
if (vPiece > .5 && gone > .5) {
  vec4 cut = pk < 1.5 ? uCut[0] : pk < 2.5 ? uCut[1] : pk < 3.5 ? uCut[2] : uCut[3];
  float wave = uWave * (sin(dot(vRest, vec3(23., 17., 29.))) * .6 + sin(dot(vRest, vec3(-41., 37., 13.))) * .4);
  cutD = dot(vRest, cut.xyz) - cut.w + wave;
  if (cutD > 0.) discard;
}
if (vPiece < -.5 && gone < .5) discard;
// A flower on his breaks blooms only once he is healed.
if (vBloom > .5 && uSick > .5) discard;
`;
const CUT_HEAD = 'varying float vPiece; varying vec3 vRest; varying float vBloom; uniform vec4 uBroken; uniform vec4 uCut[4]; uniform float uWave; uniform float uSick;\n';

export const GLOW_DARK = {
  head: CUT_HEAD + 'varying float vEyes; varying float vSeams; varying float vGold; varying float vShade; uniform float uFight; uniform float uWound; uniform float uBlaze; uniform float uHit; uniform vec3 uHitAt;\n',
  vertexHead: 'attribute float _eyes; attribute float _seams; attribute float _piece; attribute vec3 _rest; attribute float _gold; attribute float _shade; attribute float _bloom;\n',
  vertex: 'vEyes = _eyes; vSeams = _seams; vPiece = _piece; vRest = _rest; vGold = _gold; vShade = _shade; vBloom = _bloom;\n',
  albedo: `
// His pieces (tools/watcher.py's _piece): a piece that has broken away is gone, and its inside shows where it was.
${PIECE_CUT}
// Healed, he has one kind of moss, the court's own (below): the moss painted in his texture turns to his stone.
float healK = 1. - uSick;
float painted = smoothstep(.02, .08, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))) * vec3(1.06, 1., .92) * 1.15, painted * healK);
// The break shows his healthy stone, never weathered: his own warm white stone, a little warmer.
float inside = step(vPiece, -.5) * (1. - step(.5, vBloom));
// Occlusion in its crevices (where it meets his skin, under its steps), a little grain on the fresh break.
float shadeIn = vShade > .01 ? vShade : 1.;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .66, .60) * shadeIn * (.9 + .2 * vnoise(vAt.xz * 9. + vAt.y * 7.)), inside);
// The lip of a cut: a clean torn edge of plain stone just under it, where moss and stain end.
float lip = cutD > -1. ? smoothstep(-.014, -.004, cutD) : 0.;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .58, .53), lip * .85);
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
// One bent crack on each rock along its lowest valley, and the gaps of his arm: the old fire still in him, faint;
// once he is healed it glows warm and holds him together.
glow += gold * inside * vGold * (.2 + 1.6 * (1. - uSick));
// Healed, moss lies on him as on the court's blocks (light.js stone): a thin cap where his surface looks up, one
// soft green, a clean edge; on his breaks, his dome and his knees alike (the flowers are geometry: _bloom).
float damp = fbm(vAt.xz * .55 + vAt.y * .35) + (vnoise(vAt.xz * 9.) - .5) * .14;
float cap = smoothstep(.42, .66, n.y + (damp - .5) * 1.5 - .12) * smoothstep(.47, .56, damp + .12);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.11, .20, .055), vec3(.26, .32, .07), vnoise(vAt.xz * 2.6 + vAt.y * 1.7)), cap * healK);
// A blow lights him where it lands, not all over: a giant must not flash the whole screen.
glow += vec3(1.6, 1.45, 1.2) * uHit * (1. - smoothstep(.3, 2., distance(vAt, uHitAt)));
`
};

/** The shadow of a body with pieces: what has gone casts none, the insides cast theirs once shown. `THREE` is the
 *  caller's own (the lab has its own copy). */
export function pieceDepth(THREE, uniforms) {
  const material = new THREE.MeshDepthMaterial();
  material.userData.own = true;                 // its body's own: freed with it (not the shared depth)
  material.onBeforeCompile = shader => {
    for (const name of ['uBroken', 'uCut', 'uWave', 'uSick']) shader.uniforms[name] = uniforms[name];
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _piece; attribute vec3 _rest; attribute float _bloom; varying float vPiece; varying vec3 vRest; varying float vBloom;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPiece = _piece; vRest = _rest; vBloom = _bloom;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${CUT_HEAD}`)
      .replace('void main() {', `void main() {\n${PIECE_CUT}`);
  };
  material.customProgramCacheKey = () => 'piece-depth';
  return material;
}
