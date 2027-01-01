const canvas = document.getElementById("stream");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
const CROSSING = 2.4;
const PAPER = [0.957, 0.961, 0.969];
const KINDS = 6;
const vertex = `#version 300 es
precision highp float;
uniform float now, aspect, crossing, turned, before, after, guest, unit;
uniform vec2 pointer;
uniform float pressed;
out vec2 uv;
out float across, far, light, kind, dim;
float rnd(float n) { return fract(sin(n * 91.3458 + 7.13) * 47453.5453); }
void main() {
vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
uv = corner * vec2(0.5, -0.5) + 0.5;
float id = float(gl_InstanceID);
bool visitor = guest >= 0.0 && gl_InstanceID == 0;
float phase = fract(id * 0.6180339887 + 0.37);
float cycle = now / crossing + phase;
float begun = (floor(cycle) - phase) * crossing;
float alive = begun < turned ? step(id, before - 1.0) : step(id, after - 1.0);
float turn = floor(cycle);
float seed = id + turn * 13.0;
float t = fract(cycle);
float reach = aspect + 0.35;
float x = mix(-reach, reach, t);
float beat = now * 1.15 - x * 0.16;
float pulse = pow(0.5 + 0.5 * sin(beat * 6.28318), 6.0);
float radius = (0.50 + 0.07 * sin(x * 1.3 + now * 0.22) + 0.05 * pulse);
float r = pow(rnd(seed), 0.62) * radius * (rnd(seed + 5.0) > 0.965 ? 1.45 : 1.0);
float a = rnd(seed + 1.0) * 6.28318 + t * 1.6;
float bend = 0.13 * sin(x * 0.95 - now * 0.16) + 0.05 * sin(x * 2.1 + now * 0.11);
vec3 at = vec3(x, bend + r * sin(a), r * cos(a) * 1.5);
vec2 away = at.xy - pointer;
at.xy += normalize(away + 0.0001) * pressed * 0.30 * exp(-dot(away, away) * 9.0);
float size = unit * mix(0.8, 1.25, rnd(seed + 2.0));
vec3 spin = vec3(rnd(seed + 3.0), rnd(seed + 4.0), rnd(seed + 6.0)) * 6.28318 + now * (vec3(rnd(seed + 7.0), rnd(seed + 8.0), rnd(seed + 9.0)) - 0.5) * 3.2;
spin.x = sin(spin.x) * 0.95; spin.y = sin(spin.y) * 0.95; spin.z = sin(spin.z) * 0.5;
if (visitor) { at = vec3(mix(-reach, reach, guest), bend * 0.5, 1.0); size = 0.52; spin = vec3(0.12, 0.35 * sin(guest * 5.0), -0.06); alive = 1.0; }
vec3 p = vec3(corner * vec2(0.78, 1.0) * size, 0.0);
p.z += (corner.x * corner.x - 0.5) * size * 0.22;
vec3 n = normalize(vec3(-corner.x * 0.42, 0.0, 1.0));
vec3 c = cos(spin), s = sin(spin);
mat3 rx = mat3(1, 0, 0, 0, c.x, s.x, 0, -s.x, c.x);
mat3 ry = mat3(c.y, 0, -s.y, 0, 1, 0, s.y, 0, c.y);
mat3 rz = mat3(c.z, s.z, 0, -s.z, c.z, 0, 0, 0, 1);
mat3 m = rz * ry * rx;
p = m * p + at;
n = m * n;
light = dot(n, normalize(vec3(-0.35, 0.7, 0.62)));
dim = visitor ? 1.0 : smoothstep(-1.0, 0.9, at.z + 0.35 * at.y);
far = visitor ? 0.0 : clamp(0.42 - at.z * 0.55, 0.0, 0.72);
kind = floor(rnd(seed + 10.0) * ${KINDS}.0);
float near = 1.0 / (1.0 - p.z * 0.24);
across = p.x * near;
gl_Position = alive > 0.5 ? vec4(p.x * near / aspect, p.y * near, -p.z * 0.4, 1.0) : vec4(4.0, 4.0, 4.0, 1.0);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray sheets;
uniform vec3 paper;
in vec2 uv;
in float across, far, light, kind, dim;
out vec4 color;
void main() {
vec2 q = abs(uv - 0.5) * vec2(0.78, 1.0) * 2.0 - vec2(0.78, 1.0) + 0.11;
float edge = length(max(q, 0.0)) - 0.11;
float cover = clamp(0.5 - edge / max(fwidth(edge), 0.0001), 0.0, 1.0);
if (cover < 0.02) discard;
float done = step(0.0, across);
vec3 ink = texture(sheets, vec3(uv, kind + done * ${KINDS}.0)).rgb;
float lit = mix(0.70, 1.06, clamp(light * 0.5 + 0.5, 0.0, 1.0)) * mix(0.80, 1.0, dim);
vec3 c = ink * lit;
c += vec3(0.50, 0.14, 0.15) * exp(-abs(across) * 34.0) * done * 0.55;
c = mix(c, paper, far * mix(0.85, 0.55, done));
color = vec4(min(c, 1.0), cover);
}`;

let u;

function link() {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  const spot = (name) => gl.getUniformLocation(program, name);
  u = Object.fromEntries(["now", "aspect", "crossing", "turned", "before", "after", "guest", "unit", "pointer", "pressed", "paper"].map((name) => [name, spot(name)]));
}

