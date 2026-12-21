import * as THREE from 'three';
import './style.css';
import { VIEW_DISTANCE } from './constants.js';
import { loadSettings, saveSettings } from './settings.js';
import { personal, phrases } from './personal.js';
import { createSky } from './scene/sky.js';
import { createLights } from './scene/lights.js';
import { createGround } from './scene/ground.js';
import { createPollen, PetalBursts } from './scene/particles.js';
import { DayNight } from './scene/dayNight.js';
import { Garden } from './garden/garden.js';
import { windUniforms, lightUniforms } from './garden/materials.js';
import { WanderControls } from './controls.js';
import { AmbientMusic } from './audio/ambient.js';
import { LoveNotes } from './easterEggs/loveNotes.js';
import { createSettingsPanel } from './ui/settingsPanel.js';

const settings = loadSettings();
const ultra = settings.quality !== 'high';
document.title = personal.pageTitle;

// ---------- renderer / scene ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// resolution adapts at runtime to keep the frame rate smooth (see loop)
const maxRatio = Math.min(devicePixelRatio, ultra ? 1.5 : 1.25);
const minRatio = Math.min(0.6, maxRatio);
let pixelRatio = Math.min(maxRatio, 1.2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = ultra;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#f4dcc4', 12, VIEW_DISTANCE - 4);
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.05, 800);

const sky = createSky();
scene.add(sky);
const lights = createLights(scene);
const { sun } = lights;
if (ultra) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 140 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.015;
  sun.shadow.radius = 3;
}
scene.add(sun.target);

const ground = createGround();
scene.add(ground);
const pollen = createPollen();
scene.add(pollen);
const bursts = new PetalBursts(scene);
const garden = new Garden(scene, settings);
garden.update({ x: 0, z: 0 });
garden.processQueue(Infinity);
windUniforms.uWind.value = settings.wind;

// ---------- systems ----------
const controls = new WanderControls(camera, canvas, settings);
const audio = new AmbientMusic();
const dayNight = new DayNight({ scene, sky, lights, pollen, audio });
dayNight.set(!!settings.night, true);
const notes = new LoveNotes({
  camera, layer: document.getElementById('notes'), garden, audio, settings, personal, phrases,
});

// ---------- interaction ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pickAt(e, maxDist = 24) {
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return garden.pick(raycaster.ray, maxDist);
}
controls.onTap = (e) => {
  const hit = pickAt(e);
  if (!hit) return;
  garden.bloom(hit);
  bursts.spawn(hit.center, hit.color, hit.golden ? 40 : 22);
  if (hit.golden) { notes.golden(); audio.sparkle(true); }
  else { notes.noteFromTulip(hit); audio.sparkle(); }
};
let lastHover = 0;
controls.onHover = (e) => {
  const now = performance.now();
  if (now - lastHover < 120 || !controls.enabled) return;
  lastHover = now;
  canvas.style.cursor = pickAt(e, 14) ? 'pointer' : '';
};

// ---------- toolbar + panel ----------
const $ = (id) => document.getElementById(id);
const btn = { sound: $('btn-sound'), night: $('btn-night'), walk: $('btn-walk'), garden: $('btn-settings'), help: $('btn-help'), full: $('btn-fullscreen') };

