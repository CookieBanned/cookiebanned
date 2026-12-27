// The weekly report: your numbers, who tried the most, the worst websites, and a picture to share.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const N = self.Numbers, CFG = self.CB_CONFIG;
  const GRADES = { A: '#17803f', B: '#5c8a17', C: '#b87a0c', D: '#cf5a16', F: '#b8142f' };
  const gradeOf = (s) => (s >= 90 ? 'A' : s >= 75 ? 'B' : s >= 60 ? 'C' : s >= 40 ? 'D' : 'F');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let stats = {}, period = '7';

  function totals() {
    if (period === 'all') return { banners: stats.banners || 0, popups: stats.popups || 0, attempts: stats.attempts || 0, yt: stats.ytSeconds || 0, threats: stats.threats || 0 };
    return bins().reduce((t, b) => { for (const k in t) t[k] += b[k]; return t; }, N.zero());
  }
  // What the bars show: the last 7 days one by one, or the last 12 weeks.
  function bins() {
    const out = [], days = stats.days || {}, d = new Date();
    d.setHours(12, 0, 0, 0);
    if (period === '7') {
      for (let i = 0; i < 7; i++, d.setDate(d.getDate() - 1)) out.unshift({ ...N.add(N.zero(), days[N.key(d)] || {}), label: i ? d.toLocaleDateString('en-US', { weekday: 'short' }) : 'Today', name: d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) });
    } else {
      for (let w = 0; w < 12; w++) {
        const t = N.zero();
        for (let i = 0; i < 7; i++, d.setDate(d.getDate() - 1)) N.add(t, days[N.key(d)] || {});
        const from = new Date(d); from.setDate(from.getDate() + 1);
        out.unshift({ ...t, label: w ? from.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Now', name: `7 days from ${from.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` });
      }
    }
    return out;
  }

  // ---------- The bars ----------
  function drawChart() {
    const box = $('chart'), list = bins(), W = Math.max(300, box.clientWidth), H = 230, L = 52, B = 30, T = 24, NS = 'http://www.w3.org/2000/svg';
    box.textContent = '';
    const top = Math.max(1, ...list.map((b) => b.attempts)), raw = top / 3, mag = 10 ** Math.floor(Math.log10(Math.max(1, raw))), step = Math.max(1, [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw) || raw), max = Math.ceil(top / step) * step;
    const y = (v) => T + (H - T - B) * (1 - v / max), slot = (W - L) / list.length, bw = Math.min(24, slot * 0.55);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const put = (tag, at, text, to = svg) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; to.append(e); return e; };
    for (let v = 0; v <= max; v += step) { put('line', { class: 'grid', x1: L, x2: W, y1: y(v), y2: y(v) }); put('text', { x: L - 10, y: y(v) + 5, 'text-anchor': 'end' }, max >= 10000 ? (v ? `${v / 1000}K` : '0') : N.fmt(v)); }
    const tip = el('div', 'tip'); tip.hidden = true;
    const best = list.reduce((m, b, i) => (b.attempts > list[m].attempts ? i : m), 0);
    list.forEach((b, i) => {
      const x = L + slot * (i + 0.5), h = Math.max(b.attempts ? 3 : 0, y(0) - y(b.attempts)), r = Math.min(4, h);
      const g = put('g', { class: 'slot', tabindex: 0, role: 'img', 'aria-label': `${b.name}: ${N.many(b.attempts, 'tracking attempt')} stopped, ${N.many(b.banners, 'cookie banner')}` });
      put('rect', { class: 'hit', x: x - slot / 2 + 1, y: T - 12, width: slot - 2, height: H - T - B + 12, fill: 'transparent', rx: 8 }, null, g);
      if (h) put('path', { class: 'bar', d: `M${x - bw / 2} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }, null, g);
      if (b.attempts && (i === best || i === list.length - 1)) put('text', { class: 'val', x, y: y(b.attempts) - 8, 'text-anchor': 'middle' }, N.fmt(b.attempts), g);
      if (list.length < 8 || slot > 56 || (list.length - 1 - i) % 2 === 0) put('text', { x, y: H - 8, 'text-anchor': 'middle' }, b.label, g);
      const open = () => { tip.textContent = ''; tip.append(el('b', '', b.name), `${N.many(b.attempts, 'attempt')} stopped`, el('br'), `${N.many(b.banners, 'banner')}, ${N.many(b.popups, 'pop-up')}`); tip.hidden = false; const k = box.clientWidth / W, half = tip.offsetWidth / 2; tip.style.left = `${Math.min(box.clientWidth - half, Math.max(half, x * k))}px`; tip.style.top = `${y(b.attempts) - (i === best || i === list.length - 1 ? 30 : 10)}px`; };
      g.addEventListener('pointerenter', open); g.addEventListener('focus', open); g.addEventListener('pointerleave', () => (tip.hidden = true)); g.addEventListener('blur', () => (tip.hidden = true));
    });
    box.append(svg, tip);
    $('chartTitle').textContent = period === '7' ? 'Night by night' : 'The last 12 weeks';
    $('chartNote').textContent = top > 1 || list.some((b) => b.attempts) ? 'Tracking attempts stopped.' : 'Nothing yet. Browse for a bit and come back.';
  }

  // ---------- The lists ----------
  function companies() {
    return Object.entries(stats.companies || {}).map(([name, v]) => ({ name, n: v.n, cat: v.c })).sort((a, b) => b.n - a.n);
  }
  function drawLists() {
    const box = $('companies'), list = companies().slice(0, 7);
    box.textContent = '';
    if (!list.length) box.append(el('p', 'empty', 'Nobody yet.'));
    for (const c of list) {
      const row = el('div', 'row co'), kind = self.KIND[c.cat] || 'tracker', bar = el('i', 'meter');
      bar.style.width = `${(c.n / list[0].n) * 100}%`;
      row.append(portrait(kind, c.name, 60, 60, self.WALLPAPER[c.cat] || '#ddd0f2', 0.48), el('b', '', c.name), el('span', 'n', N.fmt(c.n)), bar, el('small', '', self.companyBlurb(c.name, c.cat)));
      box.append(row);
    }
    const out = $('sites'), sites = Object.entries(stats.sites || {}).map(([host, v]) => ({ host, ...v })).filter((s) => s.a > 0 && s.s < 90).sort((a, b) => a.s - b.s || b.a - a.a).slice(0, 7);
    out.textContent = '';
    if (!sites.length) out.append(el('p', 'empty', 'Nowhere bad so far.'));
    for (const s of sites) {
      const row = el('div', 'row'), g = gradeOf(s.s), sign = el('span', 'sign', g);
      sign.style.background = GRADES[g];
      row.append(sign, el('b', '', s.host.replace(/^www\./, '')), el('span', 'n', `${N.fmt(s.a)} stopped`), el('small', '', `Score ${s.s} of 100`));
      out.append(row);
    }
  }

  // ---------- Everything ----------
  function render() {
    const t = totals(), week = period === '7', saved = N.secs(t), run = N.streak(stats), jobs = t.banners + t.popups;
    $('p7').setAttribute('aria-pressed', String(week));
    $('pall').setAttribute('aria-pressed', String(!week));
    $('title').textContent = week ? 'His weekly report' : 'His whole career';
    $('summary').textContent = t.attempts || jobs ? `${week ? 'This week' : 'So far'} he stopped ${N.many(t.attempts, 'tracking attempt')} and dealt with ${N.many(jobs, 'banner or pop-up', 'banners and pop-ups')}.${run > 1 ? ` That makes ${run} days in a row on the door.` : ''}` : 'A quiet one so far. Open some websites and come back.';
    const big = $('big');
    big.textContent = '';
    for (const [n, label] of [[N.fmt(t.attempts), 'tracking attempts stopped'], [N.fmt(t.banners), 'cookie banners handled'], [N.fmt(t.popups), 'pop-ups turned away'], [N.time(saved), 'saved, roughly'], ...(t.threats ? [[N.fmt(t.threats), t.threats === 1 ? 'dangerous site stopped' : 'dangerous sites stopped']] : [])]) { const d = el('div'); d.append(el('b', '', n), el('span', '', label)); big.append(d); }
    drawChart();
    drawLists();
    const top = companies().slice(0, 3).map((c) => [self.KIND[c.cat] || 'tracker', c.name]);
    const extra = [t.banners && `${N.many(t.banners, 'cookie banner')} dealt with`, saved >= 60 && `about ${N.time(saved)} saved`].filter(Boolean).join(', ');
    drawFlyer($('card'), { above: week ? 'This week my doorman stopped' : 'So far my doorman stopped', big: N.fmt(t.attempts), below: t.attempts === 1 ? 'tracking attempt' : 'tracking attempts', small: extra ? `Also: ${extra}.` : 'And he’s only just started.', foot: CFG.SHARE_URL ? CFG.SHARE_URL.replace(/^https?:\/\/(www\.)?/, '') : 'A free Chrome extension', who: top });
    const text = `My browser has a doorman. ${week ? 'This week' : 'So far'} he stopped ${N.many(t.attempts, 'tracking attempt')}${t.banners ? ` and dealt with ${N.many(t.banners, 'cookie banner')}` : ''}.${CFG.SHARE_URL ? ' ' + CFG.SHARE_URL : ''}`;
    flyerButtons($('card'), 'cookiebanned-report.png', text);
  }

  $('p7').addEventListener('click', () => { period = '7'; render(); });
  $('pall').addEventListener('click', () => { period = 'all'; render(); });
  $('export').addEventListener('click', () => saveFile(new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' }), 'cookiebanned-data.json'));
  let sure = 0;
  $('clear').addEventListener('click', async () => {
    if (Date.now() - sure > 4000) { sure = Date.now(); $('clear').textContent = 'Sure? Press again'; setTimeout(() => ($('clear').textContent = 'Clear my numbers'), 4000); return; }
    await chrome.runtime.sendMessage({ type: 'resetStats' });
    stats = {};
    render();
  });
  let wide = 0;
  new ResizeObserver(() => { if ($('chart').clientWidth !== wide && wide) drawChart(); wide = $('chart').clientWidth; }).observe($('chart'));
  chrome.storage.local.get('stats').then((r) => { stats = r.stats || {}; render(); });
})();
