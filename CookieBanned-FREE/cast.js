/* ------------------------------------------------------------------
   THE CAST
   Everyone who works at, or gets thrown out of, CookieBanned.
   Each one is a function that draws on a canvas with its feet at 0,0
   and stands about 100 units tall. Used by the website and the
   extension, so they always look the same.
   ------------------------------------------------------------------ */
const INK = '#21151b', VELVET = '#b8142f', VELVET_D = '#7d0b22', VELVET_L = '#f0788a', GOLD = '#f5b83d', GOLD_D = '#a96f0d',
  COOKIE = '#c6843f', CRUST = '#8b5a2b', CHIP = '#4a2c17', CREAM = '#fff3e2', BLUE = '#1f6bff', BLUE_D = '#0d47c4',
  PURPLE = '#5b2d8c', PURPLE_D = '#3f1c66', LIME = '#c6f04a', LIME_D = '#7da312', PINK = '#ff9fb4';
const FAT = '"Bagel Fat One", Rubik, "Arial Black", sans-serif', UI = 'Rubik, "Segoe UI", system-ui, sans-serif', LOUD = '"Dela Gothic One", "Bagel Fat One", "Arial Black", sans-serif';
const CHIPS = [[-0.34, -0.5, 0.13], [0.3, -0.62, 0.1], [-0.72, -0.1, 0.1], [0.74, 0.02, 0.1], [-0.52, 0.4, 0.12], [0.5, 0.36, 0.12]];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, k) => a + (b - a) * k;
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const inOut = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const back = (t) => { t = clamp(t, 0, 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };

/* A random number maker that always gives the same numbers for the same seed. */
function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Older browsers can't draw rounded boxes yet, so teach them. */
for (const kind of [CanvasRenderingContext2D, Path2D]) if (!kind.prototype.roundRect) kind.prototype.roundRect = function (x, y, w, h, r) {
  const [a, b = a, c = a, d = b] = (Array.isArray(r) ? r : [r || 0]).map((q) => Math.min(q, w / 2, h / 2));
  this.moveTo(x + a, y); this.arcTo(x + w, y, x + w, y + h, b); this.arcTo(x + w, y + h, x, y + h, c); this.arcTo(x, y + h, x, y, d); this.arcTo(x, y, x + w, y, a); this.closePath();
};

function shape(draw) { const p = new Path2D(); draw(p); return p; }
function box(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r || 0); }
function words(g, s, x, y, font, color, align) { g.font = font; g.fillStyle = color; g.textAlign = align || 'left'; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); }
function wide(g, s, font) { g.font = font; return g.measureText(s).width; }

/* Fill a shape so it looks solid: light comes from the top left, so the bottom right edge is darker. */
function solid(g, p, base, shade, d = 5) {
  g.save(); g.clip(p); g.fillStyle = shade; g.fill(p); g.translate(-d, -d * 0.8); g.fillStyle = base; g.fill(p); g.restore();
}
function edge(g, p, color, w) { g.strokeStyle = color; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(p); }
function shadow(g, w, k = 0.28) { g.fillStyle = `rgba(33,12,20,${k})`; g.beginPath(); g.ellipse(0, 0, w, w * 0.16, 0, 0, 7); g.fill(); }

/* Two little legs. step runs up while walking and stays 0 when standing still. */
function legs(g, x, y, color, w, step, foot = 6) {
  g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  for (const q of [-1, 1]) { const k = Math.sin(step * 6.283) * q, fx = x * q + k * w * 1.5, fy = -w / 2 - Math.max(0, k) * w * 0.9; g.moveTo(x * q, y); g.lineTo(fx, fy); g.lineTo(fx + foot, fy); }
  g.stroke();
}
/* A cartoon eye. look is where it is looking, -1 to 1 each way. */
function eye(g, x, y, r, look, ring, shut) {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  if (ring) { g.strokeStyle = ring; g.lineWidth = r * 0.3; g.stroke(); }
  g.fillStyle = INK;
  if (shut) { g.fillRect(x - r * 0.6, y - r * 0.12, r * 1.2, r * 0.24); return; }
  g.beginPath(); g.arc(x + look[0] * r * 0.42, y + look[1] * r * 0.42, r * 0.46, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x + look[0] * r * 0.42 - r * 0.16, y + look[1] * r * 0.42 - r * 0.18, r * 0.15, 0, 7); g.fill();
}
const NOLOOK = [0, 0];
const blinks = (t, seed) => (t * 0.55 + seed) % 2.6 < 0.09;

function cookiePath(g, x, y, r) {
  // A bite out of the top right corner.
  const a = -0.72, d = r * 1.03, br = r * 0.42, bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d;
  const q = Math.acos((d * d + r * r - br * br) / (2 * d * r)), u = Math.acos((d * d + br * br - r * r) / (2 * d * br));
  g.beginPath(); g.arc(x, y, r, a + q, a - q + 6.2832); g.arc(bx, by, br, a + 3.1416 + u, a + 3.1416 - u, true); g.closePath();
}

/* ------------------------------------------------------------------
   OUR MAN ON THE DOOR
   arms: [left, right], each a pose from ARMS (or a mix of two).
   ------------------------------------------------------------------ */
const ARMS = {
  folded: { a: [21, 10.5, 13.5, 16.6, 4.6, 15.4], hand: 'fold' },
  down: { a: [20.5, 9, 21.5, 14, 19, 19.5], hand: 'fist' },
  hip: { a: [27, 9, 26, 17, 16.5, 16.5], hand: 'fist' },
  stop: { a: [23, 9, 28, 4, 27, -4], hand: 'palm' },
  windup: { a: [24, 6, 27, -5, 21, -14], hand: 'fist' },
  fling: { a: [22, 3, 29, -3, 37, -9], hand: 'open' },
  point: { a: [21, 7, 28, 6, 35, 3], hand: 'point' },
  thumb: { a: [22, 11, 28, 12, 27, 4], hand: 'thumb' },
  ear: { a: [23, 8, 26, 0, 18.4, -4.2], hand: 'fist' }
};
function between(p, q, k) { return { a: p.a.map((v, i) => mix(v, q.a[i], k)), hand: k < 0.5 ? p.hand : q.hand }; }

