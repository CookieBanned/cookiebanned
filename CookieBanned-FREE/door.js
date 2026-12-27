// The club door: a street at night, a neon sign, the doorman, and whoever tries to get past him.
// Used by the welcome page and by Door Cam. Needs cast.js.
//   const door = new Door(canvas, { sign: 'your browser' })
//   door.send({ kind: 'ad', name: 'Zedo' })     somebody walks up and gets thrown out
class Door {
  constructor(canvas, o = {}) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.back = document.createElement('canvas');
    this.o = { sign: 'your browser', biggest: 4.3, labels: true, says: Door.SAYS, ...o };
    this.sign = this.o.sign; this.t = 0; this.speed = 1; this.line = []; this.crowd = []; this.pops = []; this.w = 0; this.thrown = 0;
    this.thrownAt = this.spawnAt = this.lastSay = -9; this.speech = null; this.mood = null; this.prev = 0;
    this.rnd = dice(Math.floor(Math.random() * 1e6) + 1);
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    new ResizeObserver(() => this.fit()).observe(canvas);
    this.fit();
    if (!this.calm) requestAnimationFrame((n) => this.frame(n));
  }
  static SAYS = ['Banned.', 'No.', 'Nope.', 'Not tonight.', 'Out.', 'Your name’s not down.', 'We’re full.', 'Wrong club.', 'Again? No.', 'Private party.', 'Try next door.'];
  // How tall everybody is, in their own drawing units (for the name tag above their head).
  static TALL = { tracker: 118, pixel: 92, ad: 112, peeper: 104, junk: 100, banner: 112, letter: 104, bell: 118, preroll: 116, faker: 112, wall: 112, zombie: 110 };
  static SIZE = { tracker: 0.43, pixel: 0.46, ad: 0.5, peeper: 0.52, junk: 0.5, banner: 0.5, letter: 0.52, bell: 0.46, preroll: 0.48, faker: 0.5, wall: 0.5, zombie: 0.46 };

  get idle() { return !this.crowd.length && !this.line.length && !this.pops.length; }
  say(s, secs = 1.25) { this.speech = { s, t: this.t, secs }; this.lastSay = this.t; if (this.calm) this.paint(0); }
  send(p) {
    if (this.calm) return;
    const same = p.name && this.line.find((q) => q.name === p.name);
    if (same) same.n++;
    else if (this.line.length < 30) this.line.push({ n: 1, name: '', ...clothes(p.name || p.kind, p.kind), ...p });
  }

  fit() {
    const r = this.c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const d = (this.d = Math.min(2, devicePixelRatio || 1));
    this.w = r.width; this.h = r.height;
    this.c.width = this.back.width = Math.round(r.width * d); this.c.height = this.back.height = Math.round(r.height * d);
    this.floor = this.h - 34; this.size = clamp(this.h / 86, 2.6, this.o.biggest);
    this.his = this.o.at ? this.o.at(this.w, this.size) : this.w - Math.max(74, 25 * this.size);
    this.wide = clamp(this.w / 420, 1, 2.3);
    this.street();
    this.paint(0);
  }
  street() {
    const { w, h, floor, size, his, d } = this, c = this.back.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = '#4a1530'; c.fillRect(0, 0, w, h);
    const r = dice(12);
    for (let y = 0, j = 0; y < floor; y += 15, j++) for (let x = -34 + (j % 2) * 17; x < w; x += 34) { c.fillStyle = ['#53193a', '#4d1734', '#5b1c3c', '#46132d'][Math.floor(r() * 4)]; c.fillRect(x + 1, y + 1, 32, 13); }
    const night = c.createLinearGradient(0, 0, Math.min(w * 0.75, his), 0); night.addColorStop(0, 'rgba(20,4,24,.86)'); night.addColorStop(0.55, `rgba(20,4,24,${w > 700 ? 0.78 : 0.5})`); night.addColorStop(1, 'rgba(20,4,24,.12)'); c.fillStyle = night; c.fillRect(0, 0, w, h);
    // the way in
    const dw = 34 * size, dh = Math.min(floor - 58, 50 * size), x = his - dw / 2, y = floor - dh;
    c.fillStyle = '#21030c'; box(c, x - 9, y - 9, dw + 18, dh + 20, [16, 16, 0, 0]); c.fill();
    const glow = c.createLinearGradient(0, y, 0, floor); glow.addColorStop(0, '#ffcf70'); glow.addColorStop(1, '#e2673d'); c.fillStyle = glow; box(c, x, y, dw, dh + 4, [10, 10, 0, 0]); c.fill();
    c.save(); box(c, x, y, dw, dh + 4, [10, 10, 0, 0]); c.clip();
    for (const side of [0, 1]) for (let i = 0; i < 3; i++) { const q = dw * 0.115, px = side ? x + dw - (i + 1) * q : x + i * q, f = c.createLinearGradient(px, 0, px + q, 0); f.addColorStop(0, '#6d0a22'); f.addColorStop(0.5, '#b8142f'); f.addColorStop(1, '#6d0a22'); c.fillStyle = f; c.fillRect(px, y, q + 0.6, dh + 6); }
    c.restore();
    const lamp = c.createRadialGradient(his, floor - 60, 10, his, floor - 40, Math.min(w, 700) * 0.6); lamp.addColorStop(0, 'rgba(255,190,110,.34)'); lamp.addColorStop(1, 'rgba(255,160,90,0)'); c.fillStyle = lamp; c.fillRect(0, 0, w, h);
    // the red carpet
    c.fillStyle = '#21030c'; c.fillRect(0, floor, w, h - floor); c.fillStyle = '#8f1230'; c.beginPath(); c.moveTo(0, floor + 7); c.lineTo(w, floor + 3); c.lineTo(w, floor + 26); c.lineTo(0, floor + 30); c.fill(); c.fillStyle = '#f5b83d'; c.beginPath(); c.moveTo(0, floor + 7); c.lineTo(w, floor + 3); c.lineTo(w, floor + 5.4); c.lineTo(0, floor + 9.4); c.fill();
  }
  // The neon sign over the door.
  neon() {
    const { g, w, his, floor, size, t, sign } = this, max = Math.min(w - 26, 78 * size), font = (n) => `400 ${n}px ${FAT}`;
    let fs = Math.round(clamp(size * 6.4, 20, 32)); while (fs > 12 && wide(g, sign, font(fs)) > max) fs--;
    const sw = wide(g, sign, font(fs)), x = clamp(his, sw / 2 + 16, w - sw / 2 - 16), y = Math.max(66, floor - 50 * size - 24), off = Math.sin(t * 1.3) > 0.985;
    g.save(); g.shadowColor = '#ff5d8a'; g.shadowBlur = off ? 0 : 14; words(g, sign, x, y, font(fs), off ? '#a8506c' : '#ffd6e2', 'center'); g.restore();
  }

  paint(dt) {
    if (!this.w) return;
    const { g, d, w, h, size, his, floor, crowd, line, pops, rnd } = this;
    this.t += dt; const t = this.t;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.back, 0, 0); g.setTransform(d, 0, 0, d, 0, 0);
    this.neon();
    const k = size / 3.2, gate = his - 21 * size;
    if (line.length && t - this.spawnAt > clamp(0.52 - line.length * 0.05, 0.13, 0.52)) { this.spawnAt = t; crowd.push({ ...line.shift(), x: -46, y: floor + 6 + rnd() * 12, v: (185 + Math.min(12, line.length) * 20) * this.wide, run: true, r: 0 }); }
    const next = crowd.reduce((m, c) => (c.run && c.x > m ? c.x : m), -99), near = next > gate - 130 * this.wide, busy = t - this.thrownAt < 0.26, m = this.mood;
    g.save(); g.translate(his, floor + 14); shadow(g, 15 * size, 0.45); g.restore();
    doorman(g, {
      x: his, y: floor + 14, s: size, t, look: busy ? [-1, -0.5] : near ? [-0.9, 0.25] : m ? m.look || [-0.4, 0] : [Math.sin(t * 0.5) * 0.6, 0],
      arms: busy ? [ARMS.fling, ARMS.hip] : near ? [ARMS.stop, ARMS.hip] : m ? m.arms : [ARMS.folded, ARMS.folded],
      mouth: busy ? 'grr' : m && !near ? m.mouth : 'flat', brow: busy || near ? 1 : 0, lean: busy ? -0.09 : 0,
    });
    crowd.sort((a, b) => a.y - b.y);
    for (let i = crowd.length; i--;) {
      const c = crowd[i], s = (Door.SIZE[c.kind] || 0.48) * k * 1.05;
      if (c.run) {
        c.x += c.v * dt;
        if (c.x >= gate) {
          Object.assign(c, { run: false, vx: -(250 + rnd() * 190) * this.wide, vy: -(330 + rnd() * 170) * Math.min(1.35, this.wide), spin: -(6 + rnd() * 7) });
          this.thrownAt = t; this.thrown += c.n; pops.push({ x: gate + 6, y: c.y - 46 * k, t });
          if (t - this.lastSay > 2.2) this.say(this.o.says[Math.floor(rnd() * this.o.says.length)]);
          if (this.o.onThrow) this.o.onThrow(c);
        }
        g.save(); g.translate(c.x, c.y); shadow(g, 40 * s, 0.4); g.scale(s, s); CAST[c.kind](g, t + c.seed, { look: [0.8, -0.1], step: (t * 2.2 + c.seed) % 1, tint: c.tint, tag: c.tag }); g.restore();
        if (c.name && this.o.labels) {
          const label = c.n > 1 ? `${c.name} ×${c.n}` : c.name; g.font = `700 12.5px ${UI}`;
          const lw = Math.min(170, g.measureText(label).width) + 14, lx = clamp(c.x, lw / 2 + 4, w - lw / 2 - 4), ly = c.y - (Door.TALL[c.kind] || 104) * s - 22;
          box(g, lx - lw / 2, ly, lw, 20, 6); g.fillStyle = '#ffe9cf'; g.fill(); g.fillStyle = INK; g.textAlign = 'center'; g.fillText(label, lx, ly + 14.4, 170);
        }
      } else {
        c.vy += 820 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.r += c.spin * dt;
        if (c.x < -140 || c.y > h + 160) { crowd.splice(i, 1); continue; }
        g.save(); g.translate(c.x, c.y - 48 * s); g.rotate(c.r); g.scale(s, s); g.translate(0, 50); CAST[c.kind](g, t, { look: [Math.sin(t * 21), Math.cos(t * 21)], tint: c.tint, tag: c.tag }); g.restore();
      }
    }
    for (let i = pops.length; i--;) { const p = pops[i], a = (t - p.t) / 0.2; if (a > 1) { pops.splice(i, 1); continue; } g.save(); g.translate(p.x, p.y); g.globalAlpha = 1 - a; g.fillStyle = '#fff3a8'; g.beginPath(); for (let j = 0; j < 20; j++) { const q = j / 20 * 6.283, r = (j % 2 ? 13 : 34) * (0.5 + a) * (size / 3.2); g.lineTo(Math.cos(q) * r, Math.sin(q) * r); } g.fill(); g.restore(); }
    const say = this.speech;
    if (say && (t - say.t < say.secs || this.calm)) { const fs = clamp(size * 4.6, 17, 22); g.font = `400 ${fs}px ${FAT}`; const sw = g.measureText(say.s).width; bubble(g, say.s, clamp(his - 12 * size - sw / 2, sw / 2 + 18, w - sw / 2 - 18), floor - 38 * size, fs, his - 5 * size, floor - 26 * size); }
    if (this.o.onIdle && this.idle) this.o.onIdle();
  }
  frame(now) {
    requestAnimationFrame((n) => this.frame(n));
    // Nothing going on: 20 pictures a second are plenty, and kinder to the battery.
    if (this.idle && now - this.prev < 48) return;
    const dt = Math.min(0.05, (now - (this.prev || now)) / 1000) * this.speed;
    this.prev = now;
    this.paint(dt);
  }
}
