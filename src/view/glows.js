// Glows the game and the lab's cast page share (no imports: the lab bundles its own three.js).

// The Watcher (public/watcher.glb): his eyes and seams glow violet while he is sick, his eyes gold once he wakes.
// His four pieces (`_piece`, tools/watcher.py) break away by `uBroken` (one component each) and their insides show;
// `uWound` (0 to 1, his life lost to open blows) spreads the glow over his dark stone and opens cracks on him; `uBlaze`
// makes the cracks blaze at a border while the world stands still, before the pieces go.

/** Which of the four pieces this fragment belongs to has gone: the outside of a broken piece and the inside of a whole
 *  one are not drawn (in the light and in the shadow alike). */
export const PIECE_CUT = `
float pk = abs(vPiece);
float gone = pk < .5 ? 0. : pk < 1.5 ? uBroken.x : pk < 2.5 ? uBroken.y : pk < 3.5 ? uBroken.z : uBroken.w;
if (vPiece > .5 && gone > .5) discard;
if (vPiece < -.5 && gone < .5) discard;
`;

export const GLOW_DARK = {
  head: 'varying float vEyes; varying float vSeams; varying float vPiece; uniform float uSick; uniform float uFight; uniform vec4 uBroken; uniform float uWound; uniform float uBlaze;\n',
  vertexHead: 'attribute float _eyes; attribute float _seams; attribute float _piece;\n',
  vertex: 'vEyes = _eyes; vSeams = _seams; vPiece = _piece;\n',
  albedo: `
// His pieces (tools/watcher.py's _piece): a piece that has broken away is gone, and its inside shows where it was.
${PIECE_CUT}
float inside = step(vPiece, -.5);
float grain = vnoise(vAt.xz * 5.3 + vAt.y * 3.1) * .6 + vnoise(vAt.xz * 13. - vAt.y * 7.) * .4;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .19, .22) * (.65 + .55 * grain), inside);
// The wounds of the fight: as his life falls under open blows, more of his dark stone glows and cracks open on him.
float wound = uWound * uSick;
float dark = 1. - smoothstep(.1 + .14 * wound, .2 + .2 * wound, dot(diffuseColor.rgb, vec3(.3, .59, .11)));
// At a border the cracks blaze through the world's stop (uBlaze), before the pieces go.
float flare = max(wound, uBlaze);
float crack = 1. - smoothstep(.0, .03 + .05 * flare, abs(vnoise(vAt.xz * 1.6 + vAt.y * 1.9) - .5));
vec3 violet = vec3(.75, .32, 1.6), gold = vec3(2.2, 1.45, .45);
// In his fight the sickness burns twice as strong: he comes forward out of the ruin's stone.
glow += dark * (vEyes * mix(gold, violet, uSick) * 1.4 + vSeams * violet * uSick * (.9 + 1.6 * wound)) * (1. + uFight);
glow += violet * uSick * (crack * (wound * .9 + uBlaze * 2.6) * (1. - inside) + inside * (1. - smoothstep(.0, .08, abs(grain - .5))) * 1.8);
`
};

/** The shadow of a body with pieces: what has gone casts none, the insides cast theirs once shown. `THREE` is the
 *  caller's own (the lab has its own copy). */
export function pieceDepth(THREE, uniforms) {
  const material = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = shader => {
    shader.uniforms.uBroken = uniforms.uBroken;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _piece; varying float vPiece;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPiece = _piece;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPiece; uniform vec4 uBroken;')
      .replace('void main() {', `void main() {\n${PIECE_CUT}`);
  };
  material.customProgramCacheKey = () => 'piece-depth';
  return material;
}