function glove(g, x, y, dir, kind) {
  g.save(); g.translate(x, y); g.fillStyle = COOKIE; g.strokeStyle = CRUST; g.lineWidth = 0.9; g.lineJoin = 'round'; g.lineCap = 'round';
  if (kind === 'palm') {
    g.beginPath(); for (let i = -1.5; i < 2; i++) { g.moveTo(i * 2.1 - 1, -1); g.lineTo(i * 2.1 - 1, -6.4 + Math.abs(i) * 0.7); g.arc(i * 2.1, -6.4 + Math.abs(i) * 0.7, 1, 3.1416, 0); g.lineTo(i * 2.1 + 1, -1); } g.fill(); g.stroke();
    g.beginPath(); g.ellipse(-dir * 4.4, -0.6, 1.3, 2.5, dir * 0.6, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(-4.3, -3.4, 8.6, 7.4, 3); g.fill(); g.stroke(); g.fillRect(-3.4, -3.9, 6.8, 2);
  } else if (kind === 'point') {
    g.beginPath(); g.roundRect(dir > 0 ? 0 : -8.4, -2.6, 8.4, 2.6, 1.3); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, 0, 3.7, 3.2, 0, 0, 7); g.fill(); g.stroke();
  } else if (kind === 'thumb') {
    g.beginPath(); g.roundRect(-1.4, -7.2, 2.9, 6.6, 1.4); g.fill(); g.stroke(); g.beginPath(); g.roundRect(-3.9, -2.7, 7.8, 6.4, 2.6); g.fill(); g.stroke();
    g.lineWidth = 0.6; g.beginPath(); for (const q of [-0.6, 1.2]) { g.moveTo(-dir * 0.4, q); g.lineTo(-dir * 3.5, q); } g.stroke();
  } else if (kind === 'hush') {
    // one finger over the lips
    g.beginPath(); g.roundRect(-10.6, -11.2, 3.3, 12, 1.6); g.fill(); g.stroke(); g.beginPath(); g.roundRect(-11.4, -1.6, 8.6, 6.6, 2.9); g.fill(); g.stroke(); g.fillRect(-10, -2.4, 2.2, 2); g.lineWidth = 0.6; g.beginPath(); for (const q of [0.6, 2.4]) { g.moveTo(-10.6, q); g.lineTo(-7, q); } g.stroke();
  } else if (kind === 'open') {
    g.beginPath(); for (const q of [-0.7, -0.1, 0.5]) { const c = Math.cos(q) * dir, s = Math.sin(q); g.moveTo(0, 0); g.lineTo(c * 7, s * 7); } g.lineWidth = 3.6; g.stroke(); g.strokeStyle = COOKIE; g.lineWidth = 2; g.stroke();
    g.strokeStyle = CRUST; g.lineWidth = 0.9; g.beginPath(); g.arc(0, 0, 3.5, 0, 7); g.fill(); g.stroke(); g.fillRect(dir > 0 ? 1 : -3.4, -1.8, 2.4, 3.4);
  } else {
    g.beginPath(); g.ellipse(0, 0, 3.7, 3.3, 0, 0, 7); g.fill(); g.stroke(); g.lineWidth = 0.6; g.beginPath(); for (const q of [-1, 0.6]) { g.moveTo(dir * 0.6, q); g.lineTo(dir * 3, q); } g.stroke();
  }
  g.restore();
}

