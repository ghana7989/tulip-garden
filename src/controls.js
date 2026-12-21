import { EYE_HEIGHT } from './constants.js';

/** Gentle wandering camera: auto-drifts forward, drag to look, WASD to walk. */
export class WanderControls {
  constructor(camera, dom, settings) {
    this.camera = camera;
    this.dom = dom;
    this.settings = settings;
    this.yaw = this.targetYaw = 0;
    this.pitch = this.targetPitch = -0.14;
    this.keys = new Set();
    this.vel = { x: 0, z: 0 };
    this.idle = 0;
    this.onTap = null;
    this.onHover = null;
    this.enabled = false;
    camera.position.set(0, EYE_HEIGHT, 0);

    let down = null;
    dom.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0 };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!down) { this.onHover?.(e); return; }
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly;
      down.lx = e.clientX; down.ly = e.clientY;
      down.moved += Math.abs(dx) + Math.abs(dy);
      if (down.moved > 4 && this.enabled) {
        this.targetYaw -= dx * 0.0032;
        this.targetPitch = Math.min(Math.max(this.targetPitch - dy * 0.0032, -0.75), 0.35);
        this.idle = 0;
        dom.style.cursor = 'grabbing';
      }
    });
    const up = (e) => {
      if (down && down.moved <= 6 && this.enabled) this.onTap?.(e);
      down = null;
      dom.style.cursor = '';
    };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', () => { down = null; });

    const map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input, .lil-gui')) return;
      if (map[e.code]) { this.keys.add(map[e.code]); this.idle = 0; }
    });
    addEventListener('keyup', (e) => map[e.code] && this.keys.delete(map[e.code]));
    addEventListener('blur', () => this.keys.clear());
  }

  update(dt, t) {
    const k = this.keys;
    const fIn = (k.has('f') ? 1 : 0) - (k.has('b') ? 1 : 0);
    const sIn = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0);
    this.idle += dt;

    // when left alone for a while, meander slowly
    if (this.settings.autoWander && this.idle > 12) this.targetYaw += Math.sin(t * 0.04) * 0.03 * dt;
    // glide towards the target view so dragging feels smooth
    const look = 1 - Math.exp(-dt * 14);
    this.yaw += (this.targetYaw - this.yaw) * look;
    this.pitch += (this.targetPitch - this.pitch) * look;

    const auto = this.enabled && this.settings.autoWander ? this.settings.walkSpeed : 0;
    const forward = auto + fIn * 2.2;
    const strafe = sIn * 1.8;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const tx = -sy * forward + cy * strafe;
    const tz = -cy * forward - sy * strafe;
    const ease = 1 - Math.exp(-dt * 2.5);
    this.vel.x += (tx - this.vel.x) * ease;
    this.vel.z += (tz - this.vel.z) * ease;

    const c = this.camera;
    c.position.x += this.vel.x * dt;
    c.position.z += this.vel.z * dt;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    c.position.y = EYE_HEIGHT + Math.sin(t * 1.7) * 0.012 * Math.min(speed, 1.5) + Math.sin(t * 0.3) * 0.03;
    c.rotation.set(this.pitch, this.yaw, Math.sin(t * 0.21) * 0.006, 'YXZ');
  }
}