// ---------- full screen ----------
const root = document.documentElement;
const canFullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen);
const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function enterFullscreen() {
  if (!canFullscreen || isFullscreen()) return;
  const p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
  p?.catch?.(() => {});
}
function exitFullscreen() {
  if (!isFullscreen()) return;
  const p = (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  p?.catch?.(() => {});
}
// The button/F key toggle full screen now and remember it as the default for next visit.
function setFullscreen(on) {
  settings.fullscreen = on;
  saveSettings(settings);
  on ? enterFullscreen() : exitFullscreen();
}
function syncFullscreenButton() {
  const on = isFullscreen();
  btn.full.classList.toggle('active', on);
  btn.full.querySelector('span').textContent = on ? 'Exit full screen' : 'Full screen';
}
if (!canFullscreen) btn.full.hidden = true; // e.g. iPhone Safari
document.addEventListener('fullscreenchange', syncFullscreenButton);
document.addEventListener('webkitfullscreenchange', syncFullscreenButton);
btn.full.addEventListener('click', () => setFullscreen(!isFullscreen()));

function setNight(on) {
  settings.night = on;
  dayNight.set(on);
  btn.night.classList.toggle('active', on);
  btn.night.querySelector('span').textContent = on ? 'Day' : 'Night';
  saveSettings(settings);
}
function setWander(on) {
  settings.autoWander = on;
  btn.walk.classList.toggle('active', on);
  saveSettings(settings);
}
function toggleMute() {
  audio.setMuted(!audio.muted);
  btn.sound.classList.toggle('muted', audio.muted);
  btn.sound.querySelector('span').textContent = audio.muted ? 'Muted' : 'Sound';
}

const panel = createSettingsPanel(settings, {
  onRebuild: () => garden.rebuild(),
  onWind: (v) => (windUniforms.uWind.value = v),
  onVolume: (v) => audio.setVolume(v),
  onNight: (v) => setNight(v),
  onWander: (v) => setWander(v),
  onQuality: () => location.reload(),
  onFullscreen: canFullscreen ? (v) => setFullscreen(v) : null,
});
btn.night.classList.toggle('active', !!settings.night);
btn.night.querySelector('span').textContent = settings.night ? 'Day' : 'Night';
btn.walk.classList.toggle('active', !!settings.autoWander);

btn.sound.addEventListener('click', toggleMute);
btn.night.addEventListener('click', () => setNight(!settings.night));
btn.walk.addEventListener('click', () => setWander(!settings.autoWander));
btn.garden.addEventListener('click', () => btn.garden.classList.toggle('active', panel.toggle()));
btn.help.addEventListener('click', () => $('help').classList.toggle('hidden'));
$('help').addEventListener('click', () => $('help').classList.add('hidden'));

const intro = $('intro');
$('intro-title').textContent = personal.title;
$('intro-sub').textContent = personal.subtitle;
function enter() {
  if (controls.enabled) return;
  intro.classList.add('gone');
  if (settings.fullscreen) enterFullscreen(); // needs the click/key press that got us here
  controls.enabled = true;
  notes.enabled = true;
  audio.start(settings.volume);
  document.body.classList.add('entered');
  setTimeout(() => $('hint').classList.add('faded'), 10000);
}
intro.addEventListener('click', enter);

let typed = '';
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, .lil-gui')) return;
  if (!controls.enabled) { if (e.code === 'Enter' || e.code === 'Space') enter(); return; }
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyF' && canFullscreen) setFullscreen(!isFullscreen());
  if (e.code === 'KeyN') setNight(!settings.night);
  if (e.code === 'KeyG') btn.garden.classList.toggle('active', panel.toggle());
  if (e.code === 'Space') { e.preventDefault(); setWander(!settings.autoWander); }
  if (e.code === 'Slash' || e.key === '?') $('help').classList.toggle('hidden');
  typed = (typed + e.key.toLowerCase()).slice(-4);
  if (typed === 'love') { notes.burst(8); audio.sparkle(true); typed = ''; }
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- resolution calibration ----------
// Every resolution change reallocates the screen buffers (a visible hitch), so we
// only ever step *down*: quickly during the first seconds until frames are clean,
// then afterwards only if the machine is clearly struggling for a while.
let refreshMs = 1000 / 60, frames = 0, slow = 0, windowFrames = 0, cleanWindows = 0, calibrated = false;
function adaptResolution(ms) {
  frames++;
  if (frames > 10 && frames < 90) refreshMs = Math.min(refreshMs, Math.max(ms, 4)); // learn display refresh
  if (frames < 90) return;
  windowFrames++;
  if (ms > refreshMs * 1.6) slow++;
  if (windowFrames < (calibrated ? 180 : 60)) return;
  const missed = slow / windowFrames;
  slow = 0; windowFrames = 0;
  if (!calibrated) {
    if (missed > 0.03 && pixelRatio > minRatio) { setRatio(pixelRatio - 0.15); cleanWindows = 0; }
    else if (++cleanWindows >= 3) calibrated = true;
  } else if (missed > 0.15 && pixelRatio > minRatio) {
    setRatio(pixelRatio - 0.1);
  }
}
function setRatio(r) {
  pixelRatio = Math.max(minRatio, +r.toFixed(2));
  renderer.setPixelRatio(pixelRatio);
}

// ---------- loop ----------
const fwd = new THREE.Vector3();
let time = 0;
let last = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const ms = now - last;
  const dt = Math.min(ms / 1000, 0.05);
  last = now;
  if (controls.enabled && !document.hidden && !window.__garden?.lock) adaptResolution(ms);
  time += dt;
  windUniforms.uTime.value = time;

  controls.update(dt, time);
  garden.tick(dt, time, camera.position);
  dayNight.tick(dt, time);
  sky.position.copy(camera.position);
  ground.position.set(camera.position.x, 0, camera.position.z);
  pollen.tick(dt, time, camera.position, settings.wind);
  bursts.tick(dt, time);
  notes.tick(dt);

  // shadow box follows the area in front of you (snapped to texels to avoid shimmering)
  camera.getWorldDirection(fwd);
  const texel = 24 / 2048;
  const sx = Math.round((camera.position.x + fwd.x * 6) / texel) * texel;
  const sz = Math.round((camera.position.z + fwd.z * 6) / texel) * texel;
  sun.target.position.set(sx, 0, sz);
  sun.position.set(sx, 0, sz).addScaledVector(dayNight.lightDir, 70);
  lightUniforms.uLightView.value.copy(dayNight.lightDir).transformDirection(camera.matrixWorldInverse);

  renderer.render(scene, camera);
});

window.__garden = { garden, camera, notes, settings, dayNight, dbg: { renderer, sun, scene, ground, pollen }, info: () => ({ programs: renderer.info.programs.length, ratio: pixelRatio, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }) }; // handy for tinkering in devtools