/* o: { x, y, s, t, look:[x,y], arms:[left,right], lean, mouth:'flat'|'smile'|'oh'|'grr', brow:0..1, step, plain } */
function doorman(g, o) {
  const r = 17, t = o.t || 0, [lx, ly] = o.look || NOLOOK, breath = o.step ? 0 : Math.sin(t * 1.7) * 0.35, hop = o.step ? Math.abs(Math.sin(o.step * 6.283)) * 2.4 : 0;
  g.save(); g.translate(o.x || 0, o.y || 0); g.scale(o.s || 1, o.s || 1); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = 5.6; g.beginPath();
  if (!o.head) for (const q of [-1, 1]) { const k = o.step ? Math.sin(o.step * 6.283) * q : 0; g.moveTo(q * 5.5, -9 - hop); g.lineTo(q * 5.5 + k * 6, -2.2 - Math.max(0, k) * 3); g.lineTo(q * 5.5 + k * 6 + 2.8, -1.8 - Math.max(0, k) * 3); } g.stroke();
  g.translate(0, -23 - hop + breath * 0.4); g.rotate(o.lean || 0);

  // the cookie
  cookiePath(g, 0, 0, r); g.fillStyle = COOKIE; g.fill(); g.save(); g.clip();
  g.fillStyle = 'rgba(90,45,15,.2)'; g.beginPath(); g.arc(7, 7, 21, 0, 7); g.arc(-4, -5, 20, 0, 7, true); g.fill();
  const q = g.createRadialGradient(-6, -8, 2, -2, -2, 21); q.addColorStop(0, '#e6ac66'); q.addColorStop(0.6, 'rgba(214,150,80,.55)'); q.addColorStop(1, 'rgba(120,66,24,.45)'); g.fillStyle = q; g.fillRect(-20, -20, 40, 40);
  if (!o.plain) { const d = dice(4); for (let i = 0; i < 90; i++) { const a = d() * 6.28, m = Math.sqrt(d()) * 16.4; g.fillStyle = d() < 0.5 ? 'rgba(104,58,22,.4)' : 'rgba(255,221,166,.42)'; g.beginPath(); g.arc(Math.cos(a) * m, Math.sin(a) * m, 0.16 + d() * 0.3, 0, 7); g.fill(); } }
  g.fillStyle = CHIP; for (const [a, b, c] of CHIPS) { g.beginPath(); g.arc(a * r + lx * 1.4, b * r, c * r * 1.25, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,220,180,.4)'; for (const [a, b, c] of CHIPS) { g.beginPath(); g.ellipse(a * r + lx * 1.4 - c * 6, b * r - c * 7, c * 6, c * 3.4, -0.6, 0, 7); g.fill(); }

  // the suit
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-7, 5); g.lineTo(7, 5); g.lineTo(0, 18); g.fill();
  g.fillStyle = INK; g.beginPath(); g.moveTo(-22, 5); g.quadraticCurveTo(-13, 7.5, -7, 4.6); g.lineTo(0, 17); g.lineTo(7, 4.6); g.quadraticCurveTo(13, 7.5, 22, 5); g.lineTo(22, 22); g.lineTo(-22, 22); g.fill();
  g.strokeStyle = '#4c3a45'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-9.5, 5.4); g.lineTo(-6.4, 9.6); g.lineTo(-8.4, 10); g.lineTo(-0.6, 17); g.moveTo(9.5, 5.4); g.lineTo(6.4, 9.6); g.lineTo(8.4, 10); g.lineTo(0.6, 17); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(9, 10.4); g.lineTo(12.6, 9.6); g.lineTo(12.4, 7.6); g.lineTo(11.2, 8.8); g.lineTo(10.4, 7.4); g.lineTo(9.6, 9); g.fill();
  g.strokeStyle = '#d9ccd2'; g.lineWidth = 0.3; g.beginPath(); g.moveTo(0, 9); g.lineTo(0, 15.6); g.stroke(); g.fillStyle = INK; for (const y of [10.6, 13]) { g.beginPath(); g.arc(0, y, 0.45, 0, 7); g.fill(); }
  g.restore();
  cookiePath(g, 0, 0, r); g.strokeStyle = CRUST; g.lineWidth = 1.3; g.stroke();

  // bow tie
  g.fillStyle = VELVET; g.beginPath(); g.moveTo(lx, 6); g.lineTo(-6 + lx, 2.6); g.quadraticCurveTo(-5.2 + lx, 6, -6 + lx, 9.4); g.closePath(); g.moveTo(lx, 6); g.lineTo(6 + lx, 2.6); g.quadraticCurveTo(5.2 + lx, 6, 6 + lx, 9.4); g.closePath(); g.fill();
  g.fillStyle = '#8f1230'; g.beginPath(); g.moveTo(lx - 1, 6); g.lineTo(-5.6 + lx, 7.2); g.lineTo(-6 + lx, 9.4); g.closePath(); g.moveTo(lx + 1, 6); g.lineTo(5.6 + lx, 7.2); g.lineTo(6 + lx, 9.4); g.closePath(); g.fill();
  g.fillStyle = '#d02440'; g.beginPath(); g.arc(lx, 6, 1.9, 0, 7); g.fill();

  // sunglasses
  const gx = lx * 3, gy = -5.5 + ly * 1.6;
  g.fillStyle = '#0d070b'; g.fillRect(-16, gy - 2.4, 32, 1.8);
  box(g, gx - 11.6, gy - 3.8, 10.4, 7.8, 3); g.fill(); box(g, gx + 1.2, gy - 3.8, 10.4, 7.8, 3); g.fill(); g.fillRect(gx - 2, gy - 3, 4, 2);
  g.save(); g.beginPath(); g.roundRect(gx - 11.6, gy - 3.8, 10.4, 7.8, 3); g.roundRect(gx + 1.2, gy - 3.8, 10.4, 7.8, 3); g.clip();
  const f = g.createLinearGradient(0, gy - 4, 0, gy + 4); f.addColorStop(0, '#3a2a35'); f.addColorStop(1, '#0d070b'); g.fillStyle = f; g.fillRect(-20, gy - 4, 40, 9);
  g.fillStyle = 'rgba(255,196,110,.32)'; g.beginPath(); g.ellipse(gx - 6.4, gy + 4.6, 6, 2.6, 0, 0, 7); g.ellipse(gx + 6.4, gy + 4.6, 6, 2.6, 0, 0, 7); g.fill(); g.restore();
  g.fillStyle = 'rgba(255,255,255,.4)'; for (const p of [-9.6, 3.2]) { g.beginPath(); g.moveTo(gx + p, gy + 1.8); g.lineTo(gx + p + 2.9, gy - 2.6); g.lineTo(gx + p + 4.4, gy - 2.6); g.lineTo(gx + p + 1.5, gy + 1.8); g.fill(); }
  // eyebrows, only when he means it
  if (o.brow) { g.strokeStyle = CHIP; g.lineWidth = 1.7; g.beginPath(); for (const p of [-1, 1]) { g.moveTo(gx + p * 10.6, gy - 6 - o.brow * 0.8); g.lineTo(gx + p * 3, gy - 5.6 + o.brow * 0.9); } g.stroke(); }

  // mouth
  const m = lx * 2; g.strokeStyle = CHIP; g.lineWidth = 1.5; g.beginPath();
  if (o.mouth === 'oh') { g.fillStyle = CHIP; g.ellipse(m, 1.5, 1.9, 2.1, 0, 0, 7); g.fill(); } else if (o.mouth === 'smile') { g.arc(m, -0.4, 3.4, 0.3, 2.84); g.stroke(); }
  else if (o.mouth === 'grr') { box(g, m - 4, -0.4, 8, 3.8, 1.6); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.2; g.stroke(); g.lineWidth = 0.7; g.beginPath(); g.moveTo(m - 4, 1.5); g.lineTo(m + 4, 1.5); for (const p of [-2, 0, 2]) { g.moveTo(m + p, -0.4); g.lineTo(m + p, 3.4); } g.stroke(); }
  else { g.moveTo(m - 2.9, 1.6); g.lineTo(m + 2.9, 1.1); g.stroke(); }

  // earpiece
  g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-15.6, -4); g.bezierCurveTo(-19.5, -1, -13.5, 0.5, -17, 3); g.bezierCurveTo(-19.5, 5, -14.5, 5.5, -16, 8); g.stroke();

  if (o.head) { g.restore(); return; }
  // arms
  const A = o.arms || [ARMS.folded, ARMS.folded], order = A[0].hand === 'fold' ? [0, 1] : [1, 0];
  for (const i of order) {
    const d = i ? 1 : -1, [x1, y1, x2, y2, hx, hy] = A[i].a, b = breath, line = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(d * 14.6, 6.4); g.bezierCurveTo(d * x1, y1 + b, d * x2, y2 + b, d * hx, hy + b); g.stroke(); };
    line('#4c3a45', 6.6); line(INK, 5.8);
    const vx = hx - x2, vy = hy - y2, l = Math.hypot(vx, vy) || 1, ux = vx / l, uy = vy / l;
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'butt'; g.beginPath(); g.moveTo(d * (hx - ux * 0.2), hy + b - uy * 0.2); g.lineTo(d * (hx + ux * 1.3), hy + b + uy * 1.3); g.stroke(); g.lineCap = 'round';
    if (A[i].hand !== 'fold') glove(g, d * (hx + ux * 3.6), hy + b + uy * 3.6, d, A[i].hand);
  }
  if (A[0].hand === 'fold' && A[1].hand === 'fold') {
    for (const d of [1, -1]) { g.fillStyle = COOKIE; g.strokeStyle = CRUST; g.lineWidth = 0.9; g.beginPath(); g.ellipse(d * 1.5, 15.3 + breath, 3.6, 2.9, d * 0.2, 0, 7); g.fill(); g.stroke(); }
    g.lineWidth = 0.6; g.beginPath(); for (const p of [-0.6, 0.6, 1.8]) { g.moveTo(-3.8, 15.3 + breath + p); g.lineTo(-1.6, 15.2 + breath + p * 1.1); } g.stroke();
  }
  g.restore();
}

/* Just his face, for the logo and small places. */
function doormanHead(g, x, y, s, look, mouth, brow) { doorman(g, { x, y: y + 23.6 * s, s, look, mouth, brow, head: true, plain: true }); }

/* ------------------------------------------------------------------
   THE PEOPLE HE THROWS OUT
   Every function takes (g, t, o): t is the time in seconds and
   o = { look:[x,y], step } for where it looks and how it walks.
   ------------------------------------------------------------------ */
