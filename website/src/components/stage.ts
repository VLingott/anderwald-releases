const SEASON_CROSSING_MS = 2000;
const SEASON_RESTING_MS = 3000;
const SCENE_CROSSING_MS = 1200;
const HURRY = 4;
const BLOCK_PX = 8;

const VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D beforeUpper, beforeLower, afterUpper, afterLower;
uniform vec2 size;
uniform vec4 frameBeforeUpper, frameBeforeLower, frameAfterUpper, frameAfterLower;
uniform vec2 borderBefore, borderAfter;
uniform float block, front, turn, backwards;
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

float blotches(vec2 p) {
  return noise(p * 2.6) * 0.58 + noise(p * 6.5 + 9.0) * 0.27 + noise(p * 17.0 + 5.0) * 0.15;
}
vec3 over(vec3 old, vec3 fresh, float wet, float scale, vec2 tile) {
  float roll = hash(tile + 3.0);
  float clump = noise(tile * 0.23);
  vec3 moss = mix(vec3(0.20, 0.29, 0.09), vec3(0.51, 0.56, 0.20), clamp(clump * 0.8 + roll * 0.35, 0.0, 1.0));
  moss = mix(moss * 0.5, moss, smoothstep(0.0, 0.025 * scale, wet));
  float grown = step(0.0, wet) * (1.0 - step((0.05 + 0.09 * clump + 0.03 * roll) * scale, wet));
  grown *= step(0.02, distance(old, fresh));
  return mix(mix(old, fresh, step(0.0, wet)), moss, grown);
}
vec3 view(sampler2D upper, sampler2D lower, vec4 frameUpper, vec4 frameLower, vec2 border, vec2 part, vec2 place) {
  vec3 above = texture(upper, part * frameUpper.xy + frameUpper.zw).rgb;
  vec3 below = texture(lower, part * frameLower.xy + frameLower.zw).rgb;
  float wet = place.y - border.x - (blotches(place * 1.6 + border.y * 13.0) - 0.5) * 0.22;
  return over(above, below, wet, 0.6, place * size.y / block);
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 part = pixel / size;
  vec2 tile = floor(pixel / block);
  vec2 place = tile * block / size.y;
  float along = tile.x * block / size.x;
  float arrival = mix(along, 1.0 - along, backwards) * 0.56 + blotches(place + turn * 17.0) * 0.43 + hash(tile + turn) * 0.01;
  vec3 old = view(beforeUpper, beforeLower, frameBeforeUpper, frameBeforeLower, borderBefore, part, place);
  vec3 fresh = view(afterUpper, afterLower, frameAfterUpper, frameAfterLower, borderAfter, part, place);
  color = vec4(over(old, fresh, front - arrival, 1.0, tile), 1.0);
}`;

const TEXTURES = ["beforeUpper", "beforeLower", "afterUpper", "afterLower"] as const;
const UNIFORMS = [
  ...TEXTURES,
  "size",
  "frameBeforeUpper",
  "frameBeforeLower",
  "frameAfterUpper",
  "frameAfterLower",
  "borderBefore",
  "borderAfter",
  "block",
  "front",
  "turn",
  "backwards",
] as const;

function prepare(gl: WebGL2RenderingContext) {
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
  const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
  TEXTURES.forEach((name, unit) => gl.uniform1i(at[name], unit));
  return at as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}

interface Picture {
  texture: WebGLTexture;
  width: number;
  height: number;
}

interface Half {
  image: number;
  top: number;
  bottom: number;
}

interface View {
  step: number;
  border: number;
  upper: Half;
  lower: Half;
}

const same = (one: View, other: View) =>
  one.upper.image === other.upper.image && one.lower.image === other.lower.image;

export async function stage(main: HTMLElement) {
  const canvas = main.querySelector("canvas")!;
  const seasons = [...main.querySelectorAll<HTMLElement>(".seasons .shot")];
  const shots = [...seasons, ...main.querySelectorAll<HTMLElement>(".scene .shot")];
  const scenes = main.querySelector<HTMLElement>(".scenes")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const tall = matchMedia("(max-aspect-ratio: 4/5)");
  const gl = canvas.getContext("webgl2", { antialias: false, failIfMajorPerformanceCaveat: true });
  const at = gl && prepare(gl);
  const scrollInstead = () => {
    delete main.dataset.painted;
    for (const hidden of main.querySelectorAll("noscript")) hidden.outerHTML = hidden.textContent!;
  };
  if (!gl || !at) return scrollInstead();

  const setting = (index: number, name: string) =>
    parseFloat(getComputedStyle(shots[index]).getPropertyValue(name)) / 100;
  const ratio = () => Math.min(devicePixelRatio, tall.matches ? 1.5 : 2, 3840 / canvas.clientWidth);
  const address = async (index: number) => {
    const first = shots[index].querySelector("img");
    if (first) {
      if (!first.naturalWidth) await first.decode();
      return first.currentSrc;
    }
    const files: [number, string][] = JSON.parse(shots[index].dataset.shots!);
    const share = tall.matches ? 0.6 : 1;
    const span = tall.matches ? setting(index, "--span") : 0;
    const needed = ratio() * (span ? canvas.clientWidth / span : Math.max(canvas.clientWidth, canvas.clientHeight * share * (16 / 9)));
    return (files.find(([width]) => width >= needed * 0.9) ?? files.at(-1)!)[1];
  };
  const pictures = new Map<number, Promise<Picture>>();
  const fetchPicture = async (index: number): Promise<Picture> => {
    const answer = await fetch(await address(index), { cache: "force-cache" });
    if (!answer.ok) throw new Error(`${answer.status} ${answer.url}`);
    const bitmap = await createImageBitmap(await answer.blob());
    const { width, height } = bitmap;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bitmap.close();
    return { texture, width, height };
  };
  const picture = (index: number) => {
    let found = pictures.get(index);
    if (!found) {
      found = fetchPicture(index);
      found.catch(() => pictures.delete(index));
      pictures.set(index, found);
    }
    return found;
  };

  const last = () => Math.round(scenes.clientHeight / canvas.clientHeight) - 1;
  const step = () => Math.max(0, Math.min(Math.round(scrollY / canvas.clientHeight), last()));
  const following = (index: number) => (index + 1) % seasons.length;
  let season = 0;
  const viewAt = (step: number, season: number): View => {
    const first = seasons.length;
    const image = step ? first + step - 1 : season;
    if (!tall.matches) {
      const half = { image, top: 0, bottom: 1 };
      return { step, border: 9, upper: half, lower: half };
    }
    const behind = first + (step % (shots.length - first));
    return { step, border: 0.56, upper: { image, top: 0, bottom: step ? 0.62 : 0.52 }, lower: { image: behind, top: 0.46, bottom: 1 } };
  };
  const wanted = () => viewAt(step(), season);
  const load = (view: View) => Promise.all([picture(view.upper.image), picture(view.lower.image)]);

  const frame = ({ image, top, bottom }: Half, { width, height }: Picture): [number, number, number, number] => {
    const share = bottom - top;
    const shape = (canvas.height * share * width) / (canvas.width * height);
    let across = Math.min(1, 1 / shape);
    let left = (1 - across) * setting(image, "--focus");
    let down = across * shape;
    let above = (1 - down) * 0.5;
    if (tall.matches) {
      across = Math.max(across, setting(image, "--span"));
      left = Math.min(Math.max(setting(image, "--center") - across / 2, 0), 1 - across);
      down = across * shape;
      above = (1 - down) * setting(image, "--down");
    }
    return [across, down / share, left, above - (top * down) / share];
  };

  let shown = wanted();
  let shownPictures: [Picture, Picture];
  let next = shown;
  let nextPictures: [Picture, Picture];
  let share = 0;
  let turn = 0;
  let backwards = false;
  const draw = () => {
    const scale = ratio();
    const width = Math.round(canvas.clientWidth * scale);
    const height = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.uniform2f(at.size, width, height);
    gl.uniform4f(at.frameBeforeUpper, ...frame(shown.upper, shownPictures[0]));
    gl.uniform4f(at.frameBeforeLower, ...frame(shown.lower, shownPictures[1]));
    gl.uniform4f(at.frameAfterUpper, ...frame(next.upper, nextPictures[0]));
    gl.uniform4f(at.frameAfterLower, ...frame(next.lower, nextPictures[1]));
    gl.uniform2f(at.borderBefore, shown.border, shown.step);
    gl.uniform2f(at.borderAfter, next.border, next.step);
    gl.uniform1f(at.block, Math.round(BLOCK_PX * scale));
    gl.uniform1f(at.front, share * 1.1 - 0.02);
    gl.uniform1f(at.turn, turn);
    gl.uniform1f(at.backwards, backwards ? 1 : 0);
    [...shownPictures, ...nextPictures].forEach(({ texture }, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const keepNear = () => {
    const now = step();
    const views = [shown, viewAt(now, season)];
    views.push(viewAt(now === 0 ? last() : now - 1, season));
    views.push(viewAt(now === last() ? 0 : now + 1, season));
    if (now === 0) views.push(viewAt(now, following(season)));
    const near = new Set(views.flatMap(({ upper, lower }) => [upper.image, lower.image]));
    for (const [index, found] of pictures)
      if (!near.has(index)) {
        pictures.delete(index);
        found.then(({ texture }) => gl.deleteTexture(texture), () => {});
      }
    for (const index of near) picture(index).catch(() => {});
  };

  const cross = () =>
    new Promise<void>((done) => {
      const duration = shown.step === next.step ? SEASON_CROSSING_MS : SCENE_CROSSING_MS;
      let before = 0;
      const advance = (now: number) => {
        if (gl.isContextLost()) return done();
        const passed = before ? Math.min(now - before, 50) : 0;
        before = now;
        share = Math.min(share + (passed / duration) * (same(wanted(), next) ? 1 : HURRY), 1);
        draw();
        if (share < 1) requestAnimationFrame(advance);
        else done();
      };
      requestAnimationFrame(advance);
    });

  let busy = false;
  let rest = 0;
  const follow = async () => {
    main.dataset.step = String(step());
    if (busy) return;
    busy = true;
    clearTimeout(rest);
    try {
      while (!same(wanted(), shown) && !gl.isContextLost()) {
        const goal = wanted();
        const ready = await load(goal);
        if (!same(goal, wanted())) continue;
        next = goal;
        nextPictures = ready;
        backwards = next.step !== shown.step && (main.dataset.direction
          ? main.dataset.direction === "-1"
          : next.step < shown.step);
        delete main.dataset.direction;
        turn = (turn + 1) % 97;
        if (!calm.matches) await cross();
        shown = next;
        shownPictures = nextPictures;
        share = 0;
        draw();
      }
      keepNear();
    } catch {
      scrollInstead();
    } finally {
      busy = false;
    }
    if (step() === 0 && !calm.matches)
      rest = window.setTimeout(() => {
        if (step() === 0) season = following(season);
        follow();
      }, SEASON_RESTING_MS);
  };

  try {
    shownPictures = nextPictures = await load(shown);
  } catch {
    return scrollInstead();
  }
  draw();
  main.dataset.painted = "";
  canvas.addEventListener("webglcontextlost", scrollInstead);
  new ResizeObserver(() => {
    draw();
    if (!same(wanted(), shown)) follow();
  }).observe(canvas);
  addEventListener("scroll", () => (String(step()) !== main.dataset.step ? follow() : undefined), { passive: true });
  follow();
}
