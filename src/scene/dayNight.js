import * as THREE from 'three';
import { SUN_DIR, MOON_DIR } from '../constants.js';
import { nightUniform, lightUniforms } from '../garden/materials.js';

// All palette colours in sRGB hex; blended in sRGB so sky and fog always match.
const DAY = {
  top: '#4f8fd6', mid: '#9cc3e6', horizon: '#f3d9bf',
  hemiSky: '#dde8ff', hemiGround: '#5d6b34', hemiI: 1.5,
  key: '#ffe0b5', keyI: 2.4,
  mote: '#fff3cf', moteSize: 0.05,
};
const NIGHT = {
  top: '#060b1f', mid: '#121d3d', horizon: '#24305a',
  hemiSky: '#5a6ca8', hemiGround: '#1a2230', hemiI: 0.45,
  key: '#a9bcff', keyI: 0.75,
  mote: '#d8ff7a', moteSize: 0.11,
};

const srgb = (hex) => { const o = { r: 0, g: 0, b: 0 }; new THREE.Color(hex).getRGB(o, THREE.SRGBColorSpace); return o; };
const lerpS = (a, b, t) => { const x = srgb(a), y = srgb(b); return { r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t }; };
const lerpC = (a, b, t, target) => { const c = lerpS(a, b, t); return target.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace); };

export class DayNight {
  constructor({ scene, sky, lights, pollen, audio, bloom }) {
    Object.assign(this, { scene, sky, lights, pollen, audio, bloom });
    this.lightDir = new THREE.Vector3().copy(SUN_DIR);
    this._c = new THREE.Color();
    this.mix = 0;
    this.target = 0;
    this.apply();
  }

  set(night, instant = false) {
    this.target = night ? 1 : 0;
    if (instant) this.mix = this.target;
    document.body.classList.toggle('night', night);
    this.audio.setNight?.(night);
    this.apply();
  }

  get night() { return this.target === 1; }

  tick(dt, time) {
    if (this.mix !== this.target) {
      const step = dt / 3.5; // ~3.5 s dusk / dawn
      this.mix = this.target > this.mix ? Math.min(this.mix + step, 1) : Math.max(this.mix - step, 0);
      this.apply();
    }
    if (this.mix > 0) {
      // fireflies gently pulse
      this.pollen.material.opacity = 0.85 - this.mix * (0.35 + Math.sin(time * 2.2) * 0.2);
    }
  }

  apply() {
    const t = this.mix * this.mix * (3 - 2 * this.mix);
    const u = this.sky.material.uniforms;
    for (const [key, uni] of [['top', u.uTop], ['mid', u.uMid], ['horizon', u.uHorizon]]) {
      const c = lerpC(DAY[key], NIGHT[key], t, this._c); // linear
      uni.value.set(c.r, c.g, c.b);
    }
    u.uNight.value = t;
    lerpC(DAY.horizon, NIGHT.horizon, t, this.scene.fog.color);

    const { hemi, sun } = this.lights;
    lerpC(DAY.hemiSky, NIGHT.hemiSky, t, hemi.color);
    lerpC(DAY.hemiGround, NIGHT.hemiGround, t, hemi.groundColor);
    hemi.intensity = DAY.hemiI + (NIGHT.hemiI - DAY.hemiI) * t;
    lerpC(DAY.key, NIGHT.key, t, sun.color);
    sun.intensity = DAY.keyI + (NIGHT.keyI - DAY.keyI) * t;
    this.lightDir.copy(SUN_DIR).lerp(MOON_DIR, t).normalize();
    lightUniforms.uSunAmount.value = 1 - 0.8 * t;
    if (this.bloom) this.bloom.strength = 0.22 + 0.45 * t;

    lerpC(DAY.mote, NIGHT.mote, t, this.pollen.material.color);
    this.pollen.material.size = DAY.moteSize + (NIGHT.moteSize - DAY.moteSize) * t;
    nightUniform.value = t;

    const bg = lerpS(DAY.horizon, NIGHT.horizon, t);
    document.documentElement.style.background = `rgb(${bg.r * 255 | 0},${bg.g * 255 | 0},${bg.b * 255 | 0})`;
  }
}