function wordSheet(pen, which, w, h) {
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, w, h);
  const bar = (x, y, wide, tall, shade) => { pen.fillStyle = shade; pen.fillRect(x, y, wide, tall); };
  bar(28, 34, 120 - which * 6, 17, "#2b303a");
  let y = 74;
  const lines = (count) => { for (let i = 0; i < count; i += 1) { bar(28, y, i === count - 1 ? 96 : 176 - ((i * 23 + which * 17) % 30), 8, "#aab0bb"); y += 18; } y += 10; };
  const table = () => {
    pen.strokeStyle = "#8d94a1"; pen.lineWidth = 4;
    for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) pen.strokeRect(28 + c * 58, y + r * 26, 58, 26);
    y += 96;
  };
  const picture = () => { bar(28, y, 176, 82, "#cfd4dc"); pen.fillStyle = "#9aa2b0"; pen.beginPath(); pen.moveTo(28, y + 82); pen.lineTo(92, y + 26); pen.lineTo(134, y + 60); pen.lineTo(160, y + 40); pen.lineTo(204, y + 82); pen.fill(); y += 100; };
  const order = [[lines, 4, table], [table, lines, 5], [picture, lines, 4], [lines, 9], [lines, 2, picture], [lines, 3, table]][which];
  for (let i = 0; i < order.length; i += 1) if (typeof order[i] === "function") order[i](typeof order[i + 1] === "number" ? order[i + 1] : 2);
}

const MARKS = [
  ["# Terms", "Paid in **30**", "days.", "", "| a | b |", "| - | - |", "| 4 | 8 |"],
  ["## Prices", "| A3 | 48 |", "| A4 | 31 |", "", "* Ream", "* Litre"],
  ["# Plan", "![map](1)", "", "From **1 May**", "to 9 June."],
  ["# Notes", "* one", "* two", "  * three", "", "[link](/a)", "> quote"],
  ["## Rate", "$$A=P(1+r)", "^{n}$$", "", "1. First", "2. Then"],
  ["# Letter", "Dear **Asha**,", "", "We agree to", "the _new_", "terms."],
];
function markSheet(pen, which, w, h) {
  pen.fillStyle = "#5a1a22";
  pen.fillRect(0, 0, w, h);
  pen.textBaseline = "top";
  MARKS[which].forEach((line, i) => {
    pen.font = `${line.startsWith("#") ? 700 : 500} ${line.startsWith("#") ? 36 : 29}px ui-monospace, Menlo, Consolas, monospace`;
    pen.fillStyle = line.startsWith("#") ? "#fff3f1" : "#e9bdb9";
    pen.fillText(line, 24, 28 + i * 38);
  });
}

function paintSheets() {
  const W = 232, H = 297;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, W, H, KINDS * 2);
  const board = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const pen = board.getContext("2d", { willReadFrequently: true });
  for (let i = 0; i < KINDS * 2; i += 1) {
    (i < KINDS ? wordSheet : markSheet)(pen, i % KINDS, W, H);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, W, H, 1, gl.RGBA, gl.UNSIGNED_BYTE, board);
  }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

let clock = 40, last = 0, before = 0, after = 0, turned = -1e6, visiting = -1, seen = true, paused = false, frame = 0;
let mouse = [9, 9], press = 0, wish = 0;

function fit() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
  gl.uniform1f(u.aspect, w / h);
  gl.uniform1f(u.unit, Math.max(0.052, 20 / Math.max(canvas.clientHeight, 1)));
}

function draw() {
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniform1f(u.now, clock);
  gl.uniform1f(u.turned, turned);
  gl.uniform1f(u.before, before);
  gl.uniform1f(u.after, after);
  gl.uniform1f(u.guest, visiting);
  gl.uniform2f(u.pointer, ...mouse);
  gl.uniform1f(u.pressed, press);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.max(1, Math.ceil(Math.max(before, after))));
}

function step(time) {
  frame = 0;
  const passed = Math.min((time - last) / 1000, 0.05);
  last = time;
  clock += passed;
  press += (wish - press) * Math.min(1, passed * 9);
  if (visiting >= 0) { visiting += passed / 1.1; if (visiting > 1) visiting = -1; }
  draw();
  wake();
}
function wake() {
  if (frame || paused || !seen || document.hidden || calm.matches) return;
  frame = requestAnimationFrame(step);
}

function watch() {
  new ResizeObserver(() => { fit(); draw(); }).observe(canvas);
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; last = performance.now(); wake(); }).observe(canvas);
  document.addEventListener("visibilitychange", () => { last = performance.now(); wake(); });
  canvas.addEventListener("pointermove", (event) => {
    const box = canvas.getBoundingClientRect();
    mouse = [((event.clientX - box.left) / box.width * 2 - 1) * box.width / box.height, 1 - (event.clientY - box.top) / box.height * 2];
    wish = 1;
  });
  canvas.addEventListener("pointerleave", () => { wish = 0; });
}

function start() {
  link();
  paintSheets();
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.clearColor(...PAPER, 1);
  gl.uniform3f(u.paper, ...PAPER);
  gl.uniform1f(u.crossing, CROSSING);

  watch();
  globalThis.stream = {
    flow(rate, now = false) {
      before = now || calm.matches ? rate * CROSSING : after;
      after = rate * CROSSING;
      turned = clock;
      draw();
      wake();
    },
    guest() { if (!calm.matches) { visiting = 0; wake(); } },
    pause(stop) { paused = stop; last = performance.now(); wake(); },
  };
  fit();
}

if (gl) {
  start();
} else {
  canvas.hidden = true;
  globalThis.stream = { flow() {}, guest() {}, pause() {} };
}
