import { patterns, patternShader } from './patterns.js';
import { createHistory, readFocus, saveFocus, cycleSeconds, fadeSeconds, mixPattern, patternIndex, readPattern, savePattern, stepPattern } from './pattern-state.js';
import { readWaterfallBins } from './waterfall-state.js';
import { readSpectrum, visualFrame } from './visual-state.js';

const canvas = document.getElementById('shader-canvas-ANIMATION_5');
const motion = document.getElementById('visual-motion');
const intensity = document.getElementById('visual-intensity');
const status = document.getElementById('visual-status');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let still = reducedMotion.matches;
let signal = readSpectrum(null);
let receivedAt = -Infinity;
let playing = false;
let sourceKey;
let raf = 0;
let lastFrame = 0;
let elapsed = 0;
let renderer = null;
const opener = document.getElementById('patterns-open');
const viewer = document.getElementById('patterns-view');
const choice = document.getElementById('pattern-choice');
const setting = document.getElementById('pattern-setting');
const auto = document.getElementById('pattern-auto');
let fixed = readPattern(window);
let active = Math.max(0, fixed);
let previous = null;
let fadeStart = 0;
let duration = fadeSeconds;
let playTime = 0;
let mixId;
let bins = null;
const response = document.getElementById('visual-response');
response.value = readFocus(window);
const historyBuffer = createHistory();
let hit = 0;
let lastPosition;
let current = [0, 0, 0, 0];
let palette = [[0.01, 0.02, 0.05], [0.30, 0.04, 0.28], [0.94, 0.14, 0.32]];
let targetPalette = palette.map((color) => [...color]);
const pointer = [.5, .5];
const vertexShaderSource = `attribute vec2 a_position;
varying vec2 v_uv;
void main() { v_uv = a_position * .5 + .5; gl_Position = vec4(a_position, 0., 1.); }`;
const sharedSource = `precision highp float;
varying vec2 v_uv;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec4 u_audio;
uniform float u_intensity;
uniform float u_pointerWeight;
uniform vec2 u_pointer;
uniform vec3 u_paletteBase;
uniform vec3 u_paletteMid;
uniform vec3 u_paletteAccent;
`;
const liquidSource = `vec3 permute(vec3 x){return mod(((x*34.0)+1.0)*x,289.0);}
float snoise(vec2 v){
  const vec4 C=vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);
  vec2 i=floor(v+dot(v,C.yy));
  vec2 x0=v-i+dot(i,C.xx);
  vec2 i1;
  i1=(x0.x>x0.y)?vec2(1.0,0.0):vec2(0.0,1.0);
  vec4 x12=x0.xyxy+C.xxzz;
  x12.xy-=i1;
  i=mod(i,289.0);
  vec3 p=permute(permute(i.y+vec3(0.0,i1.y,1.0))+i.x+vec3(0.0,i1.x,1.0));
  vec3 m=max(0.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.0);
  m=m*m;m=m*m;
  vec3 x=2.0*fract(p*C.www)-1.0;
  vec3 h=abs(x)-0.5;
  vec3 ox=floor(x+0.5);
  vec3 a0=x-ox;
  m*=1.79284291400159-0.85373472095314*(a0*a0+h*h);
  vec3 g;
  g.x=a0.x*x0.x+h.x*x0.y;
  g.yz=a0.yz*x12.xz+h.yz*x12.yw;
  return 130.0*dot(m,g);
}
void main(){
  // Keep the original liquid field and palette. Audio only modulates it.
  vec2 uv=v_uv;
  vec4 audio=u_audio*u_intensity;
  vec2 flow=uv+vec2(sin(uv.y*6.28),cos(uv.x*6.28))*audio.x*0.08;
  float noise1=snoise(flow*2.0+u_time*0.1);
  float noise2=snoise(flow*(4.0+audio.y*0.5)-u_time*0.2+noise1);
  float dist=distance(uv,u_pointer);
  float mouseEffect=(1.0-smoothstep(0.0,0.5,dist))*0.5*u_pointerWeight;
  float pulse=sin(u_time*0.5)*0.5+0.5;
  float signal=noise2+mouseEffect+(pulse*0.1)*u_pointerWeight;
  signal+=audio.x*0.55+audio.y*noise1*0.2+audio.w*0.35;
  float body=smoothstep(-0.35,0.72,signal);
  float highlight=smoothstep(0.30,1.10,signal+noise1*0.18+audio.z*0.3);
  vec3 color=mix(u_paletteBase,u_paletteMid,body*0.72);
  color=mix(color,u_paletteAccent,highlight*0.52);
  float grain=fract(sin(dot(uv,vec2(12.9898,78.233)))*43758.5453);
  color+=(grain-0.5)*0.05;
  gl_FragColor=vec4(color,1.0);
}`;