const CAST = {
  /* The cookie banner: all smiles, wants you to press the big button. */
  banner(g, t, o = {}) {
    const L = o.look || NOLOOK, b = Math.sin(t * 5) * 0.8;
    legs(g, 26, -18, BLUE_D, 7, o.step || 0);
    g.save(); g.translate(0, -58 + b); g.rotate(Math.sin(t * 2.6) * 0.02);
    // an arm offering a cookie
    g.strokeStyle = BLUE_D; g.lineWidth = 6; g.beginPath(); g.moveTo(58, 8); g.quadraticCurveTo(76, 14, 80, -4 + Math.sin(t * 5) * 3); g.stroke();
    g.save(); g.translate(82, -14 + Math.sin(t * 5) * 3); g.scale(0.62, 0.62); cookiePath(g, 0, 0, 17); g.fillStyle = '#e0a458'; g.fill(); g.strokeStyle = CRUST; g.lineWidth = 2.4; g.stroke(); g.fillStyle = CHIP; for (const [p, q, c] of CHIPS) { g.beginPath(); g.arc(p * 17, q * 17, c * 21, 0, 7); g.fill(); } g.restore();
    const p = shape((s) => s.roundRect(-66, -42, 132, 84, 13)); solid(g, p, '#ffffff', '#d5dbea', 5); edge(g, p, INK, 3);
    words(g, 'We value your privacy', 0, -20, `800 10.6px ${UI}`, INK, 'center');
    g.fillStyle = '#c9cfdd'; box(g, -52, -12, 104, 4.4, 2); g.fill(); box(g, -52, -4.6, 82, 4.4, 2); g.fill();
    const k = shape((s) => s.roundRect(-52, 5, 72, 26, 8)); solid(g, k, BLUE, BLUE_D, 3); words(g, 'Accept all', -16, 22.4, `800 12px ${UI}`, '#fff', 'center');
    words(g, 'reject', 40, 21, `500 7.4px ${UI}`, '#a5adbf', 'center'); g.fillStyle = '#a5adbf'; g.fillRect(30, 23, 20, 0.7);
    for (const q of [-15, 15]) eye(g, q, -46, 11.5, L, INK, blinks(t, 0.4));
    g.restore();
  },

  /* The tracker: long coat, low hat, writes everything down. */
  tracker(g, t, o = {}) {
    const L = o.look || NOLOOK, b = Math.sin(t * 3) * 0.7, [C, D, E, F] = o.tint || [PURPLE, PURPLE_D, '#6f3ba8', '#2a1048'];
    legs(g, 11, -10, INK, 8, o.step || 0);
    g.save(); g.translate(0, b);
    const coat = shape((s) => { s.moveTo(-20, -66); s.quadraticCurveTo(-34, -60, -36, -44); s.lineTo(-39, -7); s.quadraticCurveTo(-20, -1, 0, -5); s.quadraticCurveTo(20, -1, 39, -7); s.lineTo(36, -44); s.quadraticCurveTo(34, -60, 20, -66); s.closePath(); });
    solid(g, coat, C, D, 8); edge(g, coat, INK, 3);
    g.strokeStyle = D; g.lineWidth = 3; g.beginPath(); g.moveTo(3, -58); g.lineTo(1, -5); g.moveTo(-33, -30); g.quadraticCurveTo(0, -24, 34, -30); g.stroke();
    g.fillStyle = GOLD; box(g, -5, -32, 11, 9, 2); g.fill(); g.fillStyle = D; box(g, -2, -29.5, 5, 4, 1); g.fill();
    g.fillStyle = F; for (const y of [-48, -16]) for (const x of [-9, 11]) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
    // turned-up collar and a face that is mostly shadow
    const face = shape((s) => s.roundRect(-17, -86, 34, 27, 9)); g.fillStyle = '#1c0b2e'; g.fill(face);
    g.fillStyle = '#ff5a4e'; for (const q of [-8, 6]) { box(g, q + L[0] * 3 - 3, -78 + L[1] * 2, 8, blinks(t, 1.3) ? 1 : 5, 2); g.fill(); }
    const col = shape((s) => { s.moveTo(-24, -76); s.lineTo(-4, -56); s.lineTo(-13, -50); s.lineTo(-27, -62); s.closePath(); s.moveTo(24, -76); s.lineTo(4, -56); s.lineTo(13, -50); s.lineTo(27, -62); s.closePath(); }); g.fillStyle = E; g.fill(col); edge(g, col, INK, 2.4);
    const hat = shape((s) => { s.moveTo(-22, -86); s.quadraticCurveTo(-21, -110, -10, -109); s.quadraticCurveTo(0, -104, 10, -109); s.quadraticCurveTo(21, -110, 22, -86); s.closePath(); }), brim = shape((s) => s.ellipse(0, -85, 37, 7.6, -0.03, 0, 7));
    solid(g, hat, D, F, 6); edge(g, hat, INK, 3); g.save(); g.clip(hat); g.fillStyle = VELVET; g.fillRect(-26, -96, 52, 7); g.restore(); solid(g, brim, D, F, 3); edge(g, brim, INK, 3);
    // the notebook
    g.save(); g.translate(27, -44); g.rotate(-0.14 + Math.sin(t * 9) * 0.02); const pad = shape((s) => s.roundRect(-11, -14, 22, 28, 2.5)); solid(g, pad, '#ffe36e', '#d9b21f', 3); edge(g, pad, INK, 2.4); g.fillStyle = '#9a7a00'; for (let i = 0; i < 4; i++) g.fillRect(-7, -7 + i * 5, i === 3 ? 8 : 14, 1.8); g.fillStyle = INK; g.fillRect(-9, -16, 18, 4); g.restore();
    g.strokeStyle = C; g.lineWidth = 9; g.beginPath(); g.moveTo(-30, -48); g.quadraticCurveTo(-22, -30, 6, -40); g.stroke(); g.fillStyle = '#1c0b2e'; g.beginPath(); g.arc(9, -41, 5.4, 0, 7); g.fill();
    g.save(); g.translate(14, -44); g.rotate(0.7 + Math.sin(t * 14) * 0.16); g.fillStyle = GOLD; g.fillRect(-1.8, -13, 3.6, 16); g.fillStyle = INK; g.fillRect(-1.8, 3, 3.6, 3); g.restore();
    g.restore();
  },

  /* The ad: a loud price burst that never stops shouting. */
  ad(g, t, o = {}) {
    const L = o.look || NOLOOK, yell = Math.abs(Math.sin(t * 7));
    legs(g, 14, -20, INK, 7, o.step || 0);
    g.save(); g.translate(0, -60); g.rotate(Math.sin(t * 7) * 0.045); const k = 1 + yell * 0.025; g.scale(k, k);
    const burst = shape((s) => { for (let i = 0; i < 36; i++) { const a = i / 36 * 6.2832 - 1.57, r = i % 2 ? 41 : 50; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.96); } s.closePath(); });
    solid(g, burst, ...(o.tint || [LIME, LIME_D]), 6); edge(g, burst, INK, 3);
    for (const q of [-14, 14]) eye(g, q, -20, 9.5, [L[0], L[1]], INK); g.strokeStyle = INK; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-25, -33); g.lineTo(-8, -28); g.moveTo(25, -33); g.lineTo(8, -28); g.stroke();
    const mouth = shape((s) => s.roundRect(-23, -6, 46, 20 + yell * 10, 10)); g.fillStyle = '#5a0a1f'; g.fill(mouth); g.save(); g.clip(mouth); g.fillStyle = '#fff'; g.fillRect(-23, -6, 46, 5); g.fillStyle = '#e2475d'; g.beginPath(); g.ellipse(0, 20 + yell * 10, 15, 9, 0, 0, 7); g.fill(); g.restore(); edge(g, mouth, INK, 3);
    g.save(); g.translate(30, 34); g.rotate(-0.12); box(g, -31, -10, 62, 20, 4); g.fillStyle = '#ff4f9a'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke(); words(g, o.tag || '99% OFF', 0, 4.8, `800 ${o.tag && o.tag.length > 7 ? 10.4 : 12}px ${UI}`, '#fff', 'center'); g.restore();
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 3; g.globalAlpha = yell; g.beginPath(); for (const [a, b, c, d] of [[-60, -92, -70, -100], [-66, -74, -78, -76], [60, -96, 69, -105], [66, -78, 78, -81]]) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); g.globalAlpha = 1;
  },

  /* The newsletter pop-up: you have been here four seconds. */
  letter(g, t, o = {}) {
    const L = o.look || NOLOOK, b = Math.abs(Math.sin(t * 3)) * 2;
    legs(g, 18, -18, '#a8455c', 7, o.step || 0);
    g.save(); g.translate(0, -54 - b);
    const env = shape((s) => s.roundRect(-52, -36, 104, 72, 8)); solid(g, env, '#ffd9e1', '#f0a3b5', 5); edge(g, env, INK, 3);
    g.strokeStyle = '#e28ea1'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-50, 33); g.lineTo(-14, 4); g.moveTo(50, 33); g.lineTo(14, 4); g.stroke();
    const flap = shape((s) => { s.moveTo(-50, -34); s.lineTo(-4, 6); s.quadraticCurveTo(0, 9, 4, 6); s.lineTo(50, -34); s.closePath(); }); solid(g, flap, '#fff0f3', '#ffd9e1', 3); edge(g, flap, INK, 3);
    g.fillStyle = VELVET; g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 17); g.bezierCurveTo(-15, 6, -11, -7, 0, -1); g.bezierCurveTo(11, -7, 15, 6, 0, 17); g.fill(); g.stroke();
    // big wet eyes
    for (const q of [-24, 24]) { eye(g, q, -14, 12, [L[0] * 0.5, 0.25 + L[1] * 0.4], INK, blinks(t, 2.1)); g.fillStyle = '#fff'; g.beginPath(); g.arc(q + 3.4, -8.4, 1.8, 0, 7); g.fill(); }
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(-37, -29); g.lineTo(-20, -34); g.moveTo(37, -29); g.lineTo(20, -34); g.stroke();
    for (const q of [-1, 1]) { g.strokeStyle = '#a8455c'; g.lineWidth = 6.5; g.beginPath(); g.moveTo(q * 48, 12); g.quadraticCurveTo(q * 40, 34, q * 5, 29 + Math.sin(t * 9)); g.stroke(); }
    for (const q of [1, -1]) { g.fillStyle = '#c75c75'; g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.ellipse(q * 5, 28 + Math.sin(t * 9), 7.4, 6, q * -0.25, 0, 7); g.fill(); g.stroke(); }
    g.restore();
  },

  /* "Allow notifications?" */
  bell(g, t, o = {}) {
    const L = o.look || NOLOOK, r = Math.sin(t * 16) * 0.13 * (0.5 + 0.5 * Math.sin(t * 2.2));
    legs(g, 13, -16, '#8c4a00', 7, o.step || 0);
    g.save(); g.translate(0, -96); g.rotate(r);
    g.fillStyle = INK; g.beginPath(); g.arc(0, 78, 11, 0, 7); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(-1, 77, 7.4, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.arc(0, 2, 7, 3.14, 0); g.stroke();
    const body = shape((s) => { s.moveTo(-9, 5); s.quadraticCurveTo(-35, 10, -37, 46); s.quadraticCurveTo(-38, 60, -48, 66); s.quadraticCurveTo(-50, 74, -42, 74); s.lineTo(42, 74); s.quadraticCurveTo(50, 74, 48, 66); s.quadraticCurveTo(38, 60, 37, 46); s.quadraticCurveTo(35, 10, 9, 5); s.closePath(); });
    solid(g, body, '#ff9d2e', '#cf6a00', 7); edge(g, body, INK, 3); g.save(); g.clip(body); g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(-22, 32, 5, 17, 0.24, 0, 7); g.fill(); g.restore();
    for (const q of [-13, 14]) eye(g, q, 34, 11, L, INK); g.fillStyle = '#5a0a1f'; g.strokeStyle = INK; g.lineWidth = 2.6; g.beginPath(); g.ellipse(1, 57, 7, 7 + Math.abs(Math.sin(t * 8)) * 2, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#e2203c'; g.beginPath(); g.arc(35, 12, 15, 0, 7); g.fill(); g.lineWidth = 3; g.stroke(); words(g, '1', 34.6, 18.6, `800 19px ${UI}`, '#fff', 'center');
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); for (const q of [-1, 1]) for (const k of [0, 9]) { g.moveTo(q * (50 + k), -82 + k * 0.4); g.quadraticCurveTo(q * (58 + k * 1.2), -68, q * (56 + k), -54); } g.globalAlpha = Math.abs(r) * 7; g.stroke(); g.globalAlpha = 1;
  },

  /* The ad before the video. */
  preroll(g, t, o = {}) {
    const L = o.look || NOLOOK, left = 5 - Math.floor(t % 6 > 5 ? 5 : t % 6);
    legs(g, 24, -18, INK, 7, o.step || 0);
    g.save(); g.translate(0, -58 + Math.sin(t * 2.4)); const p = shape((s) => s.roundRect(-64, -42, 128, 80, 11)); solid(g, p, '#4a3b46', '#1b1118', 5); edge(g, p, INK, 3.4);
    const scr = shape((s) => s.roundRect(-56, -34, 112, 56, 6)); g.fillStyle = '#e2475d'; g.fill(scr); g.save(); g.clip(scr); g.fillStyle = '#ff7f8f'; for (let i = 0; i < 9; i += 2) { g.beginPath(); g.moveTo(0, 6); const a = i / 9 * 6.283 + t * 0.5; g.lineTo(Math.cos(a) * 90, Math.sin(a) * 90); g.lineTo(Math.cos(a + 0.7) * 90, Math.sin(a + 0.7) * 90); g.fill(); } g.restore();
    for (const q of [-22, 22]) { eye(g, q, -14, 11, L, INK); g.fillStyle = '#4a3b46'; g.beginPath(); g.arc(q, -14, 12.6, 3.3, 6.1); g.fill(); }
    g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-8, -3); g.lineTo(13, 8); g.lineTo(-8, 19); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#7b6a75'; box(g, -56, 28, 112, 4.6, 2.3); g.fill(); g.fillStyle = GOLD; box(g, -56, 28, 14 + (t % 6) * 16, 4.6, 2.3); g.fill();
    box(g, 8, 4, 62, 20, 4); g.fillStyle = INK; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.stroke(); words(g, left > 0 ? `Skip in ${left}` : 'Skip in 5', 39, 18, `700 10.4px ${UI}`, '#fff', 'center');
    g.restore();
  },

  /* The "turn off your ad blocker" wall. */
  wall(g, t, o = {}) {
    const L = o.look || NOLOOK; legs(g, 26, -14, '#6e2a14', 8, o.step || 0);
    g.save(); g.translate(0, -54); const p = shape((s) => s.roundRect(-58, -44, 116, 88, 5)); g.fillStyle = '#e9c9ae'; g.fill(p); g.save(); g.clip(p);
    const d = dice(3); for (let j = 0; j < 6; j++) for (let i = -1; i < 4; i++) { const x = -58 + i * 33 + (j % 2) * 16, y = -44 + j * 15; g.fillStyle = ['#c4552d', '#b84a24', '#d2643a'][Math.floor(d() * 3)]; box(g, x + 1.4, y + 1.4, 30.4, 12.4, 2); g.fill(); }
    g.fillStyle = 'rgba(60,16,6,.28)'; g.beginPath(); g.moveTo(58, -44); g.lineTo(58, 44); g.lineTo(-58, 44); g.lineTo(-40, 34); g.lineTo(48, 34); g.lineTo(48, -44); g.fill(); g.restore(); edge(g, p, INK, 3.4);
    for (const q of [-20, 20]) eye(g, q, -14, 12.5, L, INK, blinks(t, 0.9)); g.strokeStyle = INK; g.lineWidth = 5.4; g.beginPath(); g.moveTo(-36, -33); g.lineTo(-8, -23); g.moveTo(36, -33); g.lineTo(8, -23); g.stroke();
    g.save(); g.translate(0, 22); g.rotate(-0.03); box(g, -47, -13, 94, 27, 4); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke(); words(g, 'Turn off your', 0, -2, `800 9.8px ${UI}`, INK, 'center'); words(g, 'ad blocker', 0, 9, `800 9.8px ${UI}`, INK, 'center'); g.restore();
    g.restore();
  },

  /* The look-alike site, in a very good disguise. With o.honest it is just a website. */
  faker(g, t, o = {}) {
    const L = o.look || NOLOOK; legs(g, 22, -18, '#355', 7, o.step || 0);
    g.save(); g.translate(0, -58 + Math.sin(t * 2.2) * 0.8); g.rotate(-0.02);
    const p = shape((s) => s.roundRect(-58, -44, 116, 86, 10)); solid(g, p, '#eaf4ff', '#b8cfe6', 5); g.save(); g.clip(p); g.fillStyle = '#2f7fd6'; g.fillRect(-60, -46, 120, 24); g.restore(); edge(g, p, INK, 3);
    const name = o.text || 'paypa1.com'; box(g, -48, -39, 96, 12.6, 6); g.fillStyle = '#fff'; g.fill(); g.save(); g.clip(); const fs = Math.min(10.4, 10.4 * 86 / wide(g, name, `700 10.4px ${UI}`)); words(g, name, -42, -29.2 - (10.4 - fs) * 0.3, `700 ${Math.max(6, fs)}px ${UI}`, INK); g.restore(); if (!o.text) { g.fillStyle = VELVET; g.fillRect(-10.6, -27.6, 5.4, 1.8); }
    if (o.honest) { for (const q of [-17, 17]) eye(g, q, 0, 11, L, INK, blinks(t, 1.8)); g.strokeStyle = INK; g.lineWidth = 3.6; g.beginPath(); g.arc(0, 11, 13, 0.35, 2.79); g.stroke(); g.fillStyle = '#ffb3c0'; for (const q of [-33, 33]) { g.beginPath(); g.ellipse(q, 14, 7, 4, 0, 0, 7); g.fill(); } g.restore(); return; }
    // the disguise: glasses, eyebrows, nose, moustache
    for (const q of [-18, 18]) eye(g, q, -2, 13, L, INK, blinks(t, 1.8)); g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(-5, -3); g.lineTo(5, -3); g.moveTo(-31, -3); g.lineTo(-44, -8); g.moveTo(31, -3); g.lineTo(44, -8); g.stroke();
    g.lineWidth = 7; const w = Math.sin(t * 6) * 1.6; g.beginPath(); g.moveTo(-31, -16 - w); g.quadraticCurveTo(-18, -23 - w, -7, -17 - w); g.moveTo(31, -16 + w); g.quadraticCurveTo(18, -23 + w, 7, -17 + w); g.stroke();
    const nose = shape((s) => { s.moveTo(-6, -2); s.quadraticCurveTo(-13, 17, 0, 18); s.quadraticCurveTo(13, 17, 6, -2); s.closePath(); }); solid(g, nose, '#ffb48a', '#e0855a', 3); edge(g, nose, INK, 2.8);
    const tash = shape((s) => { s.moveTo(0, 17); s.bezierCurveTo(-10, 12, -24, 16, -32, 27); s.bezierCurveTo(-18, 32, -6, 30, 0, 24); s.bezierCurveTo(6, 30, 18, 32, 32, 27); s.bezierCurveTo(24, 16, 10, 12, 0, 17); s.closePath(); }); g.fillStyle = INK; g.fill(tash);
    g.restore();
  },

  /* The tab peeker: knows the moment you look away. */
  peeper(g, t, o = {}) {
    const [C, D, E] = o.tint || ['#1fa596', '#12766b', '#0d5b52'], L = o.look || NOLOOK, b = Math.sin(t * 2) * 1.2; legs(g, 16, -18, '#14524b', 8, o.step || 0);
    g.save(); g.translate(0, -56 + b); g.rotate(Math.sin(t * 1.4) * 0.05);
    for (const q of [-1, 1]) { const tube = shape((s) => { s.moveTo(q * 10, -38); s.lineTo(q * 34, -38); s.lineTo(q * 48, 22); s.lineTo(q * 2, 22); s.closePath(); }); solid(g, tube, C, D, 6); edge(g, tube, INK, 3); g.save(); g.clip(tube); g.fillStyle = E; g.fillRect(-60, -31, 120, 6); g.restore(); }
    const mid = shape((s) => s.roundRect(-12, -24, 24, 20, 5)); solid(g, mid, D, E, 3); edge(g, mid, INK, 3); g.fillStyle = GOLD; g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.arc(0, -14, 5.6, 0, 7); g.fill(); g.stroke();
    for (const q of [-25, 25]) { g.fillStyle = INK; g.beginPath(); g.arc(q, 20, 25, 0, 7); g.fill(); g.fillStyle = '#c7f4ff'; g.beginPath(); g.arc(q, 20, 19.6, 0, 7); g.fill(); eye(g, q, 20, 14.5, [L[0], L[1]], null, blinks(t, 0.1)); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(q, 20, 17, 3.5, 4.5); g.stroke(); }
    g.restore();
  },

  /* Link junk: a perfectly good link with name tags hanging off it. */
  junk(g, t, o = {}) {
    const L = o.look || NOLOOK; legs(g, 17, -18, INK, 7, o.step || 0);
    g.save(); g.translate(0, -62 + Math.sin(t * 2.6));
    g.save(); g.rotate(-0.5); for (const [x, c, d] of [[-23, '#8b97ad', '#5f6b82'], [23, '#a9b4c8', '#77839b']]) { const ring = shape((s) => { s.roundRect(x - 34, -21, 68, 42, 21); s.roundRect(x + 22, -9, -44, 18, 9); }); g.save(); g.clip(ring, 'evenodd'); g.fillStyle = d; g.fillRect(-90, -50, 180, 100); g.translate(-3, -4); g.fillStyle = c; g.fill(ring, 'evenodd'); g.restore(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(ring); } g.restore();
    for (const [q, r] of [[-17, 10], [10, -5]]) eye(g, q, r - 6, 10.5, L, INK, blinks(t, 1.1));
    const tags = [['utm_source', '#ffe36e', -34, 16, 0.12], ['gclid', PINK, 4, 38, -0.06], ['fbclid', '#7fd3ff', 38, 12, -0.14]];
    tags.forEach(([s, c, x, y, r], i) => { g.save(); g.translate(x, y - 8); g.rotate(r + Math.sin(t * 3 + i * 2) * 0.1); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -8); g.lineTo(0, 2); g.stroke(); const w = wide(g, s, `800 9.6px ${UI}`) + 14; box(g, -w / 2, 1, w, 17, 4); g.fillStyle = c; g.fill(); g.lineWidth = 2.4; g.stroke(); words(g, s, 0, 13, `800 9.6px ${UI}`, INK, 'center'); g.restore(); });
    g.restore();
  },

  /* A tracking pixel. Tiny, everywhere, always looking at you. */
  pixel(g, t, o = {}) {
    const L = o.look || NOLOOK, hop = o.step ? Math.abs(Math.sin(o.step * 6.283)) * 10 : 0, S = 78, dark = o.tint || INK;
    g.fillStyle = dark; g.fillRect(-S * 0.36, -22 - hop * 0.6, S * 0.22, 22 + hop * 0.2); g.fillRect(S * 0.14, -22 - hop * 0.4, S * 0.22, 22);
    box(g, -S / 2, -S * 1.18 - hop, S, S, 6); g.fill(); g.fillStyle = 'rgba(255,214,160,.17)'; box(g, -S / 2, -S * 1.18 - hop, S, S * 0.13, 5); g.fill();
    const shut = blinks(t, o.seed || 0), E = S * 0.5, cy = -S * 0.7 - hop; g.fillStyle = '#fff'; box(g, -E / 2 + L[0] * 7, cy - (shut ? 3 : E / 2) + L[1] * 5.5, E, shut ? 6 : E, 4); g.fill();
    if (!shut) { g.fillStyle = dark; const e = S * 0.23; g.fillRect(-e / 2 + L[0] * 15.6, cy - e / 2 + L[1] * 13, e, e); }
  },

  /* Old, dead, and still walking around in your browser. */
  zombie(g, t, o = {}) {
    const a = Math.sin(t * 5) * 0.1, L = o.look || NOLOOK; legs(g, 13, -18, '#4d6632', 8, o.step || 0);
    g.save(); g.translate(0, -52); g.rotate(a); g.strokeStyle = '#4d6632'; g.lineWidth = 8; g.beginPath(); g.moveTo(30, -4); g.lineTo(60, -12 + a * 30); g.moveTo(30, 8); g.lineTo(60, 4 - a * 30); g.stroke();
    cookiePath(g, 0, 0, 40); g.fillStyle = '#93b26a'; g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(50,80,20,.3)'; g.beginPath(); g.arc(14, 16, 48, 0, 7); g.arc(-8, -10, 46, 0, 7, true); g.fill(); g.fillStyle = '#4d6632'; for (const [p, q, r] of [[-20, 16, 6], [10, 22, 6], [-6, -26, 6], [26, 4, 4]]) { g.beginPath(); g.arc(p, q, r, 0, 7); g.fill(); } g.restore();
    cookiePath(g, 0, 0, 40); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.strokeStyle = '#26351a'; g.lineWidth = 6; g.beginPath(); for (const q of [-15, 11]) { g.moveTo(q - 6 + L[0] * 3, -12); g.lineTo(q + 6 + L[0] * 3, 0); g.moveTo(q + 6 + L[0] * 3, -12); g.lineTo(q - 6 + L[0] * 3, 0); } g.moveTo(-10, 15); g.lineTo(10, 13); g.stroke(); g.restore();
  },

  /* You. The mouse pointer with somewhere to be. mood: 'calm' | 'eek' | 'soup' */
  you(g, t, o = {}) {
    const L = o.look || NOLOOK, m = o.mood || 'calm'; legs(g, 9, -14, INK, 6, o.step || 0, 5);
    g.save(); g.translate(0, m === 'eek' ? Math.sin(t * 40) * 0.8 : Math.sin(t * 2) * 0.8); g.rotate(m === 'eek' ? -0.1 : 0);
    const p = shape((s) => { s.moveTo(-28, -112); s.lineTo(38, -48); s.lineTo(10, -45); s.lineTo(24, -16); s.lineTo(6, -8); s.lineTo(-7, -37); s.lineTo(-28, -19); s.closePath(); });
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 9; g.stroke(p); solid(g, p, '#ffffff', '#d9d3de', 5); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(p);
    const r = m === 'eek' ? 9.5 : 8; for (const q of [-17, 3]) eye(g, q, -67 + (q > 0 ? 6 : 0) * 0.4, r, L, INK, m === 'soup' || blinks(t, 0.7));
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 3; g.beginPath(); if (m === 'eek') { g.ellipse(-8, -48, 4, 5.4, 0, 0, 7); g.fill(); } else { g.arc(-8, -53, 6, 0.4, 2.74); g.stroke(); }
    g.restore();
  },

  /* The good ones: your login, your basket, your settings. They get in. */
  coin(g, t, o = {}) {
    const b = Math.abs(Math.sin(t * 3)) * 3, k = o.kind || 'login'; legs(g, 13, -16, GOLD_D, 7, o.step || 0);
    g.save(); g.translate(0, -56 - b); g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fillStyle = GOLD_D; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.beginPath(); g.arc(-2, -2, 35, 0, 7); g.fillStyle = GOLD; g.fill(); g.strokeStyle = '#ffdf95'; g.lineWidth = 3; g.beginPath(); g.arc(-1, -1, 29, 2.6, 5.2); g.stroke();
    g.strokeStyle = g.fillStyle = '#5c3a00'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.beginPath();
    if (k === 'login') { g.arc(-12, 0, 9, 0, 7); g.moveTo(-3, 0); g.lineTo(21, 0); g.moveTo(11, 0); g.lineTo(11, 9); g.moveTo(20, 0); g.lineTo(20, 8); g.stroke(); }
    else if (k === 'basket') { g.moveTo(-19, -5); g.lineTo(19, -5); g.lineTo(13, 16); g.lineTo(-13, 16); g.closePath(); g.moveTo(-10, -5); g.quadraticCurveTo(0, -27, 10, -5); g.stroke(); }
    else { g.beginPath(); g.arc(-2, 0, 19, 0.75, 5.0); g.arc(9, -5, 15, 4.1, 1.55, true); g.fill(); }
    g.restore();
  }
};

