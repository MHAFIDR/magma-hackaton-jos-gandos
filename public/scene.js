// Panggung animasi 2D (Three.js, kamera ortografis) untuk Skenario Simulasi Latihan.
// Tokoh berupa potongan kertas (kepala, badan, lengan, kaki terpisah) yang digerakkan
// lewat sendi. Dua keadaan:
//   situation(key)        : animasi pembuka saat soal tampil.
//   outcome(anim, score)  : lanjutan dari posisi terakhir tokoh di latar yang sama.
// Semua isi adegan adalah rekaan latihan, bukan gambaran data resmi MAGMA.

import * as THREE from '/three/three.module.js';

const HW = 8;            // setengah lebar dunia yang selalu terlihat (rasio 4:3)
const HH = 6;
const CY = 0.8;          // titik tengah vertikal kamera
const FLOOR = -3;
const DESK_TOP = FLOOR + 1.9;
const GRAVITY = 16;
const LAHAR = 0x6f4f33;
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Pembantu gambar ----------

function material(color, opacity = 1) {
  const transparent = opacity < 1;
  const m = new THREE.MeshBasicMaterial({
    color, side: THREE.DoubleSide, transparent, opacity, depthWrite: !transparent,
  });
  m.userData.max = opacity > 0 ? opacity : 1;
  return m;
}

function mesh(geo, color, x = 0, y = 0, z = 0, opacity = 1) {
  const m = new THREE.Mesh(geo, material(color, opacity));
  m.position.set(x, y, z);
  return m;
}

const box = (w, h, color, x, y, z, op) => mesh(new THREE.PlaneGeometry(w, h), color, x, y, z, op);
const rect = (x0, y0, x1, y1, color, z = 0, op = 1) => box(x1 - x0, y1 - y0, color, (x0 + x1) / 2, (y0 + y1) / 2, z, op);
const disc = (r, color, x = 0, y = 0, z = 0, op = 1, seg = 28) => mesh(new THREE.CircleGeometry(r, seg), color, x, y, z, op);

function poly(points, color, z = 0, op = 1) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return mesh(new THREE.ShapeGeometry(shape), color, 0, 0, z, op);
}

function rrect(w, h, r, color, x = 0, y = 0, z = 0, op = 1) {
  const s = new THREE.Shape();
  const a = -w / 2;
  const b = -h / 2;
  s.moveTo(a + r, b);
  s.lineTo(a + w - r, b);
  s.quadraticCurveTo(a + w, b, a + w, b + r);
  s.lineTo(a + w, b + h - r);
  s.quadraticCurveTo(a + w, b + h, a + w - r, b + h);
  s.lineTo(a + r, b + h);
  s.quadraticCurveTo(a, b + h, a, b + h - r);
  s.lineTo(a, b + r);
  s.quadraticCurveTo(a, b, a + r, b);
  return mesh(new THREE.ShapeGeometry(s, 5), color, x, y, z, op);
}

function segment(x0, y0, x1, y1, width, color, z = 0, op = 1) {
  const m = box(Math.hypot(x1 - x0, y1 - y0), width, color, (x0 + x1) / 2, (y0 + y1) / 2, z, op);
  m.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  return m;
}

function polyline(points, width, color, z, op = 1) {
  const g = new THREE.Group();
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    g.add(segment(x0, y0, x1, y1, width, color, z, op));
  }
  return g;
}

function dashed(x, y0, y1, color, z, op = 1) {
  const g = new THREE.Group();
  for (let y = y0; y < y1; y += 0.55) {
    const h = Math.min(0.33, y1 - y);
    g.add(box(0.08, h, color, x, y + h / 2, z, op));
  }
  return g;
}

function group(...children) {
  const g = new THREE.Group();
  children.forEach((c) => c && g.add(c));
  return g;
}