window.setSoundroomShaderPalette = (next, id) => {
  if (!Array.isArray(next) || next.length !== 3 || !next.every((color) => Array.isArray(color) && color.length === 3 && color.every(Number.isFinite))) return;
  if (id && id !== mixId) {
    playTime = 0;
    if (fixed < 0 && (!still || !mixId)) changePattern(mixPattern(id), Boolean(mixId));
    mixId = id;
  }
  targetPalette = next.map((color) => color.map((channel) => Math.min(1, Math.max(0, channel))));
  if (still) { palette = targetPalette.map((color) => [...color]); draw(performance.now(), true); }
};

function createProgram(gl, pattern) {
  const fragmentShaderSource = sharedSource + (pattern.body
    ? patternShader.replace('PATTERN_BODY', pattern.body) : liquidSource);
  const shaders = [];
  let program;
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexShaderSource], [gl.FRAGMENT_SHADER, fragmentShaderSource]]) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('Shader unavailable');
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed');
    }
    program = gl.createProgram();
    if (!program) throw new Error('Program unavailable');
    shaders.forEach((shader) => gl.attachShader(program, shader));
    gl.bindAttribLocation(program, 0, 'a_position');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Program failed');
    const names = ['resolution','time','audio','intensity','pointerWeight','pointer','paletteBase','paletteMid','paletteAccent','bands','hit'];
    const uniforms = Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, `u_${name}`)]));
    return { program, uniforms };
  } catch (error) {
    if (program) gl.deleteProgram(program);
    console.warn('Soundroom could not draw', pattern.name, error.message);
    return null;
  } finally {
    shaders.forEach((shader) => gl.deleteShader(shader));
  }
}

function createRenderer() {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const programs = new Map();
  const get = (index) => {
    if (!programs.has(index)) programs.set(index, createProgram(gl, patterns[index]));
    return programs.get(index);
  };
  const liquid = patternIndex('liquid');
  if (!get(liquid)) return null;
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  if (!buffer || !texture) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 48, 64, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, null);
  return { gl, get, liquid };
}

function syncControls() {
  const pattern = patterns[active];
  canvas.dataset.pattern = pattern.id;
  choice.value = pattern.id;
  setting.value = fixed < 0 ? 'auto' : pattern.id;
  auto.setAttribute('aria-pressed', String(fixed < 0));
  auto.disabled = still;
  auto.title = still ? 'Resume visuals in settings to use Auto' : 'Change patterns during playback';
}

function changePattern(index, animate = true, seconds = fadeSeconds) {
  if (renderer && !renderer.get(index)) index = renderer.liquid;
  if (index !== active) {
    previous = !still && animate ? active : null;
    duration = seconds;
    fadeStart = elapsed;
    active = index;
  }
  syncControls();
}

function choose(index) {
  fixed = index;
  savePattern(window, index);
  playTime = 0;
  if (index >= 0) changePattern(index, true, .45);
  else syncControls();
  draw(performance.now(), true);
}

function paint(index, frame) {
  const { gl } = renderer;
  const { program, uniforms: u } = renderer.get(index);
  gl.useProgram(program);
  if (u.bands !== null) gl.uniform1i(u.bands, 0);
  gl.uniform2f(u.resolution, canvas.width, canvas.height);
  gl.uniform1f(u.time, elapsed);
  gl.uniform1f(u.hit, hit);
  gl.uniform4fv(u.audio, current);
  gl.uniform1f(u.intensity, Number(intensity.value) / 100);
  gl.uniform1f(u.pointerWeight, frame.pointerWeight);
  gl.uniform2fv(u.pointer, pointer);
  gl.uniform3fv(u.paletteBase, palette[0]);
  gl.uniform3fv(u.paletteMid, palette[1]);
  gl.uniform3fv(u.paletteAccent, palette[2]);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

function resize() {
  // Bound fill rate on high-DPI screens and phones. No postprocessing passes.
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / Math.max(innerWidth, innerHeight));
  canvas.width = Math.max(1, Math.round(innerWidth * ratio));
  canvas.height = Math.max(1, Math.round(innerHeight * ratio));
  draw(performance.now(), true);
}

function draw(now, force = false) {
  if (document.hidden || !renderer) return;
  const dt = Math.max(0, (now - lastFrame) / 1000);
  if (!force && now - lastFrame < 32) return;
  lastFrame = now;
  if (!still) elapsed += Math.min(dt, .06);
  const frame = visualFrame(signal, { playing, age: now - receivedAt, still });
  const sample = historyBuffer.update(frame, bins, response.value, receivedAt);
  hit = sample.hit;
  current = current.map((value, index) => frame.available ? value + (sample.audio[index] - value) * .23 : 0);
  palette = palette.map((color, i) => color.map((channel, j) => channel + (targetPalette[i][j] - channel) * .035));
  if (!still && playing && fixed < 0) {
    playTime += dt;
    if (playTime >= cycleSeconds || (playTime >= cycleSeconds - 7 && hit > .55 && Number(intensity.value) > 0)) {
      playTime = 0;
      changePattern(stepPattern(active, 1));
    }
  }
  const { gl } = renderer;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 48, 64, gl.LUMINANCE, gl.UNSIGNED_BYTE, historyBuffer.pixels);
  const progress = (elapsed - fadeStart) / duration;
  if (still || progress >= 1) previous = null;
  if (previous !== null) {
    paint(previous, frame);
    const fade = progress * progress * (3 - 2 * progress);
    gl.enable(gl.BLEND);
    gl.blendColor(0,0,0,fade);
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
  }
  paint(active, frame);
  if (previous !== null) gl.disable(gl.BLEND);

  document.documentElement.style.setProperty('--bass', current[0].toFixed(3));
  canvas.dataset.energy = current[3].toFixed(3);
  canvas.dataset.pointerActive = String(frame.pointerWeight === 1);
  const mode = frame.mode;
  if (document.body.dataset.visualMode !== mode) {
    document.body.dataset.visualMode = mode;
    status.textContent = mode === 'reactive' ? 'Audio reactive' : mode === 'still' ? 'Still frame' : 'Ambient motion';
    status.title = mode === 'ambient' ? 'Move the pointer to guide the pattern.'
      : mode === 'still' ? 'Visuals are paused.' : 'Measured frequencies control the pattern.';
  }
}

