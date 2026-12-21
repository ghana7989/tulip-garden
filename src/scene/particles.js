import * as THREE from 'three';

let dotTex;
export function dotTexture() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  dotTex = new THREE.CanvasTexture(c);
  return dotTex;
}

/** Drifting pollen / dust motes that follow the camera. */
export function createPollen(count = 450, size = 34) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * size;
    pos[i * 3 + 1] = 0.2 + Math.random() * 3.5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * size;
    seed[i] = Math.random() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.05, map: dotTexture(), color: '#fff3cf', transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const half = size / 2;

  points.tick = (dt, t, cam, wind) => {
    for (let i = 0; i < count; i++) {
      const s = seed[i];
      let x = pos[i * 3] + (0.25 * wind + Math.sin(t * 0.3 + s) * 0.12) * dt;
      let y = pos[i * 3 + 1] + Math.sin(t * 0.7 + s * 3) * 0.08 * dt;
      let z = pos[i * 3 + 2] + (0.09 * wind + Math.cos(t * 0.25 + s) * 0.12) * dt;
      if (x - cam.x > half) x -= size; else if (x - cam.x < -half) x += size;
      if (z - cam.z > half) z -= size; else if (z - cam.z < -half) z += size;
      if (y < 0.15) y = 3.6; else if (y > 3.8) y = 0.2;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return points;
}

/** Little puffs of petals when a tulip is clicked. */
export class PetalBursts {
  constructor(scene) {
    this.scene = scene;
    this.bursts = [];
  }

  spawn(center, color, count = 22) {
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos.set([center.x, center.y + 0.08, center.z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const sp = 0.3 + Math.random() * 0.6;
      vel.push(new THREE.Vector3(Math.cos(a) * sp, 0.5 + Math.random() * 0.9, Math.sin(a) * sp));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.06, map: dotTexture(), color: color.clone().lerp(new THREE.Color(1, 1, 1), 0.25),
      transparent: true, depthWrite: false, sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.bursts.push({ pts, vel, age: 0, life: 2.6 });
  }

  tick(dt, t) {
    for (let b = this.bursts.length - 1; b >= 0; b--) {
      const burst = this.bursts[b];
      burst.age += dt;
      const p = burst.pts.geometry.attributes.position;
      burst.vel.forEach((v, i) => {
        v.y -= 0.9 * dt;
        v.multiplyScalar(1 - 1.4 * dt);
        v.x += 0.25 * dt;
        p.setXYZ(i, p.getX(i) + v.x * dt + Math.sin(t * 3 + i) * 0.003, Math.max(p.getY(i) + v.y * dt, 0.02), p.getZ(i) + v.z * dt);
      });
      p.needsUpdate = true;
      burst.pts.material.opacity = 1 - Math.pow(burst.age / burst.life, 2);
      if (burst.age >= burst.life) {
        this.scene.remove(burst.pts);
        burst.pts.geometry.dispose();
        burst.pts.material.dispose();
        this.bursts.splice(b, 1);
      }
    }
  }
}
