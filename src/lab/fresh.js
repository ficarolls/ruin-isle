// ?lab=bench&fresh: shaders no cache has seen, as a new player's first launch on a new build. Chrome's own shader cache
// is per profile (a bench run starts a new one, and --cold-card turns it off), but the graphics driver keeps one of its
// own (NVIDIA's DXCache, keyed by the compiled bytecode), which outlives every browser. So every program's text gets a
// line of this page's own number that no compiler can fold away and that never changes a pixel or a vertex: a vertex
// whose index is negative, a pixel left of the screen. The driver then compiles each program as for the first time.

/** Patches WebGL2's shaderSource before the renderer exists; returns how many shaders it changed and left alone. */
export function freshShaders(seed = 1 + Math.floor(Math.random() * 1e6)) {
  const proto = WebGL2RenderingContext.prototype, source = proto.shaderSource;
  const count = { fresh: 0, same: 0, seed };
  let n = 0;
  proto.shaderSource = function (shader, text) {
    const k = seed + n++, vertex = this.getShaderParameter(shader, this.SHADER_TYPE) === this.VERTEX_SHADER;
    const line = !text.startsWith('#version 300 es') ? ''
      : vertex ? `gl_Position.x += float(gl_VertexID == ${-k}) * 1e-30;`
        : /\bout\s+highp\s+vec4\s+pc_fragColor\b/.test(text) ? `if (gl_FragCoord.x < ${-k}.5) pc_fragColor.r += 1e-30;` : '';
    const end = text.lastIndexOf('}');
    if (line && end > 0) count.fresh++; else count.same++;
    return source.call(this, shader, line && end > 0 ? `${text.slice(0, end)}  ${line}\n${text.slice(end)}` : text);
  };
  return count;
}
