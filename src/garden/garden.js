import * as THREE from 'three';
import { CHUNK_SIZE, VIEW_DISTANCE } from '../constants.js';
import { hash2, mulberry32, fbm, valueNoise, smoothstep } from '../utils/random.js';
import { createHeadGeometry, createGreenGeometry, createGrassGeometry, HEAD_CENTER_Y } from './tulipGeometry.js';
import { createHeadMaterial, createGreenMaterial, createGrassMaterial, createDepthMaterial } from './materials.js';

const BASE_ATTEMPTS = 440;              // per chunk at density 1 (~5 tulips/m²)
const MAX_DENSITY = 2;
const CAPACITY = Math.ceil(BASE_ATTEMPTS * MAX_DENSITY);
const GRASS_PER_CHUNK = 460;   // near chunks
const GRASS_FAR = 120;
const NEAR_RADIUS = 2.0;      // chunks around you that get full detail
const SHADOW_RADIUS = 1.2;    // chunks that cast shadows (the shadow pass is expensive)
const GOLD = { petal: new THREE.Color('#ffc21f'), tip: new THREE.Color('#fff1a8') };

const dummy = new THREE.Object3D();
const tmpM = new THREE.Matrix4();
const tmpS = new THREE.Matrix4();
const tmpV = new THREE.Vector3();
const tmpC = new THREE.Color();

function shareGeometry(base) {
  const g = new THREE.BufferGeometry();
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  g.setIndex(base.index);
  return g;
}

function makeGlintTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,250,220,1)');
  g.addColorStop(0.25, 'rgba(255,225,140,0.6)');
  g.addColorStop(1, 'rgba(255,200,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Garden {
  constructor(scene, settings) {
    this.scene = scene;
    this.settings = settings;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.headGeoHi = createHeadGeometry(4, 8);
    this.headGeoLo = createHeadGeometry(2, 4);
    this.shadows = settings.quality !== 'high';
    this.headDepth = createDepthMaterial(0.075, true);
    this.greenDepth = createDepthMaterial(0.075);
    this.greenGeo = createGreenGeometry();
    this.greenGeoLo = createGreenGeometry(true);
    this.grassGeo = createGrassGeometry();
    this.headMat = createHeadMaterial();
    this.greenMat = createGreenMaterial();
    this.grassMat = createGrassMaterial();

    this.chunks = new Map();
    this.pool = [];
    this.radius = Math.ceil(VIEW_DISTANCE / CHUNK_SIZE);
    this.centerKey = null;
    this.anims = [];

    this.glintMat = new THREE.SpriteMaterial({
      map: makeGlintTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
    });
    this.glintPool = [];
    this.activeGlints = [];

    this.setPalette();
  }

  setPalette() {
    const list = (this.settings.colors || []).filter((c) => c && Number(c.weight) > 0);
    const cols = list.length ? list : [{ petal: '#fbf8ef', tip: '#ffffff', weight: 1 }];
    const total = cols.reduce((a, c) => a + Number(c.weight), 0);
    let acc = 0;
    this.palette = cols.map((c) => {
      acc += Number(c.weight) / total;
      return { petal: new THREE.Color(c.petal), tip: new THREE.Color(c.tip || c.petal), cum: acc };
    });
  }

  pickWeighted(v) {
    for (const p of this.palette) if (v <= p.cum) return p;
    return this.palette[this.palette.length - 1];
  }

  pickColor(x, z, r) {
    const layout = this.settings.layout;
    if (layout === 'rows') {
      const band = Math.floor((z + valueNoise(x * 0.03, 3.3) * 2) / 1.8);
      const n = this.palette.length;
      return this.palette[((band % n) + n) % n];
    }
    if (layout === 'mixed') return this.pickWeighted(r);
    // drifts: low-frequency noise picks the colour, with a few strays mixed in
    if (r < 0.12) return this.pickWeighted(r / 0.12);
    const u = Math.min(Math.max((fbm(x * 0.07, z * 0.07, 99) - 0.28) / 0.44, 0), 0.9999);
    return this.pickWeighted(u);
  }

  createChunk() {
    const tip = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
    const glow = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
    const open = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
    const [hgHi, hgLo] = [this.headGeoHi, this.headGeoLo].map((base) => {
      const g = shareGeometry(base);
      g.setAttribute('aTip', tip);
      g.setAttribute('aGlow', glow);
      g.setAttribute('aOpen', open);
      return g;
    });
    const head = new THREE.InstancedMesh(hgLo, this.headMat, CAPACITY);
    head.customDepthMaterial = this.headDepth;
    const green = new THREE.InstancedMesh(this.greenGeo, this.greenMat, CAPACITY);
    green.customDepthMaterial = this.greenDepth;
    const grass = new THREE.InstancedMesh(this.grassGeo, this.grassMat, GRASS_PER_CHUNK);
    for (const m of [head, green, grass]) {
      m.setColorAt(0, tmpC.set(1, 1, 1));
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), CHUNK_SIZE * 0.78);
      m.receiveShadow = this.shadows;
    }
    return {
      head, green, grass, tip, glow, open, hgHi, hgLo,
      centers: new Float32Array(CAPACITY * 3),
      scales: new Float32Array(CAPACITY),
      golden: new Uint8Array(CAPACITY),
      glints: [],
      count: 0, cx: 0, cz: 0, key: '',
    };
  }

  fill(chunk) {
    const { cx, cz, head, green, grass, tip, glow, open, centers, scales, golden } = chunk;
    const s = this.settings;
    const ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE;
    const rng = mulberry32(hash2(cx, cz, 1337));
    const attempts = Math.min(Math.round(BASE_ATTEMPTS * Math.min(Math.max(s.density, 0.1), MAX_DENSITY)), CAPACITY);
    const rows = s.layout === 'rows';
    let n = 0;

    for (let i = 0; i < attempts; i++) {
      const x = ox + rng() * CHUNK_SIZE, z = oz + rng() * CHUNK_SIZE;
      const r1 = rng(), r2 = rng(), r3 = rng(), r4 = rng(), r5 = rng(), r6 = rng(), r7 = rng(), r8 = rng(), r9 = rng();

      if (rows) {
        // leave a little furrow between stripes
        const f = (((z + valueNoise(x * 0.03, 3.3) * 2) / 1.8) % 1 + 1) % 1;
        if (f < 0.2) continue;
      } else {
        const field = fbm(x * 0.045, z * 0.045, 11);
        if (r1 > 0.18 + 0.82 * smoothstep(0.3, 0.5, field)) continue; // soft clearings
      }

      const scale = 0.45 + r2 * 0.22;
      dummy.position.set(x, 0, z);
      dummy.rotation.set((r3 - 0.5) * 0.18, r4 * Math.PI * 2, (r5 - 0.5) * 0.18);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      head.setMatrixAt(n, dummy.matrix);
      green.setMatrixAt(n, dummy.matrix);

      const isGold = r6 < s.goldenChance;
      const entry = isGold ? GOLD : this.pickColor(x, z, r7);
      tmpC.copy(entry.petal).offsetHSL(0, 0, (r8 - 0.5) * 0.05);
      head.setColorAt(n, tmpC);
      tip.setXYZ(n, entry.tip.r, entry.tip.g, entry.tip.b);
      glow.setX(n, isGold ? 1 : 0);
      open.setX(n, r9 * r9 * r9 * 0.6); // most tulips closed cups, a few opening up
      golden[n] = isGold ? 1 : 0;

      tmpC.setHSL(0.25 + (r8 - 0.5) * 0.04, 0.42, 0.2 + r3 * 0.05);
      green.setColorAt(n, tmpC);

      tmpV.set(0, HEAD_CENTER_Y, 0).applyMatrix4(dummy.matrix);
      centers[n * 3] = tmpV.x; centers[n * 3 + 1] = tmpV.y; centers[n * 3 + 2] = tmpV.z;
      scales[n] = scale;
      if (isGold) this.addGlint(chunk, tmpV);
      n++;
    }
    chunk.count = head.count = green.count = n;

    // grass tufts
    const grng = mulberry32(hash2(cx, cz, 4242));
    for (let i = 0; i < GRASS_PER_CHUNK; i++) {
      dummy.position.set(ox + grng() * CHUNK_SIZE, 0, oz + grng() * CHUNK_SIZE);
      dummy.rotation.set(0, grng() * Math.PI * 2, 0);
      dummy.scale.set(0.7 + grng() * 0.9, 0.6 + grng() * 1.1, 0.7 + grng() * 0.9);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
      const dry = grng() < 0.12;
      tmpC.setHSL(dry ? 0.13 + grng() * 0.04 : 0.2 + grng() * 0.07, dry ? 0.35 : 0.5, dry ? 0.3 : 0.17 + grng() * 0.1);
      grass.setColorAt(i, tmpC);
    }

    for (const m of [head, green, grass]) {
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      m.boundingSphere.center.set(ox + CHUNK_SIZE / 2, 0.4, oz + CHUNK_SIZE / 2);
    }
    tip.needsUpdate = true;
    glow.needsUpdate = true;
    open.needsUpdate = true;
  }

  /** Full-detail heads, dense grass and shadow casting only near the camera. */
  setLOD(c, ccx, ccz) {
    const dist = Math.hypot(c.cx - ccx, c.cz - ccz);
    const near = dist <= NEAR_RADIUS;
    c.head.geometry = near ? c.hgHi : c.hgLo;
    c.green.geometry = near ? this.greenGeo : this.greenGeoLo;
    c.head.castShadow = c.green.castShadow = dist <= SHADOW_RADIUS && this.shadows;
    c.grass.count = near ? GRASS_PER_CHUNK : GRASS_FAR;
  }

  addGlint(chunk, pos) {
    const sp = this.glintPool.pop() || new THREE.Sprite(this.glintMat);
    sp.position.copy(pos).y += 0.08;
    sp.userData.phase = Math.random() * 10;
    this.group.add(sp);
    chunk.glints.push(sp);
    this.activeGlints.push(sp);
  }

  releaseChunk(chunk) {
    this.group.remove(chunk.head, chunk.green, chunk.grass);
    this.clearGlints(chunk);
    this.pool.push(chunk);
  }

  clearGlints(chunk) {
    for (const sp of chunk.glints) {
      this.group.remove(sp);
      this.glintPool.push(sp);
      const i = this.activeGlints.indexOf(sp);
      if (i >= 0) this.activeGlints.splice(i, 1);
    }
    chunk.glints.length = 0;
  }

  update(camPos, force = false) {
    const cx = Math.floor(camPos.x / CHUNK_SIZE), cz = Math.floor(camPos.z / CHUNK_SIZE);
    const key = cx + ',' + cz;
    if (key === this.centerKey && !force) return;
    this.centerKey = key;
    this.cc = [cx, cz];

    const R = this.radius;
    const needed = new Map();
    for (let dx = -R; dx <= R; dx++)
      for (let dz = -R; dz <= R; dz++)
        if (dx * dx + dz * dz <= (R + 0.5) * (R + 0.5)) needed.set(cx + dx + ',' + (cz + dz), [cx + dx, cz + dz]);

    for (const [k, c] of this.chunks) {
      if (!needed.has(k)) { this.releaseChunk(c); this.chunks.delete(k); }
    }
    // build missing (or, on rebuild, refresh existing) tiles nearest-first, a few per frame
    const todo = [];
    for (const [k, [x, z]] of needed) {
      if (force || !this.chunks.has(k)) todo.push({ k, x, z, d: (x - cx) ** 2 + (z - cz) ** 2 });
    }
    todo.sort((p, q) => p.d - q.d);
    this.queue = todo;
    for (const c of this.chunks.values()) this.setLOD(c, cx, cz);
  }

  processQueue(budget = 2) {
    let n = 0;
    while (this.queue?.length && n < budget) {
      const { k, x, z } = this.queue.shift();
      let c = this.chunks.get(k);
      if (!c) {
        c = this.pool.pop() || this.createChunk();
        c.cx = x; c.cz = z; c.key = k;
        this.group.add(c.head, c.green, c.grass);
        this.chunks.set(k, c);
      } else {
        this.clearGlints(c);
      }
      this.fill(c);
      this.setLOD(c, this.cc[0], this.cc[1]);
      n++;
    }
  }

  /** Regenerate everything (after colour / layout / density changes). */
  rebuild() {
    this.setPalette();
    this.anims.length = 0;
    this.update({ x: 0, z: 0, ...this._lastCam }, true);
  }

  tick(dt, time, camPos) {
    this._lastCam = { x: camPos.x, z: camPos.z };
    this.update(camPos);
    this.processQueue(1);

    for (const sp of this.activeGlints) {
      const p = sp.userData.phase + time;
      const s = 0.32 + Math.sin(p * 2.2) * 0.08 + Math.sin(p * 5.3) * 0.04;
      sp.scale.set(s, s, 1);
    }

    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      a.t += dt / 1.5;
      const { chunk } = a;
      if (chunk.key !== a.key) { this.anims.splice(i, 1); continue; }
      const t = Math.min(a.t, 1);
      const f = 1 + 0.3 * Math.sin(Math.PI * t) * (1 - 0.4 * t);
      tmpM.copy(a.base).multiply(tmpS.makeScale(f, f, f));
      chunk.head.setMatrixAt(a.index, tmpM);
      chunk.green.setMatrixAt(a.index, tmpM);
      chunk.glow.setX(a.index, chunk.golden[a.index] ? 1 : 0.6 * Math.sin(Math.PI * t));
      chunk.head.instanceMatrix.needsUpdate = true;
      chunk.green.instanceMatrix.needsUpdate = true;
      chunk.glow.needsUpdate = true;
      if (a.t >= 1) this.anims.splice(i, 1);
    }
  }

  /** Find the tulip head closest along a ray. */
  pick(ray, maxDist = 24) {
    let best = null, bestT = Infinity;
    const o = ray.origin, d = ray.direction;
    for (const c of this.chunks.values()) {
      const bx = c.cx * CHUNK_SIZE + CHUNK_SIZE / 2 - o.x, bz = c.cz * CHUNK_SIZE + CHUNK_SIZE / 2 - o.z;
      if (bx * bx + bz * bz > (maxDist + CHUNK_SIZE) ** 2) continue;
      for (let i = 0; i < c.count; i++) {
        const vx = c.centers[i * 3] - o.x, vy = c.centers[i * 3 + 1] - o.y, vz = c.centers[i * 3 + 2] - o.z;
        const t = vx * d.x + vy * d.y + vz * d.z;
        if (t < 0.3 || t > maxDist || t > bestT) continue;
        const distSq = vx * vx + vy * vy + vz * vz - t * t;
        const r = 0.1 + 0.006 * t; // a little more forgiving far away
        if (distSq < r * r) { bestT = t; best = { chunk: c, index: i }; }
      }
    }
    return best && this.describe(best.chunk, best.index);
  }

  describe(chunk, index) {
    const center = new THREE.Vector3().fromArray(chunk.centers, index * 3);
    const color = new THREE.Color();
    chunk.head.getColorAt(index, color);
    return { chunk, index, center, color, golden: !!chunk.golden[index] };
  }

  /** A random tulip comfortably in front of the camera. */
  randomVisible(camera) {
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    fwd.y = 0; fwd.normalize();
    const list = [...this.chunks.values()];
    const cp = camera.position;
    for (let k = 0; k < 120; k++) {
      const c = list[(Math.random() * list.length) | 0];
      if (!c.count) continue;
      const i = (Math.random() * c.count) | 0;
      const dx = c.centers[i * 3] - cp.x, dz = c.centers[i * 3 + 2] - cp.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.5 || dist > 13) continue;
      if ((dx * fwd.x + dz * fwd.z) / dist < 0.85) continue;
      return this.describe(c, i);
    }
    return null;
  }

  bloom(hit) {
    if (this.anims.some((a) => a.chunk === hit.chunk && a.index === hit.index)) return;
    const base = new THREE.Matrix4();
    hit.chunk.head.getMatrixAt(hit.index, base);
    this.anims.push({ chunk: hit.chunk, key: hit.chunk.key, index: hit.index, base, t: 0 });
  }
}