// Teks digambar ke kanvas lalu dipasang sebagai tekstur. size = tinggi satu baris (satuan dunia).
function label(text, { size = 0.42, color = '#0f172a', bg = null, border = null, weight = 600 } = {}) {
  const lines = String(text).split('\n');
  const fontPx = 64;
  const lh = fontPx * 1.3;
  const font = `${weight} ${fontPx}px Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = font;
  const tw = Math.max(...lines.map((l) => g.measureText(l).width));
  const pad = bg ? fontPx * 0.45 : fontPx * 0.12;
  c.width = Math.ceil(tw + pad * 2);
  c.height = Math.ceil(lh * lines.length + (bg ? pad * 1.1 : pad));
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (bg) {
    g.beginPath();
    g.roundRect(3, 3, c.width - 6, c.height - 6, fontPx * 0.3);
    g.fillStyle = bg;
    g.fill();
    if (border) {
      g.lineWidth = 5;
      g.strokeStyle = border;
      g.stroke();
    }
  }
  g.fillStyle = color;
  lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * lh + 2));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const k = size / lh;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.userData.max = 1;
  return new THREE.Mesh(new THREE.PlaneGeometry(c.width * k, c.height * k), mat);
}

function fade(obj, a) {
  obj.traverse((o) => {
    if (o.material) o.material.opacity = a * (o.material.userData.max ?? 1);
  });
  obj.visible = a > 0.002;
}

function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      for (const m of [].concat(o.material)) {
        if (m.map) m.map.dispose();
        m.dispose();
      }
    }
  });
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c.getHex();
}

const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (p) => 1 - (1 - p) ** 3;
const smooth = (p) => p * p * (3 - 2 * p);

// ---------- Tokoh potongan ----------

const T = 0.55;      // paha
const S = 0.55;      // betis
const FOOT = 0.07;

const BASE = {
  hipF: 0, kneeF: 0, hipB: 0, kneeB: 0,
  armF: 0.08, elbF: 0.12, armB: -0.08, elbB: 0.12,
  lean: 0, head: 0, lift: 0, fall: 0,
};

// Sudut positif = anggota badan berputar ke depan (arah hadap tokoh).
const POSES = {
  idle: {},
  alert: { armF: 0.55, elbF: 1.3, armB: 0.35, elbB: 1.0, head: -0.12, hipF: 0.12, hipB: -0.12 },
  brace: { hipF: 0.55, kneeF: -0.9, hipB: 0.25, kneeB: -0.7, lean: 0.4, armF: 2.5, elbF: 1.2, armB: 2.35, elbB: 1.3, head: 0.25 },
  cover: { hipF: 1.45, kneeF: -2.45, hipB: 1.3, kneeB: -2.35, lean: 1.2, armF: 2.85, elbF: 0.9, armB: 2.75, elbB: 1.0, head: 0.35 },
  shield: { hipF: 0.25, kneeF: -0.4, hipB: 0.1, kneeB: -0.3, lean: 0.25, armF: 2.7, elbF: 1.4, armB: 2.6, elbB: 1.5, head: 0.3 },
  fall: { fall: 1.45, hipF: 0.35, kneeF: -0.5, hipB: -0.2, kneeB: -0.2, armF: 2.6, elbF: 0.3, armB: 2.3, elbB: 0.4, lift: 0.12 },
  sit: { hipF: 1.35, kneeF: -2.2, hipB: 1.25, kneeB: -2.1, lean: -0.05, armF: 1.0, elbF: 0.9, armB: 0.9, elbB: 1.0, head: 0.3, lift: -0.42 },
  phone: { armF: 1.0, elbF: 1.75, armB: 0.1, elbB: 0.2, head: 0.3 },
  give: { armF: 1.45, elbF: 0.15, head: 0.05 },
  cough: { lean: 0.3, armF: 1.3, elbF: 2.2, armB: 0.2, head: 0.25 },
  point: { armF: 1.95, elbF: 0.05, head: -0.15 },
  refuse: { armF: 1.35, elbF: 0.5, armB: 1.25, elbB: 0.6, lean: -0.08 },
  look: { lean: 0.15, armF: 2.25, elbF: 2.35, head: -0.1 },
  panic: { armF: 2.7, elbF: 0.5, armB: 2.6, elbB: 0.6, head: -0.15 },
  wave: { armF: 2.8, elbF: 0.3, armB: 0.1 },
  play: { armF: 2.2, armB: 2.2 },
  strike: { armF: 1.6, elbF: 1.2, lean: 0.12, head: 0.1 },
};

const LOOK = {
  me: { shirt: 0x2563eb, pants: 0x1e3a5f, skin: 0xe2b48c, hair: 0x2b2118 },
  child: { shirt: 0x14b8a6, pants: 0x334155, skin: 0xe8bf98, hair: 0x3b2a1e, scale: 0.78 },
  neighbour: { shirt: 0x64748b, pants: 0x3f3f46, skin: 0xc99a72, hair: 0x52525b },
  teacher: { shirt: 0x0e7490, pants: 0x334155, skin: 0xd8a983, hair: 0x1f1a17 },
  mateA: { shirt: 0x60a5fa, pants: 0x1e293b, skin: 0xe2b48c, hair: 0x2b2118, scale: 0.8 },
  mateB: { shirt: 0xf472b6, pants: 0x334155, skin: 0xd6a67e, hair: 0x1f1a17, scale: 0.78 },
};

class Actor {
  constructor(world, {
    x = 0, z = 4, facing = 1, scale = 1.15,
    shirt = 0x2563eb, pants = 0x1e3a5f, skin = 0xe2b48c, hair = 0x2b2118,
  } = {}) {
    this.w = world;
    this.scale = scale;
    this.seed = world.rand() * 10;
    this.root = new THREE.Group();
    this.root.position.set(x, world.groundAt(x), z);
    this.root.scale.setScalar(scale);
    this.flip = new THREE.Group();
    this.body = new THREE.Group();
    this.hips = new THREE.Group();
    this.root.add(this.flip);
    this.flip.add(this.body);
    this.body.add(this.hips);

    const shoe = 0x1f2937;
    this.legB = this.makeLeg(shade(pants, 0.75), shade(shoe, 0.8), -0.03);
    this.legF = this.makeLeg(pants, shoe, 0.015);

    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    this.torso.add(rrect(0.5, 0.9, 0.16, shirt, 0, 0.42, 0));
    this.armB = this.makeArm(shade(shirt, 0.78), shade(skin, 0.86), -0.05);
    this.armF = this.makeArm(shirt, skin, 0.04);

    this.head = new THREE.Group();
    this.head.position.set(0.02, 0.84, 0.02);
    this.torso.add(this.head);
    this.head.add(disc(0.3, hair, -0.06, 0.31, -0.01));
    this.head.add(disc(0.27, skin, 0, 0.27, 0));
    this.head.add(mesh(new THREE.CircleGeometry(0.28, 20, 0.15, Math.PI + 0.35), hair, -0.02, 0.35, 0.005));
    this.head.add(disc(0.036, 0x111827, 0.15, 0.25, 0.02, 1, 12));

    const phone = rrect(0.1, 0.16, 0.02, 0x111827, 0.05, 0.02, 0.01);
    this.armF.hand.add(phone);
    this.props = {
      phone,
      mask: rrect(0.21, 0.13, 0.04, 0xf8fafc, 0.17, 0.13, 0.03),
      goggles: rrect(0.18, 0.09, 0.03, 0x334155, 0.16, 0.26, 0.035),
      cloth: rrect(0.25, 0.16, 0.04, 0xd6c7a1, 0.16, 0.13, 0.03),
      bag: rrect(0.66, 0.34, 0.08, 0x1d4ed8, 0.0, 0.66, 0.045),
    };
    for (const [key, m] of Object.entries(this.props)) {
      m.visible = false;
      if (key !== 'phone') this.head.add(m);
    }

    this.cur = { ...BASE };
    this.target = { ...BASE };
    this.poseName = 'idle';
    this.dest = null;
    this.speed = 0;
    this.gait = null;
    this.then = null;
    this.phase = 0;
    this.armsOver = false;
    this.face(facing);
    this.apply();
  }

  makeLeg(color, shoe, z) {
    const thigh = new THREE.Group();
    thigh.position.z = z;
    this.hips.add(thigh);
    thigh.add(rrect(0.19, T + 0.08, 0.08, color, 0, -T / 2, 0));
    const knee = new THREE.Group();
    knee.position.y = -T;
    thigh.add(knee);
    knee.add(rrect(0.17, S + 0.06, 0.07, color, 0, -S / 2, 0.001));
    knee.add(rrect(0.29, 0.1, 0.04, shoe, 0.06, -S - 0.02, 0.002));
    return { thigh, knee };
  }

  makeArm(sleeve, skin, z) {
    const sh = new THREE.Group();
    sh.position.set(0, 0.74, z);
    this.torso.add(sh);
    sh.add(rrect(0.16, 0.46, 0.07, sleeve, 0, -0.2, 0));
    const elbow = new THREE.Group();
    elbow.position.y = -0.42;
    sh.add(elbow);
    elbow.add(rrect(0.13, 0.42, 0.06, skin, 0, -0.19, 0.001));
    const hand = new THREE.Group();
    hand.position.y = -0.42;
    elbow.add(hand);
    hand.add(disc(0.08, skin, 0, 0, 0.002, 1, 14));
    return { sh, elbow, hand };
  }

  get x() { return this.root.position.x; }

  place(x) {
    this.root.position.x = x;
    this.root.position.y = this.w.groundAt(x);
    return this;
  }

  face(dir) {
    this.facing = dir < 0 ? -1 : 1;
    this.flip.scale.x = this.facing;
    return this;
  }

  pose(name) {
    this.poseName = name;
    this.target = { ...BASE, ...POSES[name] };
    return this;
  }

  goTo(x, speed = 1.4, gait = 'walk', then = 'idle') {
    if (Math.abs(x - this.x) < 0.01) {
      this.dest = null;
      this.finish(then);
      return this;
    }
    this.dest = x;
    this.speed = speed;
    this.gait = gait;
    this.then = then;
    this.face(x - this.x);
    return this;
  }

  halt() {
    this.dest = null;
    this.gait = null;
    return this;
  }

  finish(then) {
    if (typeof then === 'function') then(this);
    else if (then) this.pose(then);
  }

  show(prop) { this.props[prop].visible = true; return this; }
  hide(prop) { this.props[prop].visible = false; return this; }
  vanish() { this.root.visible = false; return this; }

  update(dt, t) {
    const r = this.root;
    let moving = false;
    if (this.dest != null) {
      const dx = this.dest - r.position.x;
      const step = this.speed * dt;
      const run = this.gait === 'run';
      if (Math.abs(dx) <= step) {
        r.position.x = this.dest;
        const then = this.then;
        this.dest = null;
        this.gait = null;
        this.finish(then);
      } else {
        r.position.x += Math.sign(dx) * step;
        moving = true;
        this.phase += (step / (this.scale * (run ? 1.5 : 1.05))) * Math.PI;
      }
      r.position.y = this.w.groundAt(r.position.x);
    }

    const tg = { ...this.target };
    const ts = t + this.seed;
    const sin = Math.sin;
    switch (this.poseName) {
      case 'cough':
        tg.lean += 0.15 * Math.abs(sin(ts * 9));
        tg.head += 0.12 * Math.abs(sin(ts * 9));
        break;
      case 'panic':
        tg.armF += 0.35 * sin(ts * 13);
        tg.armB -= 0.35 * sin(ts * 13 + 0.5);
        tg.lift = 0.07 * Math.abs(sin(ts * 8));
        break;
      case 'wave':
        tg.elbF += 0.55 * sin(ts * 8);
        break;
      case 'play':
        tg.armF = 1.6 + sin(ts * 6);
        tg.armB = 1.6 - sin(ts * 6);
        tg.lift = 0.16 * Math.abs(sin(ts * 6));
        break;
      case 'strike':
        tg.elbF += 0.7 * sin(ts * 14);
        break;
      case 'refuse':
        tg.armF += 0.18 * sin(ts * 7);
        tg.armB += 0.18 * sin(ts * 7);
        break;
      default:
    }

    if (moving) {
      const run = this.gait === 'run';
      const amp = run ? 0.75 : 0.42;
      const ph = this.phase;
      const knee = run ? 1.2 : 0.6;
      tg.hipF = amp * sin(ph);
      tg.hipB = -amp * sin(ph);
      tg.kneeF = -0.08 - knee * Math.max(0, Math.cos(ph));
      tg.kneeB = -0.08 - knee * Math.max(0, -Math.cos(ph));
      if (!this.armsOver && this.poseName !== 'phone') {
        tg.armF = -amp * 0.9 * sin(ph);
        tg.armB = amp * 0.9 * sin(ph);
        tg.elbF = run ? 1.3 : 0.3;
        tg.elbB = run ? 1.3 : 0.3;
      }
      tg.lean = run ? 0.28 : 0.06;
      tg.head = 0;
      tg.lift = run ? 0.06 * Math.abs(sin(ph)) : 0;
      tg.fall = 0;
    }
    if (this.armsOver) {
      tg.armF = 2.75; tg.elbF = 1.25; tg.armB = 2.65; tg.elbB = 1.3;
    }

    const k = 1 - Math.exp(-(moving ? 22 : 11) * dt);
    for (const key in tg) this.cur[key] += (tg[key] - this.cur[key]) * k;
    this.apply();
  }

  apply() {
    const c = this.cur;
    this.legF.thigh.rotation.z = c.hipF;
    this.legF.knee.rotation.z = c.kneeF;
    this.legB.thigh.rotation.z = c.hipB;
    this.legB.knee.rotation.z = c.kneeB;
    this.armF.sh.rotation.z = c.armF;
    this.armF.elbow.rotation.z = c.elbF;
    this.armB.sh.rotation.z = c.armB;
    this.armB.elbow.rotation.z = c.elbB;
    this.torso.rotation.z = -c.lean;
    this.head.rotation.z = -c.head;
    const ext = (h, kn) => T * Math.cos(h) + S * Math.cos(h + kn);
    this.hips.position.y = Math.max(ext(c.hipF, c.kneeF), ext(c.hipB, c.kneeB)) + FOOT + c.lift;
    this.body.rotation.z = -c.fall;
  }
}

// ---------- Dunia: waktu, jadwal kejadian, benda jatuh ----------

class World {
  constructor(key) {
    this.key = key;
    this.group = new THREE.Group();
    this.t = 0;
    this.events = [];
    this.tickers = [];
    this.actors = [];
    this.bodies = [];
    this.shake = 0;
    this.shakeTarget = 0;
    this.camX = 0;
    this.camTarget = 0;
    this.sky = 0xffffff;
    this.groundAt = () => FLOOR;
    this.rand = rng(7);
    this.p = {};
  }

  add(...objs) {
    objs.forEach((o) => o && this.group.add(o));
    return objs[0];
  }

  at(delay, fn) { this.events.push({ time: this.t + delay, fn }); }
  every(fn) { this.tickers.push(fn); }
  clearEvents() { this.events.length = 0; }

  tween(delay, dur, fn, ease = easeOut) {
    this.at(delay, () => {
      const start = this.t;
      fn(0);
      this.every(() => {
        const p = Math.min(1, (this.t - start) / dur);
        fn(ease(p));
        return p >= 1;
      });
    });
  }

  actor(opts) {
    const a = new Actor(this, opts);
    this.actors.push(a);
    this.group.add(a.root);
    return a;
  }

  drop(obj, { vx = 0, vy = 0, vr = 0, floor = FLOOR, rest = null } = {}) {
    this.bodies.push({ obj, vx, vy, vr, floor, rest });
  }

  step(dt) {
    this.t += dt;
    if (this.events.length) {
      const due = this.events.filter((e) => e.time <= this.t).sort((a, b) => a.time - b.time);
      if (due.length) {
        this.events = this.events.filter((e) => e.time > this.t);
        due.forEach((e) => e.fn());
      }
    }
    const list = this.tickers;
    this.tickers = [];
    const keep = list.filter((fn) => !fn(dt, this.t));
    this.tickers = keep.concat(this.tickers);

    for (const b of this.bodies) {
      b.vy -= GRAVITY * dt;
      b.obj.position.x += b.vx * dt;
      b.obj.position.y += b.vy * dt;
      b.obj.rotation.z += b.vr * dt;
      if (b.obj.position.y <= b.floor) {
        b.obj.position.y = b.floor;
        if (b.rest != null) b.obj.rotation.z = b.rest;
        b.done = true;
      }
    }
    this.bodies = this.bodies.filter((b) => !b.done);
    for (const a of this.actors) a.update(dt, this.t);
    this.shake += (this.shakeTarget - this.shake) * (1 - Math.exp(-4 * dt));
    this.camX += (this.camTarget - this.camX) * (1 - Math.exp(-2.5 * dt));
  }

  advance(sec) {
    const n = Math.round(sec * 30);
    for (let i = 0; i < n; i++) this.step(1 / 30);
  }
}

function debris(w, x, floor, n, { spread = 0.6, color = 0x9ca3af, z = 6.2, top = 7.4 } = {}) {
  for (let i = 0; i < n; i++) {
    const s = 0.08 + w.rand() * 0.12;
    const chunk = poly([[-s, -s * 0.6], [s * 0.8, -s * 0.7], [s, s * 0.4], [-s * 0.3, s * 0.8]], color, z + i * 0.001);
    chunk.position.x = x + (w.rand() - 0.5) * spread * 2;
    chunk.position.y = top + w.rand() * 0.8;
    w.add(chunk);
    w.drop(chunk, { vx: (w.rand() - 0.5) * 1.2, vy: -1 - w.rand() * 2, vr: (w.rand() - 0.5) * 8, floor: floor + s * 0.5 });
  }
}

function mark(w, x, y, text = '!', color = '#dc2626') {
  const m = label(text, { size: 0.62, color, weight: 800 });
  m.position.set(x, y, 8);
  w.add(m);
  w.tween(0, 0.3, (k) => fade(m, k));
  return m;
}

// ---------- Latar 1: ruang kelas lantai 2 ----------

const BOOK_COLORS = [0x2563eb, 0xf59e0b, 0x10b981, 0xef4444, 0x0ea5e9, 0xf97316, 0x64748b, 0x1e40af];

function buildClass(w) {
  w.sky = 0xdbe7f5;
  const p = w.p;
  w.add(
    rect(-30, FLOOR, 6.2, 9, 0xeef3f9, 0),
    rect(-30, FLOOR, 6.2, FLOOR + 1.0, 0xdbe5f1, 0.05),
    rect(-30, FLOOR + 1.0, 6.2, FLOOR + 1.07, 0xbfcfe2, 0.06),
    rect(6.2, FLOOR - 4, 22, 9, 0xe2e8f0, 0),
    rect(6.2, FLOOR - 4, 6.32, 9, 0xbfcfe2, 0.07),
    rect(-30, FLOOR - 4, 6.5, FLOOR, 0xd8c4a2, 0.1),
    rect(-30, FLOOR - 0.06, 6.5, FLOOR, 0xb59c75, 0.12),
  );
  // Tangga turun di koridor
  for (let i = 0; i < 8; i++) {
    const x0 = 6.5 + i * 0.45;
    const top = FLOOR - 0.3 * (i + 1);
    w.add(rect(x0, FLOOR - 6, x0 + 0.45 + (i === 7 ? 14 : 0), top, i % 2 ? 0xcdb894 : 0xd6c3a2, 0.1));
    w.add(rect(x0, top - 0.06, x0 + 0.45, top, 0xa88f68, 0.12));
  }
  w.add(segment(6.5, FLOOR + 1.0, 10.1, FLOOR + 1.0 - 2.4, 0.07, 0x64748b, 2.2));
  for (let i = 0; i < 4; i++) {
    const x = 6.7 + i * 1.0;
    const yTop = FLOOR + 1.0 - (x - 6.5) * (2.4 / 3.6);
    const yBot = FLOOR - 0.3 * (Math.min(7, Math.floor((x - 6.5) / 0.45)) + 1);
    w.add(rect(x - 0.03, yBot, x + 0.03, yTop, 0x64748b, 2.2));
  }
  const stairs = label('Tangga', { size: 0.34, color: '#475569' });
  stairs.position.set(8.3, FLOOR + 2.4, 1);
  w.add(stairs);
  w.groundAt = (x) => (x < 6.5 ? FLOOR : FLOOR - 0.3 * (Math.min(7, Math.floor((x - 6.5) / 0.45)) + 1));

  // Rak buku
  w.add(rect(-7.1, FLOOR, -4.9, FLOOR + 3.5, 0x9a7350, 1));
  w.add(rect(-6.95, FLOOR + 0.15, -5.05, FLOOR + 3.35, 0x6f5139, 1.01));
  p.loose = [];
  [0.15, 1.25, 2.35].forEach((sb, level) => {
    w.add(rect(-7.1, FLOOR + sb - 0.1, -4.9, FLOOR + sb, 0x9a7350, 1.03));
    let x = -6.88;
    while (x < -5.25) {
      const bw = 0.11 + w.rand() * 0.08;
      const bh = 0.55 + w.rand() * 0.35;
      const book = box(bw, bh, BOOK_COLORS[Math.floor(w.rand() * BOOK_COLORS.length)], x + bw / 2, FLOOR + sb + bh / 2, 1.05);
      w.add(book);
      if (level === 2 && p.loose.length < 6) p.loose.push({ m: book, w: bw });
      x += bw + 0.03;
    }
  });

  // Papan tulis
  w.add(rect(-3.85, 1.85, 0.65, 4.05, 0x8a6a4a, 0.3));
  w.add(rect(-3.72, 1.98, 0.52, 3.92, 0x2f5249, 0.31));
  const chalk = label('Siaga Bencana', { size: 0.46, color: '#e6f0ea', weight: 500 });
  chalk.position.set(-1.6, 3.05, 0.32);
  w.add(chalk);
  w.add(segment(-3.2, 2.45, -0.6, 2.45, 0.04, 0xcfe0d6, 0.32, 0.7));

  // Jendela
  w.add(rect(2.05, 1.9, 3.85, 3.5, 0xffffff, 0.3));
  w.add(rect(2.15, 2.0, 3.75, 3.4, 0xbfdbfe, 0.31));
  w.add(rect(2.92, 2.0, 2.98, 3.4, 0xffffff, 0.32));
  w.add(rect(2.15, 2.67, 3.75, 2.73, 0xffffff, 0.32));

  // Lampu gantung
  const lamp = group(
    box(0.04, 2.4, 0x334155, 0, -1.2, 0),
    poly([[-0.45, -2.75], [0.45, -2.75], [0.2, -2.35], [-0.2, -2.35]], 0x2563eb, 0.01),
    disc(0.12, 0xfde68a, 0, -2.78, 0.005, 1, 16),
  );
  lamp.position.set(2.6, 7.0, 3);
  w.add(lamp);
  w.every(() => { lamp.rotation.z = 0.38 * w.shake * Math.sin(w.t * 3.2); });

  // Pintu ke koridor
  w.add(rect(4.3, FLOOR, 6.0, 0.7, 0x94a3b8, 0.3));
  w.add(rect(4.4, FLOOR, 5.9, 0.6, 0xcbd5e1, 0.31));
  const leaf = group(rect(0, FLOOR, 1.5, 0.6, 0x8b6a4a, 0), disc(0.06, 0xe2e8f0, 1.3, FLOOR + 1.6, 0.01, 1, 12));
  leaf.position.set(4.4, 0, 0.33);
  w.add(leaf);
  w.every(() => { leaf.scale.x = 0.38 + 0.12 * w.shake * Math.sin(w.t * 21); });

  // Jam dinding
  const clock = group(
    disc(0.36, 0x334155, 0, 0, 0, 1, 32),
    disc(0.31, 0xffffff, 0, 0, 0.01, 1, 32),
    segment(0, 0, 0, 0.2, 0.04, 0x111827, 0.02),
    segment(0, 0, 0.15, -0.06, 0.04, 0x111827, 0.02),
  );
  clock.position.set(5.15, 1.7, 0.4);
  w.add(clock);
  p.clock = clock;

  // Meja kokoh
  w.add(rect(-2.1, DESK_TOP - 0.15, 0.7, DESK_TOP, 0xa47148, 6));
  w.add(rect(-2.1, DESK_TOP - 0.22, 0.7, DESK_TOP - 0.15, 0x7c5434, 6));
  w.add(rect(-2.0, FLOOR, -1.84, DESK_TOP - 0.22, 0x7c5434, 5.9));
  w.add(rect(0.44, FLOOR, 0.6, DESK_TOP - 0.22, 0x7c5434, 5.9));

  // Retakan dinding (muncul saat guncangan)
  p.cracks = group(
    polyline([[0.95, 4.9], [1.15, 4.35], [0.98, 3.8], [1.3, 3.2], [1.18, 2.5]], 0.045, 0x64748b, 0.4, 0),
    polyline([[1.15, 4.35], [1.55, 4.15], [1.7, 3.7]], 0.035, 0x64748b, 0.4, 0),
    polyline([[-5.0, 4.6], [-4.6, 4.2], [-4.75, 3.6]], 0.04, 0x64748b, 0.4, 0),
  );
  fade(p.cracks, 0);
  w.add(p.cracks);
}

function dropBook(w, b) {
  w.drop(b.m, {
    vx: 1.4 + w.rand() * 1.6,
    vy: 1.2,
    vr: -(4 + w.rand() * 3),
    floor: FLOOR + b.w / 2 + 0.01,
    rest: Math.PI / 2,
  });
}

// ---------- Latar 2: lereng gunung api ----------

function buildVolcano(w, variant) {
  const night = variant === 'rain' || variant === 'flood';
  const pal = night
    ? { sky: 0x1e293b, far: 0x2b3648, mount: 0x3b4658, ground: 0x2f3b32, hill: 0x36453a, wall: 0xcbd5e1, water: 0x52627a, plume: 0x7b8798 }
    : variant === 'ash'
      ? { sky: 0xb9bcbe, far: 0xa5a8aa, mount: 0x6f6a64, ground: 0x9c978c, hill: 0xa49f94, wall: 0xd6d3d1, water: 0x7a7468, plume: 0x857f77 }
      : { sky: 0xd6e8f7, far: 0xb7cde3, mount: 0x7d7064, ground: 0x8fae66, hill: 0x9ab872, wall: 0xf1e9dc, water: 0x6b9ac4, plume: 0xe5e7eb };
  w.sky = pal.sky;
  w.variant = variant;
  const p = w.p;

  if (night) {
    for (let i = 0; i < 26; i++) w.add(disc(0.03 + w.rand() * 0.03, 0xe2e8f0, -14 + w.rand() * 30, 2 + w.rand() * 5, 0.05, 0.8, 8));
  }
  w.add(poly([[-30, FLOOR], [-20, 0.5], [-12, -0.8], [-2, 1.2], [8, -0.2], [18, 1.0], [30, -0.5], [30, FLOOR]], pal.far, 0.2));
  w.add(poly([
    [-17, FLOOR], [-12, -1.6], [-9.3, 0.4], [-7.5, 2.4], [-6.1, 4.4], [-5.6, 4.15],
    [-4.7, 4.15], [-4.2, 4.4], [-2.8, 2.4], [-1, 0.4], [1.5, -1.6], [4.5, -2.6], [5, FLOOR],
  ], pal.mount, 0.5));
  w.add(poly([[-6.1, 4.4], [-5.6, 4.15], [-4.7, 4.15], [-4.2, 4.4], [-4.5, 4.45], [-5.8, 4.45]], shade(pal.mount, 0.75), 0.55));

  // Kolom asap dari kawah
  const puffs = [];
  const n = variant === 'ash' ? 18 : 14;
  for (let i = 0; i < n; i++) {
    const m = disc(1, pal.plume, 0, 0, 0.6 + i * 0.002, 0.9, 24);
    w.add(m);
    puffs.push({ m, o: i / n, j: w.rand() });
  }
  const drift = variant === 'ash' ? 6 : 3.2;
  w.every((dt, t) => {
    for (const q of puffs) {
      const k = (q.o + t * 0.045) % 1;
      q.m.position.x = -5.15 + drift * k + (q.j - 0.5) * 0.8;
      q.m.position.y = 4.5 + 4.2 * k;
      q.m.scale.setScalar(0.45 + 1.25 * k + q.j * 0.2);
      q.m.material.opacity = 0.9 * (1 - k * 0.65);
    }
  });

  // Tanah, sungai, jembatan
  w.add(rect(-30, FLOOR - 4, 0.7, FLOOR, pal.ground, 3));
  w.add(rect(2.3, FLOOR - 4, 30, FLOOR, pal.ground, 3));
  w.add(rect(0.7, FLOOR - 4, 2.3, FLOOR - 1.3, shade(pal.ground, 0.8), 3));
  w.add(rect(0.7, FLOOR - 1.3, 2.3, FLOOR, shade(pal.ground, 0.6), 3));
  const waterGeo = new THREE.PlaneGeometry(1.6, 1);
  waterGeo.translate(0, 0.5, 0);
  p.water = mesh(waterGeo, variant === 'flood' ? LAHAR : pal.water, 1.5, FLOOR - 1.3, 3.1);
  p.water.scale.y = variant === 'flood' ? 1.05 : 0.6;
  p.muddy = variant === 'flood';
  w.add(p.water);

  w.add(rect(0.4, FLOOR + 0.05, 2.6, FLOOR + 0.22, 0x8b6b4a, 3.5));
  for (const x of [0.5, 1.5, 2.5]) w.add(rect(x - 0.04, FLOOR + 0.22, x + 0.04, FLOOR + 0.9, 0x6b5138, 3.4));
  w.add(rect(0.4, FLOOR + 0.82, 2.6, FLOOR + 0.9, 0x6b5138, 3.4));

  const waveGeo = new THREE.PlaneGeometry(2.8, 1);
  waveGeo.translate(0, 0.5, 0);
  p.wave = mesh(waveGeo, LAHAR, 1.5, FLOOR - 0.4, 5.6);
  p.wave.scale.y = 0.05;
  p.wave.visible = false;
  w.add(p.wave);

  const spillGeoL = new THREE.PlaneGeometry(1, 1);
  spillGeoL.translate(-0.5, 0.5, 0);
  p.spillL = mesh(spillGeoL, LAHAR, 0.7, FLOOR - 0.05, 5.4);
  const spillGeoR = new THREE.PlaneGeometry(1, 1);
  spillGeoR.translate(0.5, 0.5, 0);
  p.spillR = mesh(spillGeoR, LAHAR, 2.3, FLOOR - 0.05, 5.4);
  for (const s of [p.spillL, p.spillR]) {
    s.scale.set(0.01, 0.01, 1);
    s.visible = false;
    w.add(s);
  }

  const lumps = [];
  for (let i = 0; i < 6; i++) {
    const m = disc(0.1 + w.rand() * 0.08, 0x4a3422, 0, 0, 5.65 + i * 0.001, 1, 10);
    m.visible = false;
    w.add(m);
    lumps.push(m);
  }
  w.every((dt, t) => {
    const top = p.wave.visible
      ? p.wave.position.y + p.wave.scale.y
      : p.water.position.y + p.water.scale.y;
    for (let i = 0; i < lumps.length; i++) {
      const m = lumps[i];
      m.visible = p.muddy || p.wave.visible;
      const span = p.wave.visible ? 2.6 : 1.4;
      const u = ((i / lumps.length) + t * 0.12) % 1;
      m.position.x = 1.5 - span / 2 + span * u;
      m.position.y = top + 0.03 * Math.sin(t * 7 + i * 2);
    }
  });

  // Rumah dua lantai
  w.add(rect(3.2, FLOOR, 5.0, FLOOR + 2.7, pal.wall, 2));
  w.add(poly([[3.0, FLOOR + 2.7], [5.2, FLOOR + 2.7], [4.1, FLOOR + 3.6]], 0x7f5539, 2.01));
  w.add(rect(3.2, FLOOR + 1.32, 5.0, FLOOR + 1.4, shade(pal.wall, 0.85), 2.02));
  w.add(rect(3.85, FLOOR, 4.35, FLOOR + 1.05, 0x3f2d20, 2.03));
  w.add(rect(4.55, FLOOR + 0.45, 4.9, FLOOR + 0.95, night ? 0xfde68a : 0x9cc3e6, 2.03));
  w.add(rect(3.7, FLOOR + 1.65, 4.5, FLOOR + 2.3, night ? 0xfde68a : 0x9cc3e6, 2.03));
  p.windowHead = group(disc(0.2, 0x2b2118, -0.02, 0.03, 0), disc(0.17, 0xe2b48c, 0, 0, 0.01));
  p.windowHead.position.set(4.1, FLOOR + 1.88, 2.05);
  p.windowHead.visible = false;
  w.add(p.windowHead);

  // Bukit titik kumpul
  w.add(poly([[5.2, FLOOR], [5.9, FLOOR + 1], [30, FLOOR + 1], [30, FLOOR - 4], [5.2, FLOOR - 4]], pal.hill, 3.05));
  w.add(rect(6.2, FLOOR + 1, 6.3, FLOOR + 2.55, 0x475569, 3.3));
  const sign = label('TITIK KUMPUL', { size: 0.3, color: '#ffffff', bg: '#16a34a' });
  sign.position.set(6.25, FLOOR + 2.75, 3.35);
  w.add(sign);
  w.add(poly([[7.9, FLOOR + 1], [9.9, FLOOR + 1], [8.9, FLOOR + 2.5]], 0x2563eb, 3.2));
  w.add(poly([[8.55, FLOOR + 1], [9.25, FLOOR + 1], [8.9, FLOOR + 1.85]], 0x1e3a8a, 3.21));
  w.groundAt = (x) => {
    if (x >= 0.4 && x <= 2.6) return FLOOR + 0.22;
    if (x < 5.2) return FLOOR;
    if (x < 5.9) return FLOOR + (x - 5.2) / 0.7;
    return FLOOR + 1;
  };

  // Kandang ternak di lereng
  w.add(rect(-4.3, FLOOR, -2.5, FLOOR + 1.3, 0x9a6b43, 2.5));
  w.add(poly([[-4.5, FLOOR + 1.3], [-2.3, FLOOR + 1.3], [-3.4, FLOOR + 2.0]], 0x6b4a2f, 2.51));
  w.add(rect(-3.7, FLOOR, -3.1, FLOOR + 0.9, 0x5a3d26, 2.52));
  const barn = label('Kandang', { size: 0.32, color: night ? '#e2e8f0' : '#334155' });
  barn.position.set(-3.4, FLOOR + 2.35, 2.6);
  w.add(barn);

  if (night) addRain(w, variant === 'flood' ? 110 : 170, 0x94a3b8);
  if (variant === 'ash') addAsh(w, 520);
}

function addRain(w, n, color) {
  const pos = new Float32Array(n * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const drops = Array.from({ length: n }, () => ({ x: (w.rand() - 0.5) * 26, y: -5.5 + w.rand() * 13 }));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }));
  lines.position.z = 8;
  lines.frustumCulled = false;
  w.add(lines);
  const write = () => {
    drops.forEach((d, i) => {
      const o = i * 6;
      pos[o] = d.x; pos[o + 1] = d.y; pos[o + 2] = 0;
      pos[o + 3] = d.x - 0.1; pos[o + 4] = d.y - 0.5; pos[o + 5] = 0;
    });
    geo.attributes.position.needsUpdate = true;
  };
  write();
  w.every((dt) => {
    for (const d of drops) {
      d.y -= 15 * dt;
      d.x -= 3 * dt;
      if (d.y < -5.5) {
        d.y += 13;
        d.x = w.camX + (w.rand() - 0.5) * 26;
      }
    }
    write();
  });
}

function addAsh(w, max) {
  const flakes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.07), material(0x57534e, 0.85), max);
  flakes.frustumCulled = false;
  flakes.position.z = 8;
  w.add(flakes);
  const list = Array.from({ length: max }, () => ({ x: (w.rand() - 0.5) * 26, y: -5.5 + w.rand() * 13, s: w.rand() }));
  const d = new THREE.Object3D();
  w.p.ash = { count: Math.round(max * 0.45), max };
  w.every((dt, t) => {
    const n = w.p.ash.count;
    flakes.count = n;
    for (let i = 0; i < n; i++) {
      const f = list[i];
      f.y -= (0.6 + f.s * 0.5) * dt;
      f.x += (0.35 + 0.25 * Math.sin(t * 1.3 + f.s * 9)) * dt;
      if (f.y < -5.5) {
        f.y += 13;
        f.x = w.camX + (w.rand() - 0.5) * 26;
      }
      if (f.x > w.camX + 13) f.x -= 26;
      d.position.set(f.x, f.y, 0);
      d.scale.setScalar(0.7 + f.s);
      d.updateMatrix();
      flakes.setMatrixAt(i, d.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;
  });
}

function ashTo(w, frac, dur = 1.6) {
  const ash = w.p.ash;
  if (!ash) return;
  let from = ash.count;
  w.tween(0, dur, (k) => {
    if (k === 0) from = ash.count;
    ash.count = Math.round(lerp(from, ash.max * frac, k));
  });
}

function surge(w, { delay = 0, front = true, spillL = 0.8, spillR = 0.8, spillH = 0.45 } = {}) {
  const p = w.p;
  let from = p.water.scale.y;
  w.at(delay, () => {
    p.water.material.color.setHex(LAHAR);
    p.muddy = true;
  });
  w.tween(delay, 1.2, (k) => {
    if (k === 0) from = p.water.scale.y;
    p.water.scale.y = lerp(from, 1.3, k);
  });
  if (front) {
    w.at(delay, () => { p.wave.visible = true; });
    w.tween(delay, 0.9, (k) => { p.wave.scale.y = 0.05 + 1.35 * k; });
  }
  const spill = (s, width, d) => {
    if (!width) return;
    w.at(d, () => { s.visible = true; });
    w.tween(d, 1.6, (k) => s.scale.set(0.01 + width * k, 0.01 + spillH * k, 1));
  };
  spill(p.spillL, spillL, delay + 0.5);
  spill(p.spillR, spillR, delay + 0.5);
}

function addHotCloud(w) {
  const g = new THREE.Group();
  g.visible = false;
  w.add(g);
  const puffs = [];
  for (let i = 0; i < 34; i++) {
    const u = w.rand();
    const m = disc(1, i % 3 ? 0x8c8681 : 0x6f6964, 0, 0, 6.5 + i * 0.002, 1, 24);
    g.add(m);
    puffs.push({ m, u, r: 0.6 + w.rand() * 0.9 + u * 0.6, y: FLOOR + 0.2 + w.rand() * (1.2 + u * 3.2), ph: w.rand() * 6 });
  }
  const cloud = { g, front: -9 };
  w.every((dt, t) => {
    if (!g.visible) return;
    for (const q of puffs) {
      q.m.position.x = cloud.front - q.u * 9 + 0.15 * Math.sin(t * 1.7 + q.ph);
      q.m.position.y = q.y + 0.1 * Math.sin(t * 2 + q.ph);
      q.m.scale.setScalar(q.r * (1 + 0.07 * Math.sin(t * 2.3 + q.ph)));
    }
  });
  return cloud;
}

function blink(w, obj, speed = 6) {
  w.every((dt, t) => { obj.visible = Math.sin(t * speed) > -0.2; });
}

// ---------- Latar 3: halaman sekolah ----------

function buildSchool(w, variant) {
  w.sky = 0xdbeafe;
  const p = w.p;
  w.add(rect(-30, FLOOR - 4, 30, FLOOR, 0xa3c27a, 3));
  w.add(rect(-30, FLOOR - 0.22, 30, FLOOR, 0xd6cdb8, 3.01));

  w.add(rect(-30, FLOOR, -2.6, 5.2, 0xf1ece2, 1));
  w.add(rect(-30, 5.2, -2.2, 5.6, 0x9a4a32, 1.05));
  w.add(rect(-30, 1.05, -2.6, 1.25, 0xd9cfbf, 1.02));
  for (const x of [-9.8, -7.6, -5.4]) {
    w.add(rect(x, -1.95, x + 1.4, -0.3, 0xffffff, 1.02), rect(x + 0.08, -1.87, x + 1.32, -0.38, 0xbfdbfe, 1.03));
    w.add(rect(x, 2.0, x + 1.4, 3.8, 0xffffff, 1.02), rect(x + 0.08, 2.08, x + 1.32, 3.72, 0xbfdbfe, 1.03));
  }
  w.add(rect(-4.0, FLOOR, -2.8, -0.5, 0x94a3b8, 1.02));
  w.add(rect(-3.9, FLOOR, -2.9, -0.6, 0x334155, 1.03));

  // Kanopi teras
  w.add(poly([[-2.6, 1.35], [-0.4, 1.0], [-0.4, 0.85], [-2.6, 1.2]], 0x9a4a32, 1.1));
  w.add(rect(-0.72, FLOOR, -0.58, 0.95, 0x64748b, 1.1));
  p.tile = box(0.38, 0.12, 0xb45309, -1.6, 1.25, 1.2);
  p.tile.rotation.z = -0.16;
  w.add(p.tile);

  // Tiang listrik dan pohon
  w.add(rect(1.31, FLOOR, 1.49, 5.6, 0x78716c, 1.2));
  w.add(rect(0.9, 5.2, 1.9, 5.32, 0x57534e, 1.21));
  w.add(segment(1.9, 5.26, 14, 4.9, 0.03, 0x334155, 1.22));
  w.add(segment(0.9, 5.26, -2.2, 5.45, 0.03, 0x334155, 1.22));
  w.add(rect(2.9, FLOOR, 3.1, 0.3, 0x7c5a3c, 1.2));
  w.add(disc(1.0, 0x4d7c0f, 3.0, 1.0, 1.21), disc(0.72, 0x65a30d, 2.35, 0.6, 1.22), disc(0.72, 0x65a30d, 3.65, 0.6, 1.22));

  // Rambu titik kumpul
  w.add(rect(6.33, FLOOR, 6.43, -1.2, 0x475569, 1.3));
  const sign = label('TITIK KUMPUL', { size: 0.3, color: '#ffffff', bg: '#16a34a' });
  sign.position.set(6.38, -1.0, 1.35);
  w.add(sign);

  if (variant === 'evac') {
    w.add(polyline([[-3.0, 1.0], [-3.35, 0.4], [-3.15, -0.1], [-3.5, -0.55]], 0.045, 0x57534e, 1.05));
    w.add(polyline([[-6.0, 4.6], [-5.6, 4.0], [-5.9, 3.5]], 0.04, 0x57534e, 1.05));
    for (let i = 0; i < 7; i++) {
      const x = -2.4 + w.rand() * 1.1;
      const s = 0.06 + w.rand() * 0.06;
      w.add(poly([[x - s, FLOOR + 0.01], [x + s, FLOOR + 0.01], [x + s * 0.2, FLOOR + 0.01 + s * 1.4]], 0xbae6fd, 3.2 + i * 0.001));
    }
    p.cracks2 = group(polyline([[-2.75, 4.3], [-3.2, 3.6], [-2.9, 3.0], [-3.3, 2.3]], 0.05, 0x57534e, 1.06, 0));
    fade(p.cracks2, 0);
    w.add(p.cracks2);
  }
}

function flyCard(w, from, to, delay, dur = 0.9) {
  const card = label('!', { size: 0.36, color: '#dc2626', bg: '#ffffff', border: '#fca5a5', weight: 800 });
  card.visible = false;
  w.add(card);
  w.tween(delay, dur, (k) => {
    card.visible = k < 1;
    card.position.set(lerp(from[0], to[0], k), lerp(from[1], to[1], k) + Math.sin(k * Math.PI) * 1.1, 8.5);
  }, smooth);
}

// ---------- Situasi pembuka ----------

const SITUATIONS = {
  quake(w) {
    buildClass(w);
    const a = w.actor({ ...LOOK.me, x: 2.4, facing: -1, z: 4 });
    w.p.a = a;
    w.at(0.35, () => { w.shakeTarget = 1; });
    w.at(0.45, () => a.pose('alert'));
    w.at(1.4, () => a.pose('brace'));
    w.p.loose.forEach((b, i) => w.at(0.9 + i * 0.45, () => dropBook(w, b)));
    w.tween(2.2, 0.6, (k) => fade(w.p.cracks, k));
    w.at(4.2, () => { w.shakeTarget = 0.55; });
  },

  'lahar-rain'(w) {
    buildVolcano(w, 'rain');
    const a = w.actor({ ...LOOK.me, x: 4.1, facing: -1, z: 4 });
    const c = w.actor({ ...LOOK.child, x: 4.1, facing: -1, z: 4.3 });
    const nb = w.actor({ ...LOOK.neighbour, x: -0.45, facing: -1, z: 3.8 });
    // Kentongan
    w.add(rect(-1.1, FLOOR, -1.0, FLOOR + 2.3, 0x57534e, 3.5));
    w.add(rect(-1.1, FLOOR + 2.2, -0.75, FLOOR + 2.3, 0x57534e, 3.5));
    w.add(rrect(0.24, 0.7, 0.1, 0x8b5a2b, -0.85, FLOOR + 1.75, 3.6));
    const tok = label('tok-tok-tok', { size: 0.34, color: '#fde68a' });
    tok.position.set(-0.6, FLOOR + 3.5, 7);
    w.add(tok);
    blink(w, tok, 7);
    nb.pose('strike');
    a.goTo(2.9, 1.3, 'walk', 'alert');
    c.goTo(3.55, 1.0, 'walk', 'alert');
    Object.assign(w.p, { a, c, nb });
  },

  'lahar-flood'(w) {
    buildVolcano(w, 'flood');
    const a = w.actor({ ...LOOK.me, x: 3.6, facing: -1, z: 4 });
    const c = w.actor({ ...LOOK.child, x: 4.2, facing: -1, z: 4.3 });
    const roar = label('gemuruh…', { size: 0.4, color: '#fde68a' });
    roar.position.set(1.5, FLOOR + 1.5, 7);
    w.add(roar);
    blink(w, roar, 5);
    a.goTo(2.95, 1.2, 'walk', 'alert');
    c.goTo(3.6, 1.0, 'walk', 'alert');
    Object.assign(w.p, { a, c });
  },

  ash(w) {
    buildVolcano(w, 'ash');
    w.camTarget = 4;
    const a = w.actor({ ...LOOK.me, x: 6.7, facing: 1, z: 4 });
    const c = w.actor({ ...LOOK.child, x: 7.5, facing: -1, z: 4.3 });
    c.pose('cough');
    w.at(0.8, () => a.pose('alert'));
    Object.assign(w.p, { a, c });
  },

  radius(w) {
    buildVolcano(w, 'radius');
    w.camTarget = 1.8;
    w.add(rect(-30, FLOOR - 4, -0.6, 12, 0xdc2626, 2.6, 0.1));
    w.add(dashed(-0.6, FLOOR, 5.4, 0xdc2626, 2.7));
    const zone = label('Batas zona bahaya (angka latihan)', { size: 0.3, color: '#b91c1c', bg: '#ffffff', border: '#fca5a5' });
    zone.position.set(-0.6, 5.85, 7);
    w.add(zone);
    w.p.cloud = addHotCloud(w);
    const a = w.actor({ ...LOOK.me, x: 7.6, facing: -1, z: 4 });
    const nb = w.actor({ ...LOOK.neighbour, x: 6.9, facing: -1, z: 4.3 });
    nb.pose('point');
    w.at(1.8, () => nb.face(1).pose('wave'));
    Object.assign(w.p, { a, nb });
  },

  evac(w) {
    buildSchool(w, 'evac');
    const a = w.actor({ ...LOOK.me, x: -3.4, facing: 1, z: 4 });
    const teacher = w.actor({ ...LOOK.teacher, x: 7.6, facing: -1, z: 3.8 });
    const m1 = w.actor({ ...LOOK.mateA, x: 6.2, facing: -1, z: 4.3 });
    const m2 = w.actor({ ...LOOK.mateB, x: 6.9, facing: -1, z: 4.5 });
    teacher.pose('wave');
    a.goTo(-2.2, 1.2, 'walk', 'alert');
    Object.assign(w.p, { a, teacher, m1, m2 });
  },

  info(w) {
    buildSchool(w, 'info');
    const a = w.actor({ ...LOOK.me, x: 4.3, facing: 1, z: 4 });
    const teacher = w.actor({ ...LOOK.teacher, x: 7.7, facing: -1, z: 3.8 });
    const m1 = w.actor({ ...LOOK.mateA, x: 2.4, facing: 1, z: 4.3 });
    const m2 = w.actor({ ...LOOK.mateB, x: 5.9, facing: -1, z: 4.5 });
    a.show('phone').pose('phone');
    const bubble = label('Pesan berantai:\nGempa lebih besar & tsunami\n1 jam lagi! Sebarkan!', {
      size: 0.32, color: '#0f172a', bg: '#ffffff', border: '#94a3b8', weight: 600,
    });
    bubble.position.set(3.6, FLOOR + 4.7, 8);
    w.add(bubble);
    w.tween(0.4, 0.4, (k) => fade(bubble, k));
    Object.assign(w.p, { a, teacher, m1, m2, bubble });
  },
};

// ---------- Akibat pilihan (lanjutan dari situasi) ----------

const OUTCOMES = {
  'quake-cover': {
    from: ['quake'],
    run(w) {
      const { a } = w.p;
      a.goTo(-0.55, 4.2, 'run', 'cover');
      w.at(1.1, () => debris(w, -0.7, DESK_TOP, 5, { spread: 0.9 }));
      w.at(1.6, () => debris(w, 2.6, FLOOR, 3, { spread: 0.5 }));
      w.at(2.8, () => { w.shakeTarget = 0; });
      return 3.8;
    },
  },
  'quake-door': {
    from: ['quake'],
    run(w) {
      const { a, clock } = w.p;
      a.goTo(5.15, 2.4, 'walk', 'shield');
      w.at(1.9, () => debris(w, 5.0, FLOOR, 4, { spread: 0.8 }));
      w.at(2.1, () => w.drop(clock, { vx: 0.8, vr: 2.5, floor: FLOOR + 0.36 }));
      w.at(3.2, () => { w.shakeTarget = 0; });
      return 4;
    },
  },
  'quake-run': {
    from: ['quake'],
    run(w) {
      const { a } = w.p;
      w.camTarget = 1.6;
      a.goTo(10.5, 5, 'run', null);
      w.every(() => {
        if (a.x < 7.3) return false;
        a.halt().pose('fall');
        return true;
      });
      w.at(1.6, () => debris(w, 8.0, FLOOR - 1.2, 4, { spread: 0.7 }));
      w.at(2.8, () => { w.shakeTarget = 0.2; });
      return 3.4;
    },
  },

  'lahar-bridge': {
    from: ['lahar-rain', 'lahar-flood'],
    run(w) {
      const { a, c } = w.p;
      a.goTo(1.4, 1.8, 'walk', 'alert');
      c.goTo(2.85, 1.2, 'walk', 'alert');
      surge(w, { delay: 1.3, spillL: 0.8, spillR: 0.5 });
      w.at(1.75, () => a.halt().pose('fall'));
      w.at(2.0, () => c.halt().pose('panic'));
      return 4;
    },
  },
  'lahar-stay': {
    from: ['lahar-rain', 'lahar-flood'],
    run(w) {
      const { a, c } = w.p;
      a.goTo(4.1, 1.3, 'walk', (x) => x.vanish());
      c.goTo(4.1, 1.1, 'walk', (x) => x.vanish());
      w.at(1.6, () => { w.p.windowHead.visible = true; });
      surge(w, { delay: 1.5, front: false, spillL: 1.2, spillR: 2.4, spillH: 0.75 });
      return 4.5;
    },
  },
  'lahar-evac': {
    from: ['lahar-rain', 'lahar-flood'],
    run(w) {
      const { a, c, nb } = w.p;
      w.camTarget = 2.2;
      a.goTo(6.6, 1.7, 'walk', 'idle');
      c.goTo(7.2, 1.5, 'walk', 'idle');
      if (nb) nb.goTo(7.9, 1.9, 'walk', 'idle');
      surge(w, { delay: 2.4, spillL: 1.0, spillR: 1.4, spillH: 0.5 });
      return 5;
    },
  },

  'ash-mask': {
    from: ['ash'],
    run(w) {
      const { a, c } = w.p;
      a.face(1).pose('give');
      w.at(0.5, () => { a.show('mask').show('goggles'); c.show('mask').pose('idle'); });
      w.at(1.2, () => {
        a.goTo(8.9, 1.4, 'walk', (x) => x.vanish());
        c.goTo(8.9, 1.2, 'walk', (x) => x.vanish());
      });
      return 4;
    },
  },
  'ash-cloth': {
    from: ['ash'],
    run(w) {
      const { a, c } = w.p;
      a.show('cloth').pose('give');
      w.at(0.5, () => c.show('cloth'));
      ashTo(w, 0.75);
      w.at(1.6, () => a.pose('cough'));
      return 3.8;
    },
  },
  'ash-open': {
    from: ['ash'],
    run(w) {
      const { a, c } = w.p;
      a.pose('idle');
      c.pose('play');
      ashTo(w, 1, 2.2);
      w.at(2.2, () => c.pose('cough'));
      w.at(2.8, () => a.pose('cough'));
      return 4;
    },
  },

  'radius-camp': {
    from: ['radius'],
    run(w) {
      const { a, nb } = w.p;
      a.face(-1).pose('refuse');
      const note = label('Lapor ternak ke petugas BPBD', { size: 0.3, color: '#1e3a8a', bg: '#eff6ff', border: '#93c5fd' });
      note.position.set(7.2, FLOOR + 4.6, 8);
      w.add(note);
      w.tween(0.6, 0.5, (k) => fade(note, k));
      w.at(1.2, () => nb.pose('idle'));
      return 3.5;
    },
  },
  'radius-edge': {
    from: ['radius'],
    run(w) {
      const { a, nb, cloud } = w.p;
      a.goTo(-0.1, 2.6, 'walk', 'look');
      nb.goTo(0.5, 2.6, 'walk', 'look');
      w.at(1.0, () => { cloud.g.visible = true; });
      w.tween(1.0, 2.6, (k) => { cloud.front = lerp(-9, -1.4, k); });
      return 5;
    },
  },
  'radius-enter': {
    from: ['radius'],
    run(w) {
      const { a, nb, cloud } = w.p;
      w.camTarget = -1.5;
      a.goTo(-3.0, 2.6, 'walk', 'look');
      nb.goTo(-2.4, 2.6, 'walk', 'look');
      w.at(3.2, () => { cloud.g.visible = true; });
      w.tween(3.2, 2.2, (k) => { cloud.front = lerp(-9, 1.0, k); });
      return 6;
    },
  },

  'evac-field': {
    from: ['evac'],
    run(w) {
      const { a, teacher, tile } = w.p;
      a.show('bag');
      a.armsOver = true;
      a.goTo(5.3, 2.0, 'walk', (x) => {
        x.armsOver = false;
        x.hide('bag').pose('idle');
        teacher.pose('give');
      });
      teacher.pose('idle');
      w.at(0.7, () => { w.shakeTarget = 0.25; });
      w.at(0.9, () => w.drop(tile, { vx: -0.3, vr: -4, floor: FLOOR + 0.06, rest: 0 }));
      w.at(1.0, () => debris(w, -3.2, FLOOR, 4, { spread: 0.5, color: 0xa8a29e, top: 5 }));
      w.at(1.8, () => { w.shakeTarget = 0; });
      return 4.8;
    },
  },
  'evac-wall': {
    from: ['evac'],
    run(w) {
      const { a, tile, cracks2 } = w.p;
      a.goTo(-2.3, 1.2, 'walk', (x) => x.face(1).pose('sit'));
      w.at(1.0, () => { w.shakeTarget = 0.75; });
      w.at(1.3, () => debris(w, -2.1, FLOOR, 6, { spread: 0.6, color: 0xa8a29e, z: 4.6, top: 5.4 }));
      w.at(1.5, () => w.drop(tile, { vx: -0.2, vr: -5, floor: FLOOR + 0.06, rest: 0 }));
      w.tween(1.2, 0.6, (k) => fade(cracks2, k));
      w.at(3.0, () => { w.shakeTarget = 0; });
      return 4.2;
    },
  },
  'evac-inside': {
    from: ['evac'],
    run(w) {
      const { a } = w.p;
      a.goTo(-3.4, 1.4, 'walk', (x) => x.vanish());
      w.at(1.4, () => { w.shakeTarget = 0.75; });
      w.at(1.7, () => debris(w, -3.4, FLOOR, 7, { spread: 0.5, color: 0xa8a29e, z: 4.6, top: 0.2 }));
      w.at(2.0, () => {
        for (let i = 0; i < 5; i++) {
          const dust = disc(0.45 + w.rand() * 0.3, 0xd6d3d1, -3.4 + (w.rand() - 0.5) * 1.2, FLOOR + 0.4 + w.rand() * 0.8, 4.7 + i * 0.01, 0.8);
          w.add(dust);
          w.tween(0, 1.6, (k) => { dust.scale.setScalar(1 + k * 0.6); dust.material.opacity = 0.8 * (1 - k); });
        }
      });
      w.at(3.2, () => { w.shakeTarget = 0; });
      return 4.4;
    },
  },

  'info-spread': {
    from: ['info'],
    run(w) {
      const { a, m1, m2 } = w.p;
      a.pose('give');
      flyCard(w, [4.9, FLOOR + 2.2], [m1.x, FLOOR + 2.0], 0.4);
      flyCard(w, [4.9, FLOOR + 2.2], [m2.x, FLOOR + 2.0], 0.7);
      w.at(1.4, () => { m1.pose('panic'); mark(w, m1.x, FLOOR + 2.75); });
      w.at(1.7, () => { m2.pose('panic'); mark(w, m2.x, FLOOR + 2.75); });
      return 4;
    },
  },
  'info-check': {
    from: ['info'],
    run(w) {
      const { a, teacher, bubble } = w.p;
      w.tween(0, 0.4, (k) => fade(bubble, 1 - k));
      const check = label('Cek kanal resmi: BMKG · BPBD setempat', { size: 0.3, color: '#1e3a8a', bg: '#eff6ff', border: '#93c5fd' });
      check.position.set(4.6, FLOOR + 4.4, 8);
      w.add(check);
      w.tween(0.3, 0.5, (k) => fade(check, k));
      w.at(1.0, () => a.goTo(6.8, 1.6, 'walk', 'give'));
      w.at(2.6, () => teacher.pose('alert'));
      return 4.5;
    },
  },
  'info-ignore': {
    from: ['info'],
    run(w) {
      const { a, m1, m2, bubble } = w.p;
      w.tween(0, 0.4, (k) => fade(bubble, 1 - k));
      a.hide('phone').pose('idle');
      w.at(0.4, () => a.goTo(-6, 1.6, 'walk', 'idle'));
      flyCard(w, [11, FLOOR + 4], [m1.x, FLOOR + 2.0], 1.4, 1.1);
      flyCard(w, [11, FLOOR + 4], [m2.x, FLOOR + 2.0], 1.7, 1.0);
      w.at(2.5, () => { m1.pose('panic'); mark(w, m1.x, FLOOR + 2.75); });
      w.at(2.8, () => { m2.pose('panic'); mark(w, m2.x, FLOOR + 2.75); });
      return 4.5;
    },
  },
};

// Lencana hasil di pojok kanan atas: hijau = tepat, jingga = kurang tepat, merah = berbahaya.
function makeBadge(score) {
  const color = score >= 2 ? 0x16a34a : score === 1 ? 0xd97706 : 0xdc2626;
  const g = group(disc(0.66, 0xffffff, 0, 0, 0, 0, 40), disc(0.58, color, 0, 0, 0.01, 0, 40));
  const white = 0xffffff;
  if (score >= 2) {
    g.add(segment(-0.27, 0.0, -0.08, -0.2, 0.13, white, 0.02, 0));
    g.add(segment(-0.1, -0.2, 0.28, 0.22, 0.13, white, 0.02, 0));
  } else if (score === 1) {
    g.add(rect(-0.065, -0.04, 0.065, 0.32, white, 0.02, 0));
    g.add(disc(0.08, white, 0, -0.21, 0.02, 0, 16));
  } else {
    g.add(segment(-0.22, -0.22, 0.22, 0.22, 0.13, white, 0.02, 0));
    g.add(segment(-0.22, 0.22, 0.22, -0.22, 0.13, white, 0.02, 0));
  }
  fade(g, 0);
  return g;
}

// ---------- Panggung ----------

export function createStage(container) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'stage-canvas';
  container.replaceChildren(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-HW, HW, HH, -HH, 0.1, 100);
  camera.position.z = 50;
  let view = { hw: HW, hh: HH };
  let world = null;
  let badge = null;
  let raf = 0;
  let last = 0;
  let deadline = 0;
  // Geser kamera agar tokoh berada di area yang tidak tertutup panel soal.
  // fx = porsi lebar kanan yang tertutup, fy = porsi tinggi bawah yang tertutup.
  const inset = { fx: 0, fy: 0 };
  const shift = { x: 0, y: 0 };

  function render() {
    if (!world) return;
    const sh = REDUCED.matches ? 0 : world.shake;
    const t = world.t;
    camera.position.x = world.camX + shift.x + sh * 0.12 * Math.sin(t * 47);
    camera.position.y = CY + shift.y + sh * 0.09 * Math.sin(t * 39 + 1.3);
    camera.rotation.z = sh * 0.008 * Math.sin(t * 31);
    camera.left = -view.hw;
    camera.right = view.hw;
    camera.top = view.hh;
    camera.bottom = -view.hh;
    camera.updateProjectionMatrix();
    if (badge) badge.position.set(world.camX + shift.x + view.hw - 1.0, CY + shift.y + view.hh - 1.0, 9);
    renderer.setClearColor(world.sky);
    renderer.render(scene, camera);
  }

  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    view = aspect > HW / HH ? { hw: HH * aspect, hh: HH } : { hw: HW, hh: HW / aspect };
    if (!raf) snapShift();
    render();
  }

  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    world.step(dt);
    const k = 1 - Math.exp(-3 * dt);
    shift.x += (view.hw * inset.fx - shift.x) * k;
    shift.y += (-view.hh * inset.fy - shift.y) * k;
    if (world.t < deadline) {
      raf = requestAnimationFrame(loop);
    } else {
      world.shake = 0;
      world.shakeTarget = 0;
    }
    render();
  }

  // sec = lama animasi berjalan; still = posisi akhir yang ditampilkan bila gerak dikurangi.
  function run(sec, still) {
    cancelAnimationFrame(raf);
    raf = 0;
    if (REDUCED.matches) {
      world.advance(still);
      snapShift();
      render();
      return;
    }
    deadline = world.t + sec;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function snapShift() {
    shift.x = view.hw * inset.fx;
    shift.y = -view.hh * inset.fy;
  }

  function setWorld(key) {
    if (world) {
      scene.remove(world.group);
      disposeTree(world.group);
    }
    badge = null;
    world = new World(key);
    SITUATIONS[key](world);
    world.camX = world.camTarget;
    scene.add(world.group);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  return {
    // Atur porsi kanvas yang tertutup panel; kamera bergeser halus ke posisi baru.
    frame(fx = 0, fy = 0) {
      inset.fx = fx;
      inset.fy = fy;
      if (!raf || REDUCED.matches) {
        snapShift();
        render();
      }
    },
    situation(key) {
      setWorld(SITUATIONS[key] ? key : 'quake');
      snapShift();
      run(30, 2.5);
    },
    outcome(anim, score) {
      const o = OUTCOMES[anim];
      if (!o) return 0;
      if (!world || !o.from.includes(world.key)) {
        setWorld(o.from[0]);
        world.advance(3);
      }
      world.clearEvents();
      // Panel soal sudah keluar: adegan hasil memakai seluruh lebar kanvas.
      inset.fx = 0;
      inset.fy = 0;
      const dur = o.run(world);
      badge = makeBadge(score);
      world.add(badge);
      world.tween(dur, 0.45, (k) => {
        fade(badge, k);
        badge.scale.setScalar(0.85 + 0.15 * k);
      });
      run(dur + 6, dur + 0.6);
      // Detik hingga adegan hasil selesai (0 bila gerak dikurangi).
      return REDUCED.matches ? 0 : dur + 0.6;
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    dispose() {
      this.stop();
      ro.disconnect();
      if (world) disposeTree(world.group);
      renderer.dispose();
      canvas.remove();
    },
  };
}
