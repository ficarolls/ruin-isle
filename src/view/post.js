// The last step: a soft glow round bright things, a gentle curve, a little warmth. One small chain of passes.
import * as THREE from 'three';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false });

export function makePost(renderer) {
  const gl = renderer.getContext(), packed = renderer.extensions.has('EXT_color_buffer_float');
  const hdr = packed || renderer.extensions.has('EXT_color_buffer_half_float');
  // Packed RGB keeps the highlights at half the bandwidth of RGBA16F.
  const color = packed ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' }
    : { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType };
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, packed ? gl.R11F_G11F_B10F : hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES);
  const depthSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
  const msaa = [4, 2].find(n => samples.includes(n) && depthSamples.includes(n)) ?? 0;
  const scene = new THREE.WebGLRenderTarget(1, 1, { ...color, resolveDepthBuffer: false,
    storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false });
  const steps = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(1, 1, { ...color, depthBuffer: false }));
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), camera = new THREE.Camera();
  quad.frustumCulled = false;
  const source = { value: null }, texel = { value: new THREE.Vector2() }, first = { value: 1 };
  const part = { value: new THREE.Vector2(1, 1) }, sceneTexel = { value: new THREE.Vector2() };
  const down = pass({ uFrom: source, uTexel: texel, uFirst: first, uPart: part }, /* glsl */`
varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uTexel, uPart; uniform float uFirst;
vec3 tap(vec2 o) {
  vec2 uv = uFirst > .5 ? clamp(vUv * uPart + o * uTexel, uTexel * .5, uPart - uTexel * .5) : vUv + o * uTexel;
  vec3 c = min(texture2D(uFrom, uv).rgb, vec3(6.));
  float l = max(c.r, max(c.g, c.b));
  return uFirst > .5 ? c * smoothstep(.95, 1.9, l) : c;
}
void main() { gl_FragColor = vec4(tap(vec2(0.)) * .28 + (tap(vec2(1., 1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., -1.)) + tap(vec2(-1., -1.))) * .18, 1.); }`);
  const up = pass({ uFrom: source, uTexel: texel }, /* glsl */`
varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uTexel;
void main() { vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(uFrom, vUv + vec2(x, y) * uTexel).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16. * .86, 1.); }`);
  up.blending = THREE.AdditiveBlending;
  up.transparent = true;
  const grade = { uScene: { value: scene.texture }, uBloom: { value: scene.texture }, uPart: part, uTexel: sceneTexel,
    uGlow: { value: 0 }, uEdges: { value: 0 }, uSharp: { value: 0 }, uHurt: { value: 0 }, uFadeOut: { value: 0 }, uAspect: { value: 1 }, uDoom: { value: 0 } };
  const last = pass(grade, /* glsl */`
varying vec2 vUv; uniform sampler2D uScene, uBloom; uniform vec2 uPart, uTexel;
uniform float uGlow, uEdges, uSharp, uHurt, uFadeOut, uAspect, uDoom;
vec3 at(vec2 uv) { return texture2D(uScene, clamp(uv, uTexel * .5, uPart - uTexel * .5)).rgb; }
float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
// FXAA (the console form): finds an edge in the luma of four corners and blends along it, where there is no MSAA.
vec3 soften(vec2 uv, vec3 center) {
  float nw = luma(at(uv + vec2(-1., -1.) * uTexel)), ne = luma(at(uv + vec2(1., -1.) * uTexel));
  float sw = luma(at(uv + vec2(-1., 1.) * uTexel)), se = luma(at(uv + vec2(1., 1.) * uTexel)), m = luma(center);
  float lo = min(m, min(min(nw, ne), min(sw, se))), hi = max(m, max(max(nw, ne), max(sw, se)));
  vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float reduce = max((nw + ne + sw + se) * .03125, 1. / 128.);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8., 8.) * uTexel;
  vec3 a = .5 * (at(uv + dir * (1. / 3. - .5)) + at(uv + dir * (2. / 3. - .5)));
  vec3 b = a * .5 + .25 * (at(uv - dir * .5) + at(uv + dir * .5));
  float lb = luma(b);
  return (lb < lo || lb > hi) ? a : b;
}
// A light unsharp mask when the picture is drawn under the screen's own size.
vec3 sharpen(vec2 uv, vec3 center) {
  vec3 around = at(uv + vec2(uTexel.x, 0.)) + at(uv - vec2(uTexel.x, 0.)) + at(uv + vec2(0., uTexel.y)) + at(uv - vec2(0., uTexel.y));
  return max(center + (center - around * .25) * uSharp, 0.);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv * uPart;
  vec3 c = at(uv);
  if (uEdges > .5) c = soften(uv, c);
  if (uSharp > 0.) c = sharpen(uv, c);
  if (uGlow > .5) c += texture2D(uBloom, vUv).rgb * .34;
  // In the King's last warning the dim stone falls away, leaving the incandescent fire.
  c *= 1. - uDoom * .64 * (1. - smoothstep(.42, 1.5, luma(c)));
  vec2 q = (vUv - .5) * vec2(mix(1., uAspect, .5), 1.);
  float edge = smoothstep(.35, 1.05, length(q) * 1.25);
  c *= 1. - edge * .34;
  c = mix(c, c * vec3(1.25, .55, .45), uHurt * (.25 + edge));
  // Straight up to the mid tones, a long soft shoulder above: colours stay as they were painted.
  c *= 1.06;
  vec3 over = max(c - .58, 0.); c = min(c, .58) + .42 * (1. - exp(-over / .50));
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, 1.10);
  c = mix(c, c * vec3(.94, .97, 1.10), (1. - smoothstep(.0, .22, l)) * .7);
  c = max(c, 0.);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (hash(gl_FragCoord.xy) - .5) / 255.;
  gl_FragColor = vec4(mix(c, vec3(.085, .075, .11), uFadeOut), 1.);
}`);
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quad, camera); };
  let glow = false, allocated = false;
  const pixelBytes = packed || !hdr ? 4 : 8;
  return {
    scene, grade,
    resize(w, h, tier) {
      const count = tier.samples ? msaa : 0, bloom = hdr && tier.glow;
      // Edge smoothing wherever the picture has no MSAA (the phone's tier and the screen-sized top tier).
      grade.uEdges.value = Number(!count);
      if (allocated && scene.width === w && scene.height === h && scene.samples === count && glow === bloom) return;
      if (scene.samples !== count) { scene.dispose(); scene.samples = count; }
      scene.setSize(w, h);
      // Implicit MSAA can resolve the full texture even when only a corner was drawn.
      renderer.properties.get(scene).__useRenderToTexture = false;
      renderer.initRenderTarget(scene);
      if (glow && !bloom) for (const step of steps) step.dispose();
      if (bloom) for (let i = 0; i < steps.length; i++) {
        const t = steps[i];
        t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)));
        renderer.initRenderTarget(t);
      }
      glow = bloom;
      allocated = true;
      grade.uBloom.value = glow ? steps[0].texture : scene.texture;
      grade.uGlow.value = Number(glow);
      grade.uAspect.value = w / h;
      sceneTexel.value.set(1 / w, 1 / h);
    },
    async compileOutput() {
      quad.material = last;
      renderer.setRenderTarget(null);
      await renderer.compileAsync(quad, camera);
    },
    drop() {
      if (!allocated) return;
      scene.dispose();
      if (glow) for (const step of steps) step.dispose();
      quad.geometry.dispose();
      for (const material of [down, up, last]) material.dispose();
      allocated = false;
    },
    /** What the targets of a tier take at w x h: colour and depth, their samples, the glow's chain. */
    bytesFor(w, h, tier) {
      const count = tier.samples ? msaa : 0, bloom = hdr && tier.glow;
      let sum = w * h * (pixelBytes + 4) * (1 + count);
      if (bloom) for (let i = 1; i <= steps.length; i++) sum += Math.max(2, w >> i) * Math.max(2, h >> i) * pixelBytes;
      return sum;
    },
    bytes() { return allocated ? this.bytesFor(scene.width, scene.height, { samples: scene.samples, glow }) : 0; },
    /** Draws into the first pw x ph pixels of the target and spreads them over the output. */
    render(world, eye, pw, ph, output = null) {
      const w = scene.width, h = scene.height;
      part.value.set(pw / w, ph / h);
      scene.viewport.set(0, 0, pw, ph);
      scene.scissor.copy(scene.viewport);
      scene.scissorTest = pw < w || ph < h;
      renderer.setRenderTarget(scene);
      // r187 uses these bounds for the MSAA blit. The attachments stay full size.
      scene.width = pw;
      scene.height = ph;
      try {
        try {
          renderer.render(world, eye);
        } finally {
          scene.width = w;
          scene.height = h;
        }
        renderer.autoClear = false;
        if (glow) {
          let from = scene;
          for (let i = 0; i < steps.length; i++) {
            source.value = from.texture;
            texel.value.set(1 / from.width, 1 / from.height);
            first.value = i ? 0 : 1;
            draw(down, steps[i]);
            from = steps[i];
          }
          for (let i = steps.length - 1; i > 0; i--) {
            source.value = steps[i].texture;
            texel.value.set(1 / steps[i].width, 1 / steps[i].height);
            draw(up, steps[i - 1]);
          }
        }
        draw(last, output);
      } finally {
        renderer.autoClear = true;
        if (renderer.getRenderTarget()) renderer.setRenderTarget(null);
      }
    }
  };
}
