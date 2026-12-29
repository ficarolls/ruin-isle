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

// On the path down from the Hearth, sample the same grass edge and dry
// sand in world space on both grids. Leave the cliff and wet sand alone.
export const BEACH_PATH = /* glsl */ `
if (abs(vAt.z+334.) < 10. && abs(vAt.x-20.) < 19. && vAt.y > 2.2 && vAt.y < 6.) {
  vec2 beach = vAt.xz;
  float along = beach.y + 334.;
  float side = beach.x - 21. + 1.38 * along;
  float coarse = vnoise(beach * vec2(.48, .67) + 5.);
  float tuft = vnoise(beach * 2.2);
  float bits = vnoise(beach * 8.);
  float grain = vnoise(beach * 29.);
  float path = 1. - smoothstep(.75, 3.7, abs(side) + 1.1*(tuft-.5) + .45*(bits-.5));
  float edge = along + 3.1*(coarse-.5) + 1.4*(tuft-.5) + .65*(bits-.5) + .31*(grain-.5) - 1.85*path;
  float grass = smoothstep(-.36,.43,edge);
  float fringe = 1. - smoothstep(.04,.6,abs(edge));
  vec3 blades = mix(vec3(.11,.19,.05),vec3(.245,.29,.085),.35*coarse+.4*tuft+.25*bits);
  vec3 sand = mix(vec3(.34,.27,.19),vec3(.51,.455,.35),coarse*.64+tuft*.36);
  sand *= .86 + .19*bits + .14*grain + .15*smoothstep(.75,.93,grain);
  vec3 beachTint = mix(sand, blades, grass) * (1. - .21*fringe - .11*path);
  float coverage = (1.-smoothstep(8.,19.,abs(beach.x-20.))) * (1.-smoothstep(2.3,along>0.?5.:10.,abs(along)));
  coverage *= smoothstep(2.2,3.1,vAt.y)*(1.-smoothstep(4.6,6.,vAt.y))*smoothstep(.48,.87,n.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, beachTint, coverage);
  ao = mix(ao,1.,coverage);
}
`;
