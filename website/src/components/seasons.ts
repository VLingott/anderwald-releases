const CROSSING_MS = 2000;
const RESTING_MS = 3000;
const BLOCK_PX = 5;

const VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D before, after;
uniform vec2 size, scale, shift;
uniform float block, front, turn;
out vec4 color;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x),
             mix(hash(cell + vec2(0, 1)), hash(cell + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 uv = pixel / size * scale + shift;
  vec2 tile = floor(pixel / block);
  vec2 place = tile * block / size.y;
  vec2 far = place + turn * 17.0;
  float blotch = noise(far * 2.6) * 0.58 + noise(far * 6.5 + 9.0) * 0.27 + noise(far * 17.0 + 5.0) * 0.15;
  float arrival = tile.x * block / size.x * 0.56 + blotch * 0.43 + hash(tile + turn) * 0.01;
  float wet = front - arrival;
  float soaked = smoothstep(0.0, 0.03, wet);
  float pigment = smoothstep(0.0, 0.02, wet) * (1.0 - smoothstep(0.02, 0.1, wet));
  vec3 fresh = texture(after, uv).rgb;
  fresh *= mix(vec3(1.0), fresh, 0.6 * pigment);
  color = mix(vec4(texture(before, uv).rgb, 1.0), vec4(fresh, 1.0), soaked);
}`;

export async function paint(box: HTMLElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = box.querySelector("canvas")!;
  const images = [...box.querySelectorAll("img")];
  const gl = canvas.getContext("webgl2", { antialias: false, failIfMajorPerformanceCaveat: true });
  if (!gl) return;

  const program = gl.createProgram();
  for (const [kind, text] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [before, after, size, scale, shift, block, front, turn] = [
    "before", "after", "size", "scale", "shift", "block", "front", "turn",
  ].map(at);
  gl.uniform1i(before, 0);
  gl.uniform1i(after, 1);

  const textures: WebGLTexture[] = [];
  const load = async (index: number) => {
    if (textures[index]) return;
    await images[index].decode();
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[index]);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures[index] = texture;
  };

  let count = 1;
  let share = 0;
  const draw = () => {
    const ratio = Math.min(devicePixelRatio, 2, 3840 / box.clientWidth);
    const width = Math.round(box.clientWidth * ratio);
    const height = Math.round(box.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    const { naturalWidth, naturalHeight } = images[0];
    const cover = Math.max(width / naturalWidth, height / naturalHeight);
    const seen = [width / naturalWidth / cover, height / naturalHeight / cover];
    const focus = parseFloat(getComputedStyle(box).getPropertyValue("--focus")) / 100;
    gl.uniform2f(size, width, height);
    gl.uniform2f(scale, seen[0], seen[1]);
    gl.uniform2f(shift, (1 - seen[0]) * focus, (1 - seen[1]) * 0.5);
    gl.uniform1f(block, Math.round(BLOCK_PX * ratio));
    gl.uniform1f(front, share * 1.1 - 0.02);
    gl.uniform1f(turn, count % 97);
    const next = count % images.length;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[(next + images.length - 1) % images.length]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[next]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  let shown = true;
  let running = false;
  const cross = async () => {
    if (running || !shown || gl.isContextLost()) return;
    running = true;
    try {
      await load((count - 1) % images.length);
      await load(count % images.length);
    } catch {
      return;
    }
    let last = 0;
    let passed = 0;
    const step = (now: number) => {
      if (gl.isContextLost()) return;
      passed += last ? Math.min(now - last, 50) : 0;
      last = now;
      share = Math.min(passed / CROSSING_MS, 1);
      draw();
      if (share < 1) requestAnimationFrame(step);
      else {
        count += 1;
        share = 0;
        running = false;
        cross();
      }
    };
    setTimeout(() => requestAnimationFrame(step), RESTING_MS);
  };

  new ResizeObserver(() => textures.length && draw()).observe(box);
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    cross();
  }).observe(box);
}
