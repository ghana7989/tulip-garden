import * as THREE from 'three';

const tmp = new THREE.Vector3();

/** Floating "I love you" notes in many languages, anchored to tulips in 3D. */
export class LoveNotes {
  constructor({ camera, layer, garden, audio, settings, personal, phrases }) {
    Object.assign(this, { camera, layer, garden, audio, settings, personal, phrases });
    this.notes = [];
    this.bag = [];
    this.enabled = false;
    this.timer = 6; // first one arrives soon after entering
    this.goldenCard = document.getElementById('golden-card');
  }

  nextPhrase() {
    if (!this.bag.length) {
      this.bag = this.phrases.map((_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.phrases[this.bag.pop()];
  }

  show(anchor, { size = 30, life = 7, rise = 0.7, phrase = this.nextPhrase(), withName } = {}) {
    const el = document.createElement('div');
    el.className = 'note';
    const t = document.createElement('div');
    t.className = 't';
    t.textContent = phrase.text;
    // RTL scripts need direction set so punctuation lands correctly
    if (/[\u0590-\u08ff]/.test(phrase.text)) t.dir = 'rtl';
    const l = document.createElement('div');
    l.className = 'l';
    const useName = withName ?? (this.personal.name && Math.random() < this.personal.nameChance);
    l.textContent = [phrase.lang, useName ? `for ${this.personal.name}` : ''].filter(Boolean).join('  ·  ');
    el.append(t, l);
    this.layer.appendChild(el);
    this.notes.push({ el, anchor: anchor.clone(), age: 0, life, rise, size });
  }

  randomNote() {
    const hit = this.garden.randomVisible(this.camera);
    if (!hit) return;
    this.garden.bloom(hit);
    this.show(hit.center.clone().add(new THREE.Vector3(0, 0.25, 0)));
    this.audio.sparkle();
  }

  noteFromTulip(hit) {
    this.show(hit.center.clone().add(new THREE.Vector3(0, 0.2, 0)), { size: 34, life: 6.5 });
  }

  /** A shower of phrases in front of the camera. */
  burst(count = 7) {
    const cam = this.camera;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        // spread across the view, alternating sides so they don't stack
        const side = (i % 2 ? 1 : -1) * (1.2 + Math.random() * 3.5);
        const p = cam.position.clone()
          .addScaledVector(fwd, 5 + Math.random() * 4)
          .addScaledVector(right, side);
        p.y = 1.3 + Math.random() * 1.6;
        this.show(p, { size: 26 + Math.random() * 10, life: 6 + Math.random() * 1.5, rise: 0.5 });
      }, i * 650);
    }
  }

  golden() {
    this.burst(6);
    const card = this.goldenCard;
    card.replaceChildren();
    for (const line of this.personal.golden.split('\n')) {
      const p = document.createElement('p');
      p.textContent = line;
      card.appendChild(p);
    }
    if (this.personal.signature) {
      const s = document.createElement('p');
      s.className = 'sig';
      s.textContent = this.personal.signature;
      card.appendChild(s);
    }
    card.classList.remove('hidden');
    clearTimeout(this._cardTimer);
    this._cardTimer = setTimeout(() => card.classList.add('hidden'), 9000);
    card.onclick = () => card.classList.add('hidden');
  }

  tick(dt) {
    if (this.enabled) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.randomNote();
        const [a, b] = this.settings.loveNoteEvery || [16, 40];
        this.timer = a + Math.random() * Math.max(b - a, 0);
      }
    }

    const w = innerWidth, h = innerHeight;
    const cam = this.camera;
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i];
      n.age += dt;
      const k = n.age / n.life;
      if (k >= 1) { n.el.remove(); this.notes.splice(i, 1); continue; }
      const alpha = k < 0.18 ? k / 0.18 : k > 0.68 ? 1 - (k - 0.68) / 0.32 : 1;
      const ease = 1 - Math.pow(1 - k, 2);
      tmp.copy(n.anchor);
      tmp.y += n.rise * ease;
      const dist = cam.position.distanceTo(tmp);
      tmp.project(cam);
      if (tmp.z > 1 || Math.abs(tmp.x) > 1.3) { n.el.style.opacity = 0; continue; }
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      const size = Math.min(Math.max((n.size * 6) / dist, 15), 56);
      n.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      n.el.style.fontSize = size.toFixed(1) + 'px';
      n.el.style.opacity = alpha.toFixed(3);
      n.el.style.filter = alpha > 0.98 ? 'none' : `blur(${((1 - alpha) * 5).toFixed(2)}px)`;
    }
  }
}
