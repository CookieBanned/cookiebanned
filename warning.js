// The stop sign for dangerous websites. Only CookieBanned opens it (web pages can't link to it).
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  let target = null;
  try {
    target = new URL(q.get('u') || '');
  } catch { /* not an address */ }
  if (!target || !/^https?:$/.test(target.protocol)) {
    document.body.textContent = 'Nothing to show.';
    return;
  }

  // The part of an address that says who really owns it is the end of the name, so that part is marked.
  const host = target.hostname;
  const { reg } = self.CBSafety.parseHost(host);
  const real = document.createElement('b');
  real.textContent = reg && host.endsWith(reg) ? reg : host;
  $('host').append(host.slice(0, host.length - real.textContent.length), real);
  if (real.textContent !== host) {
    const b = document.createElement('b');
    b.textContent = reg;
    $('owner').append('The part that counts is the end. This one belongs to ', b, '.');
  }
  let reasons = [];
  try {
    reasons = JSON.parse(q.get('r') || '[]');
  } catch { /* show none */ }
  for (const r of reasons.slice(0, 5)) {
    const li = document.createElement('li');
    li.textContent = String(r);
    $('reasons').append(li);
  }

  $('back').addEventListener('click', async () => {
    if (history.length > 1) return history.back();
    const tab = await chrome.tabs.getCurrent();
    await chrome.tabs.create({ url: 'chrome://newtab/' });
    if (tab) chrome.tabs.remove(tab.id);
  });
  $('go').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'safetyAllow', url: target.href });
    location.replace(target.href);
  });

  // The doorman, with whoever it was behind him.
  const c = $('scene'), g = c.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function paint(t) {
    const w = c.clientWidth, d = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(w * d * 1.1); }
    const k = (w * d) / 400;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, 400, 440);
    g.fillStyle = '#d02440'; g.beginPath(); g.arc(200, 232, 196, 0, 7); g.fill();
    // whoever it was, trying to look over his shoulder
    const up = Math.max(0, Math.sin(t * 0.9)) * 26;
    g.save(); g.translate(103, 372 - up); g.rotate(-0.13); g.scale(1.3, 1.3); CAST.faker(g, t, { text: host, look: [Math.sin(t * 1.4) * 0.9, 0.1] }); g.restore();
    g.save(); g.translate(212, 424); shadow(g, 84, 0.4); g.restore();
    doorman(g, { x: 212, y: 424, s: 6, t, look: [-0.15, 0], arms: [ARMS.hip, ARMS.stop], mouth: 'flat', brow: 1 });
  }
  document.fonts.ready.then(() => (calm ? paint(1) : requestAnimationFrame(function go(n) { paint(n / 1000); requestAnimationFrame(go); })));
})();
