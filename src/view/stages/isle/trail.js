// Boot-worn shortcut through the bend. At x=-72 the centre and tangent
// meet the first 18 metres of ROAD_IN. It is paint on the existing land.
export function centre(x) {
  const s = -x - 40, t = Math.min(1, Math.max(0, (s - 6) / 26));
  const a = -194 - s * 3/7, b = -214 - (s - 32)/6;
  return a + (b - a) * t*t*(3 - 2*t);
}
export function worn(x, z) {
  if (x > -31 || x < -72) return false;
  const slope = (centre(x + .1) - centre(x - .1)) * 5;
  const gap = Math.abs(z - centre(x)) / Math.hypot(1, slope);
  const width = Math.min(1, (-x - 31) * .16);
  // Thin the margins without taking a draw from the scenery's generator.
  return gap < width * (1.36 + .37*Math.sin(x*7.13 + z*4.25) + .23*Math.sin(z*13.51));
}

export const FOOTPATH = /* glsl */ `
if (vAt.x < -31. && vAt.x > -95. && vAt.z < -183. && vAt.z > -222. && vAt.y < 11.) {
  float along = -vAt.x - 40.;
  float bend = clamp((along - 6.) / 26., 0., 1.);
  float w = bend*bend*(3. - 2.*bend);
  float a = -194. - along*(3./7.), b = -214. - (along - 32.)/6.;
  float slope = mix(3./7., 1./6., w) + (a-b)*6.*bend*(1.-bend)/26.;
  float side = (vAt.z - mix(a, b, w)) * inversesqrt(1. + slope*slope);
  if (abs(side) < 3.1) {
    vec2 soil = vec2(along,side);
    float mottles = vnoise(soil * vec2(.67, 1.85));
    float grit = vnoise(vAt.xz * 6.4);
    float bed = vnoise(soil * vec2(.24, 1.25));
    float reach = smoothstep(31., 37., -vAt.x) * (1. - smoothstep(81., 95., -vAt.x));
    float edge = 1.53 + .64*(bed-.5) + .65*(mottles-.5) + .45*(grit-.5);
    float d = abs(side) - edge;
    float printMask = 1. - smoothstep(-.46, .34, d);
    float shoulder = (1. - smoothstep(-.2, .58, d)) * smoothstep(-.62, -.19, d);
    vec3 earth = mix(vec3(.30,.22,.13), vec3(.50,.375,.234), .18 + .6*bed + .22*mottles);
    earth *= .86 + .26*grit + .14*smoothstep(.72, .92, grit);
    // The short vertical join at the gate should take light like the path above it.
    if (abs(vAt.x + 72.) < .002 && abs(n.y) < .1) {
      n = normalize(mix(n, vec3(0.,1.,0.), 1. - smoothstep(1.8, 2.8, abs(side))));
      ao = mix(ao, 1., printMask);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb*(1. - .22*shoulder*reach), earth, printMask*reach);
  }
}`;
