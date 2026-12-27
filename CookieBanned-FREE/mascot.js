// Puts the doorman into <canvas class="him" data-pose="down thumb" data-mouth="smile">. Needs cast.js.
// He looks where your mouse goes. Pages can change him with  self.him.set({ pose, mouth, brow }).
self.him = (() => {
  const c = document.querySelector('canvas.him');
  if (!c) return null;
  const g = c.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const me = { pose: c.dataset.pose || 'folded folded', mouth: c.dataset.mouth || 'flat', brow: Number(c.dataset.brow || 0) };
  let w = 0, h = 0, d = 1, t = 0, prev = 0, look = [0, 0], aim = [-0.5, 0.1];
  function fit() {
    const r = c.getBoundingClientRect();
    if (!r.width) return;
    d = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height;
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    paint(0);
  }
  function paint(dt) {
    if (!w) return;
    t += dt;
    look = look.map((v, i) => v + (aim[i] - v) * Math.min(1, dt * 7));
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const s = Math.min(h / 45, w / 66), [a, b] = me.pose.split(' ');
    g.save(); g.translate(w / 2, h - 8); shadow(g, 15 * s, 0.4); g.restore();
    doorman(g, { x: w / 2, y: h - 8, s, t, look: calm ? [-0.4, 0.1] : look, arms: [ARMS[a], ARMS[b]], mouth: me.mouth, brow: me.brow });
  }
  addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect();
    aim = [clamp((e.clientX - r.left - r.width / 2) / 260, -1, 1), clamp((e.clientY - r.top - r.height * 0.4) / 260, -0.6, 1)];
  });
  new ResizeObserver(fit).observe(c);
  if (!calm) requestAnimationFrame(function go(now) { requestAnimationFrame(go); if (now - prev < 15) return; const dt = Math.min(0.05, (now - (prev || now)) / 1000); prev = now; paint(dt); });
  return { set(o) { Object.assign(me, o); paint(0); } };
})();

// A small round (or square) portrait of somebody he threw out.
self.portrait = (kind, name, w, h, color, s) => {
  const c = document.createElement('canvas'), z = 2, q = c.getContext('2d');
  c.width = w * z; c.height = h * z; q.scale(z, z); q.fillStyle = color; q.fillRect(0, 0, w, h);
  q.translate(w / 2, h - 4); q.scale(s, s); CAST[kind](q, 1, { look: [0.3, 0], ...clothes(name || kind, kind) });
  return c;
};
self.KIND = { ads: 'ad', analytics: 'tracker', social: 'pixel', replay: 'peeper', custom: 'junk' };
self.WALLPAPER = { ads: '#ff9ac4', analytics: '#cdb4ee', social: '#9fc8ff', replay: '#a8e6cf', custom: '#c6e88f' };