/* ------------------------------------------------------------------
   PROPS
   ------------------------------------------------------------------ */
/* Velvet rope hanging between two points. sag is how far it droops. */
function rope(g, x1, y1, x2, y2, sag, w) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag * 2, line = (dy) => { g.beginPath(); g.moveTo(x1, y1 + dy); g.quadraticCurveTo(mx, my + dy, x2, y2 + dy); };
  g.lineCap = 'round'; line(w * 0.12); g.strokeStyle = VELVET_D; g.lineWidth = w; g.stroke(); line(-w * 0.1); g.strokeStyle = VELVET; g.lineWidth = w * 0.72; g.stroke();
  line(-w * 0.26); g.strokeStyle = VELVET_L; g.lineWidth = w * 0.2; g.setLineDash([w * 0.9, w * 0.62]); g.stroke(); g.setLineDash([]);
}
/* A brass post. h is its height. */
function post(g, x, y, h) {
  const k = h / 21; g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = 'rgba(60,20,10,.3)'; g.beginPath(); g.ellipse(1.4, 1.6, 8.5, 2.8, 0, 0, 7); g.fill();
  g.fillStyle = GOLD_D; g.beginPath(); g.ellipse(0, 0.8, 7, 2.6, 0, 0, 7); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.ellipse(0, 0, 6.4, 2.2, 0, 0, 7); g.fill();
  g.fillStyle = GOLD_D; g.fillRect(-1.9, -16, 3.8, 16); g.fillStyle = GOLD; g.fillRect(-1.9, -16, 2.4, 16); g.fillStyle = '#ffe9b0'; g.fillRect(-1.3, -15, 0.7, 14);
  g.fillStyle = GOLD_D; g.beginPath(); g.arc(0, -17.5, 4, 0, 7); g.fill(); g.fillStyle = GOLD; g.beginPath(); g.arc(-0.4, -17.8, 3.4, 0, 7); g.fill(); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(-1.4, -18.9, 1.1, 0, 7); g.fill(); g.restore();
}
/* A rubber stamp. */
function stamp(g, x, y, s, size, rot, color, fill) {
  g.save(); g.translate(x, y); g.rotate(rot); g.font = `${size}px ${LOUD}`; const w = g.measureText(s).width + size * 0.9, h = size * 1.5;
  if (fill) { box(g, -w / 2 - size * 0.12, -h / 2 - size * 0.12, w + size * 0.24, h + size * 0.24, size * 0.28); g.fillStyle = fill; g.fill(); }
  g.strokeStyle = color; g.lineWidth = size * 0.11; box(g, -w / 2, -h / 2, w, h, size * 0.2); g.stroke(); g.lineWidth = size * 0.035; box(g, -w / 2 + size * 0.14, -h / 2 + size * 0.14, w - size * 0.28, h - size * 0.28, size * 0.12); g.stroke();
  words(g, s, 0, size * 0.36, `${size}px ${LOUD}`, color, 'center'); g.restore();
}
/* A bowl of soup. The whole reason you opened the page. */
function soup(g, x, y, s, t) {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = INK; g.lineWidth = 3; g.lineJoin = g.lineCap = 'round';
  const bowl = shape((p) => { p.moveTo(-46, -28); p.quadraticCurveTo(-42, 4, -16, 6); p.lineTo(16, 6); p.quadraticCurveTo(42, 4, 46, -28); p.closePath(); }); solid(g, bowl, '#1fa596', '#12766b', 5); g.stroke(bowl);
  const top = shape((p) => p.ellipse(0, -28, 46, 11, 0, 0, 7)); g.fillStyle = CREAM; g.fill(top); g.stroke(top); g.fillStyle = '#e8873a'; g.beginPath(); g.ellipse(0, -27, 38, 7.6, 0, 0, 7); g.fill(); g.fillStyle = '#ffc37a'; for (const [a, b] of [[-18, -28], [6, -25], [20, -29], [-4, -30]]) { g.beginPath(); g.ellipse(a, b, 4.4, 2, 0, 0, 7); g.fill(); } g.fillStyle = '#6da544'; for (const [a, b] of [[-9, -25], [13, -28]]) { g.beginPath(); g.ellipse(a, b, 3, 1.6, 0.6, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(33,21,27,.5)'; g.lineWidth = 3.4; g.beginPath(); for (const q of [-14, 4, 21]) { const w = Math.sin(t * 2.4 + q) * 4; g.moveTo(q, -44); g.bezierCurveTo(q + 7 + w, -54, q - 7 + w, -60, q + w, -72); } g.stroke(); g.restore();
}
/* A speech bubble whose tail points at tx,ty. */
function bubble(g, s, x, y, size, tx, ty, fill, ink) {
  const w = wide(g, s, `400 ${size}px ${FAT}`) + size * 1.3, h = size * 1.75, p = shape((q) => q.roundRect(x - w / 2, y - h / 2, w, h, h * 0.42)), a = clamp(tx, x - w * 0.3, x + w * 0.3), b = ty > y ? y + h / 2 - 3 : y - h / 2 + 3;
  g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 7; g.fillStyle = fill || '#fff'; const tail = shape((q) => { q.moveTo(a - size * 0.36, b); q.lineTo(tx, ty); q.lineTo(a + size * 0.36, b); q.closePath(); });
  g.stroke(tail); g.stroke(p); g.fill(tail); g.fill(p); words(g, s, x, y + size * 0.34, `400 ${size}px ${FAT}`, ink || INK, 'center');
}

/* The same company always turns up in the same clothes. */
const WARDROBE = {
  ad: [[LIME, LIME_D], ['#ffb03a', '#c97a00'], ['#ff86bb', '#cc4583'], ['#4fd2ff', '#1c8fbf'], ['#ffe04a', '#c9a200'], ['#c79bff', '#8553cf'], ['#ff8f70', '#c94f2d']],
  tracker: [[PURPLE, PURPLE_D, '#6f3ba8', '#2a1048'], ['#33559f', '#203768', '#4e72c9', '#111f42'], ['#527033', '#33491d', '#719449', '#1c2a0f'], ['#8f5e2e', '#603d1a', '#b07c44', '#35210c'], ['#1f817a', '#135752', '#37a69d', '#0a3532']],
  peeper: [['#1fa596', '#12766b', '#0d5b52'], ['#e39236', '#a86317', '#7d470c'], ['#dd6094', '#a03864', '#742344'], ['#5d86e0', '#3a5cab', '#274180']],
  pixel: [INK, '#1b3a7a', '#6b1d5c', '#0f5a4a', '#7a3a10']
};
const SIGNS = ['99% OFF', 'FREE!*', 'BUY ME', 'LAST ONE', 'HOT DEAL', 'WOW', 'CLICK!'];
function clothes(name, kind) {
  let n = 7; for (const c of String(name)) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const w = WARDROBE[kind];
  return { tint: w && w[n % w.length], tag: SIGNS[(n >>> 5) % SIGNS.length], seed: n % 50 / 10 };
}