function loop(now) {
  raf = 0;
  draw(now);
  if (!still && !document.hidden && renderer) raf = requestAnimationFrame(loop);
}

function start() {
  cancelAnimationFrame(raf);
  raf = 0;
  lastFrame = performance.now();
  draw(lastFrame, true);
  if (!still && !document.hidden && renderer) raf = requestAnimationFrame(loop);
}

function setStill(value) {
  still = value;
  syncControls();
  motion.setAttribute('aria-pressed', String(still));
  motion.textContent = still ? 'Resume visuals' : 'Pause visuals';
  start();
}

window.addEventListener('message', (event) => {
  if (event.origin !== window.location.origin || event.source !== window.parent || window.parent === window) return;
  const message = event.data;
  if (message?.channel === 'lowkal.analysis.v1' && message.type === 'spectrum') {
    signal = readSpectrum(message.data);
    bins = readWaterfallBins(message.data);
    receivedAt = performance.now();
  }
  if (message?.channel === 'lowkal.audio.v1' && message.type === 'state') {
    playing = Boolean(message.state?.isPlaying);
    const position = message.state?.currentTime;
    const jumped = Number.isFinite(position) && Math.abs(position - lastPosition) > 2;
    lastPosition = position;
    if (!playing || jumped || sourceKey !== message.state?.sourceKey) {
      sourceKey = message.state?.sourceKey;
      signal = readSpectrum(null);
      bins = null;
      historyBuffer.reset();
      current.fill(0);
    }
  }
});
for (const { name, id } of patterns) {
  choice.add(new Option(name, id));
  setting.add(new Option(name, id));
}
opener.addEventListener('click', () => viewer.showModal());
choice.addEventListener('change', () => choose(patternIndex(choice.value)));
setting.addEventListener('change', () => choose(patternIndex(setting.value)));
auto.addEventListener('click', () => choose(fixed < 0 ? active : -1));
document.getElementById('pattern-prev').addEventListener('click', () => choose(stepPattern(active, -1)));
document.getElementById('pattern-next').addEventListener('click', () => choose(stepPattern(active, 1)));
viewer.addEventListener('keydown', (event) => {
  if (event.target === choice || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    choose(stepPattern(active, event.key === 'ArrowLeft' ? -1 : 1));
  }
});
response.addEventListener('change', () => {
  saveFocus(window, response.value);
  historyBuffer.reset();
  current.fill(0);
  draw(performance.now(), true);
});
motion.addEventListener('click', () => setStill(!still));
intensity.addEventListener('input', () => draw(performance.now(), true));
window.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || !visualFrame(signal, { playing, age: performance.now() - receivedAt, still }).pointerWeight) return;
  pointer[0] = event.clientX / innerWidth;
  pointer[1] = 1 - event.clientY / innerHeight;
}, { passive: true });
reducedMotion.addEventListener('change', (event) => setStill(event.matches));
document.addEventListener('visibilitychange', start);
window.addEventListener('resize', resize, { passive: true });
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  cancelAnimationFrame(raf);
  renderer = null;
  previous = null;
  if (viewer.open) viewer.close();
  opener.hidden = true;
  document.body.dataset.renderer = 'fallback';
  delete document.body.dataset.visualMode;
  status.textContent = 'Static light field';
});
function initRenderer() {
  renderer = createRenderer();
  opener.hidden = !renderer;
  document.body.dataset.renderer = renderer ? 'webgl' : 'fallback';
  if (renderer) changePattern(active, false);
  else status.textContent = 'Static light field';
}
canvas.addEventListener('webglcontextrestored', () => {
  initRenderer();
  resize();
  start();
});
window.addEventListener('pagehide', () => { cancelAnimationFrame(raf); });
window.addEventListener('pageshow', start);
initRenderer();
// The inline player can receive the CMS catalog before this module executes.
if (window._appInstance?.activeMix) window.applyShaderMood?.(window._appInstance.activeMix);
resize();
setStill(still);
