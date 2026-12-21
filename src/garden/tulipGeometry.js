import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Unit space: ground at y=0, flower head ~y 0.9–1.15.
export const STEM_TOP = 0.9;
export const HEAD_CENTER_Y = 1.0;

// Radius of the cup at height v (0 = base, 1 = petal tip).
function profile(v, open) {
  return 0.02 + 0.072 * Math.sin(Math.PI * Math.min(v * 0.8, 1)) + open * Math.pow(Math.max(v - 0.66, 0), 2) * 1.3;
}

function makePetal({ height, radiusScale, open, rot, segU, segV, seed }) {
  const g = new THREE.PlaneGeometry(1, 1, segU, segV);
  const p = g.attributes.position;
  const t = new Float32Array(p.count);
  const uu = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i);
    const v = p.getY(i) + 0.5;
    // rounded petal tip with a tiny point, cupped cross-section
    let R = profile(v, open) * radiusScale;
    R -= Math.abs(u) * Math.abs(u) * 0.018 * v;                 // edges curl inward slightly
    R += Math.sin(v * 9 + seed) * 0.0015;                        // organic wobble
    const shape = Math.pow(Math.sin(Math.PI * (0.07 + 0.93 * Math.min(v, 0.985))), 0.42) * (1 - 0.18 * Math.pow(v, 6));
    const a = u * 2 * 1.2 * shape + rot;
    const y = STEM_TOP + v * height - Math.pow(Math.abs(u) * 2, 2) * 0.012 * v; // tip edges dip
    p.setXYZ(i, R * Math.sin(a), y, R * Math.cos(a));
    t[i] = v;
    uu[i] = u;
  }
  g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  g.setAttribute('aU', new THREE.BufferAttribute(uu, 1));
  g.computeVertexNormals();
  return g;
}

/** detail: [segU, segV] — high for nearby tulips, low for distant ones. */
export function createHeadGeometry(segU = 5, segV = 9) {
  const parts = [];
  for (let k = 0; k < 3; k++) {
    const r = (k * Math.PI * 2) / 3;
    parts.push(makePetal({ height: 0.235, radiusScale: 0.9, open: 0.08, rot: r, segU, segV, seed: k }));
    parts.push(makePetal({ height: 0.252, radiusScale: 1.0, open: 0.4, rot: r + Math.PI / 3 + 0.05, segU, segV, seed: k + 3 }));
  }
  return mergeGeometries(parts);
}

function withAttrs(g, leaf, uFn) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n).fill(leaf);
  const u = new Float32Array(n);
  for (let i = 0; i < n; i++) u[i] = uFn ? uFn(i) : 0;
  g.setAttribute('aLeaf', new THREE.BufferAttribute(a, 1));
  g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
  return g;
}

function makeLeaf(len, width, rot, lean, twist, segU = 4, segV = 12) {
  const g = new THREE.PlaneGeometry(1, 1, segU, segV);
  const p = g.attributes.position;
  const m = new THREE.Matrix4().makeRotationY(rot);
  const v3 = new THREE.Vector3();
  const us = [];
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i);
    const v = p.getY(i) + 0.5;
    us.push(u);
    // broad lanceolate tulip leaf, clasping the stem at the base
    const w = width * Math.pow(Math.sin(Math.PI * Math.min(0.12 + v * 0.88, 1)), 0.62) * (1 - 0.15 * v);
    let x = u * w;
    const fold = Math.pow(Math.abs(u) * 2, 1.6) * w * 0.35;       // channelled (U-shaped) cross-section
    const curve = v * v * lean;
    const y = v * len * (1 - 0.3 * curve) + fold * 0.2;
    let out = curve * len * 0.85 + 0.014 - fold + Math.sin(v * 7 + rot) * 0.004;
    // gentle twist towards the tip
    const tw = twist * v * v;
    const xr = x * Math.cos(tw) - out * Math.sin(tw) * 0.2;
    out = out + x * Math.sin(tw) * 0.3;
    x = xr;
    v3.set(x, y, out).applyMatrix4(m);
    p.setXYZ(i, v3.x, v3.y, v3.z);
  }
  g.computeVertexNormals();
  return withAttrs(g, 1, (i) => us[i]);
}

export function createGreenGeometry(lo = false) {
  if (lo) {
    const stem = new THREE.CylinderGeometry(0.012, 0.016, STEM_TOP + 0.02, 4, 2, true);
    stem.translate(0, (STEM_TOP + 0.02) / 2, 0);
    return mergeGeometries([
      withAttrs(stem, 0),
      makeLeaf(0.6, 0.12, 0, 0.5, 0.5, 2, 4),
      makeLeaf(0.48, 0.1, Math.PI * 0.92, 0.65, -0.6, 2, 4),
    ]);
  }
  const stem = new THREE.CylinderGeometry(0.0105, 0.016, STEM_TOP + 0.02, 7, 6, true);
  stem.translate(0, (STEM_TOP + 0.02) / 2, 0);
  // receptacle where the petals attach
  const knob = new THREE.SphereGeometry(0.022, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6);
  knob.rotateX(Math.PI);
  knob.translate(0, STEM_TOP + 0.018, 0);
  knob.deleteAttribute('uv');
  knob.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(knob.attributes.position.count * 2), 2));
  return mergeGeometries([
    withAttrs(stem, 0),
    withAttrs(knob, 0),
    makeLeaf(0.6, 0.12, 0, 0.5, 0.5),
    makeLeaf(0.48, 0.1, Math.PI * 0.92, 0.65, -0.6),
  ]);
}

export function createGrassGeometry() {
  const parts = [];
  const blades = 9;
  for (let b = 0; b < blades; b++) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 4);
    const p = g.attributes.position;
    const h = 0.14 + ((b * 37) % 11) / 11 * 0.2;
    const w = 0.012 + ((b * 7) % 3) * 0.004;
    const lean = 0.04 + ((b * 13) % 7) / 7 * 0.12;
    const rot = (b / blades) * Math.PI * 2 + b * 0.7;
    const m = new THREE.Matrix4().makeRotationY(rot);
    const off = new THREE.Vector3(((b * 29) % 7) / 7 * 0.1 - 0.05, 0, ((b * 17) % 7) / 7 * 0.1 - 0.05);
    const v3 = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i) + 0.5;
      v3.set(u * w * Math.pow(1 - v, 0.7), v * h, v * v * lean).applyMatrix4(m).add(off);
      p.setXYZ(i, v3.x, v3.y, v3.z);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometries(parts);
}
