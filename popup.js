// The window under the toolbar icon: this page's grade, who tried to get in, and all the switches.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const CFG = self.CB_CONFIG;
  const DEFAULTS = {
    enabled: true, consentMode: 'max', blockTrackers: true, blockAds: true, antiAdblock: true, antiPeek: true, ytSkip: true, gpc: true,
    cleanLinks: true, popups: true, asks: true, showToast: true, safety: CFG.SAFETY_DEFAULT_ON !== false, safetyFeed: true,
  };
  const TOGGLES = Object.keys(DEFAULTS).filter((k) => typeof DEFAULTS[k] === 'boolean');
  const MUGSHOT = { ads: ['ad', 0.36, 1], analytics: ['tracker', 0.31, 2], social: ['pixel', 0.34, -3], replay: ['peeper', 0.36, 0], custom: ['junk', 0.36, 0] };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let tab = null; // the page this window is about
  let info = null; // what the background knows about it
  let settings = { ...DEFAULTS };
  let lastKey = ''; // so we only redraw when something changed

  const fmtNum = (n) => Number(n || 0).toLocaleString('en-US');
  function fmtTime(sec) {
    sec = Math.round(sec);
    if (sec < 60) return `${sec}s`;
    if (sec < 3600) return `${Math.floor(sec / 60)}m`;
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return h < 100 && m ? `${h}h ${m}m` : `${h}h`;
  }
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const show = (id, on) => $(id).classList.toggle('hidden', !on);
  const send = (m) => chrome.runtime.sendMessage(m).catch(() => null);
  const openPage = (file) => chrome.tabs.create({ url: chrome.runtime.getURL(file) });

  // ---------- The man himself ----------
  const W = 380, H = 178, FLOOR = 166, HIS_X = 287;
  const stage = $('stage'), g = stage.getContext('2d');
  const scale = Math.max(1, Math.min(3, devicePixelRatio || 1));
  stage.width = W * scale;
  stage.height = H * scale;
  const curtain = document.createElement('canvas');
  curtain.width = stage.width;
  curtain.height = stage.height;
  {
    const c = curtain.getContext('2d');
    c.scale(scale, scale);
    for (let x = 0; x < W; x += 38) {
      const f = c.createLinearGradient(x, 0, x + 38, 0);
      f.addColorStop(0, '#5a0a1f'); f.addColorStop(0.42, '#8f1230'); f.addColorStop(0.62, '#a01a3a'); f.addColorStop(1, '#5a0a1f');
      c.fillStyle = f;
      c.fillRect(x, 0, 38.5, H);
    }
    const lamp = c.createRadialGradient(HIS_X, 70, 10, HIS_X, 92, 150);
    lamp.addColorStop(0, 'rgba(255,214,150,.42)'); lamp.addColorStop(1, 'rgba(255,190,120,0)');
    c.fillStyle = lamp; c.fillRect(0, 0, W, H);
    const dark = c.createLinearGradient(0, 0, 0, 44);
    dark.addColorStop(0, 'rgba(33,3,15,.7)'); dark.addColorStop(1, 'rgba(33,3,15,0)');
    c.fillStyle = dark; c.fillRect(0, 0, W, 44);
    c.fillStyle = '#33030f'; c.fillRect(0, 158, W, 20);
    c.fillStyle = '#f5b83d'; c.fillRect(0, 156, W, 2.5);
  }
  const MOODS = {
    A: ['thumb', 'smile', 0], B: ['down', 'smile', 0], C: ['folded', 'flat', 0], D: ['folded', 'flat', 0.6], F: ['stop', 'grr', 1],
    paused: ['down', 'oh', 0], danger: ['stop', 'grr', 1], warn: ['ear', 'flat', 0.7], idle: ['folded', 'flat', 0], out: ['fling', 'flat', 1],
  };
  let mood = 'idle';
  let look = [0, 0], aim = [-0.5, 0.1];
  let t = 0, throwAt = -9;
  const flying = [];
  // Somebody new goes over his shoulder.
  function throwOut(kind, name) {
    if (calm || flying.length > 3) return;
    throwAt = t;
    flying.push({ kind, ...clothes(name || kind, kind), x: 246, y: 104, vx: -210 - Math.random() * 90, vy: -175 - Math.random() * 60, r: 0, spin: -7 - Math.random() * 4 });
  }
  function paint(dt) {
    t += dt;
    look = look.map((v, i) => v + (aim[i] - v) * Math.min(1, dt * 7));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(curtain, 0, 0);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const busy = t - throwAt < 0.42;
    const [pose, mouth, brow] = MOODS[busy ? 'out' : mood];
    const arms = pose === 'folded' ? [ARMS.folded, ARMS.folded] : pose === 'down' ? [ARMS.down, ARMS.down] : pose === 'fling' ? [ARMS.fling, ARMS.hip] : [ARMS.down, ARMS[pose]];
    g.save(); g.translate(HIS_X, FLOOR); shadow(g, 43, 0.4); g.restore();
    doorman(g, { x: HIS_X, y: FLOOR, s: 2.9, t, look, arms, mouth, brow, lean: busy ? -0.07 : mood === 'danger' ? Math.sin(t * 22) * 0.008 : 0 });
    for (let i = flying.length; i--;) {
      const f = flying[i];
      f.vy += 560 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.r += f.spin * dt;
      if (f.x < -60 || f.y > 260) { flying.splice(i, 1); continue; }
      g.save(); g.translate(f.x, f.y); g.rotate(f.r); g.scale(0.42, 0.42); g.translate(0, 50);
      CAST[f.kind](g, t, { look: [Math.sin(t * 20), Math.cos(t * 20)], tint: f.tint, tag: f.tag });
      g.restore();
    }
  }
  addEventListener('pointermove', (e) => {
    aim = [clamp((e.clientX - HIS_X) / 150, -1, 1), clamp((e.clientY - 76) / 150, -0.6, 1)];
  });
  let prev = 0;
  function frame(now) {
    paint(Math.min(0.05, (now - (prev || now)) / 1000));
    prev = now;
    requestAnimationFrame(frame);
  }
  document.fonts.ready.then(() => (calm ? paint(0) : requestAnimationFrame(frame)));
  const setMood = (m) => { mood = m; if (calm) { look = [-0.5, 0.1]; paint(0); } };

  // ---------- What he says ----------
  function lineFor(i) {
    if (!i) return ['idle', 'Nothing to guard on this page.'];
    if (i.paused) return ['paused', 'I’m on my break.'];
    if (i.safety && !i.safety.siteOff && i.safety.level === 'danger') return ['danger', 'Don’t type anything here.'];
    if (i.safety && !i.safety.siteOff && i.safety.level === 'warn') return ['warn', 'Something’s off about this one.'];
    if (i.partial && !i.total) return ['idle', 'I just got here. Reload the page?'];
    if (i.rejected && 'AB'.includes(i.grade)) return [i.grade, i.how === 'hidden' ? 'Banner’s gone. Enjoy.' : 'I told the banner no. Enjoy.'];
    return [i.grade, { A: 'Nice place. Enjoy.', B: 'All right in here. I’m watching.', C: 'Bit of a crowd. I’ve got it.', D: 'Stay close to me in here.', F: 'Rough place. Don’t sign anything.' }[i.grade]];
  }

  // ---------- This page ----------
  function renderSite(i) {
    const [m, line] = lineFor(i);
    setMood(m);
    $('line').textContent = line;
    const sign = $('grade');
    const letter = i && !(i.partial && !i.total) ? i.grade : '?';
    if (sign.textContent !== letter) {
      sign.textContent = letter;
      sign.classList.remove('slam');
      void sign.offsetWidth;
      sign.classList.add('slam');
    }
    sign.style.setProperty('--g', i && letter !== '?' ? i.color : '#8a7278');
    sign.setAttribute('aria-label', letter === '?' ? 'No grade yet' : `Privacy grade ${letter}`);
    $('host').textContent = i ? i.host : 'No website here';
    $('score').textContent = !i ? 'Open a normal web page and he gets to work.' : letter === '?' ? '' : `Score ${i.score} of 100. Ad tracking: ${{ Low: 'light', Medium: 'medium', High: 'heavy' }[i.risk] || i.risk.toLowerCase()}`;
    const ul = $('facts');
    ul.textContent = '';
    if (i && i.attempts && !i.paused) ul.append(el('li', 'good', `${fmtNum(i.attempts)} tracking attempt${i.attempts === 1 ? '' : 's'} stopped on this page`));
    if (i && i.popups) ul.append(el('li', 'good', `${i.popups} pop-up${i.popups === 1 ? '' : 's'} turned away`));
    for (const b of (i && i.bullets) || []) ul.append(el('li', b.kind, b.text));
    renderActs(i);
    renderSafety(i);
    renderWatchers(i);
  }

  // ---------- Kick it out, pause ----------
  let said = ''; // the last thing a button told you
  let undo = false;
  function renderActs(i) {
    show('acts', !!i);
    if (!i) return;
    for (const id of ['kick', 'pause5', 'pauseSite']) show(id, !i.paused);
    show('resume', i.paused);
    const p = $('actNote');
    p.textContent = '';
    if (i.paused) {
      const until = i.pausedUntil ? ` until ${new Date(i.pausedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ', until you call him back';
      p.textContent = `Nothing is blocked on ${i.host}${until}.`;
      return;
    }
    p.append(said || 'Still see a banner or a pop-up? Kick it out. If a page looks broken, give him a break.');
    if (i.kicks || undo) {
      const b = el('button', 'link', i.kicks > 1 ? `Let all ${i.kicks} back in` : 'Let it back in');
      b.type = 'button';
      b.addEventListener('click', async () => {
        said = 'Fine. It’s back.';
        undo = false;
        await send({ type: 'kickUndo', host: i.host, tabId: tab.id });
        again();
      });
      p.append(' ', b);
    }
  }
  $('kick').addEventListener('click', async () => {
    const r = await chrome.tabs.sendMessage(tab.id, { type: 'kick' }, { frameId: 0 }).catch(() => undefined);
    if (r && r.ok) {
      throwOut('banner');
      said = r.how === 'rejected' ? 'I found the “no” button and pressed it.' : 'Out it goes. It stays out of this site from now on.';
      undo = r.how !== 'rejected';
    } else {
      said = r ? 'I can’t see anything covering this page. If something’s still there, press “Report a miss” below.' : 'I can’t reach this page yet. Reload it and try again.';
    }
    again();
  });

  // ---------- Unsafe-site warnings: one switch for everywhere, one for this site ----------
  function switchRow(text, on, off, change) {
    const label = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = on;
    box.disabled = off;
    box.addEventListener('change', () => change(box.checked));
    label.append(el('span', '', text), box, el('i', 'sw'));
    return label;
  }
  function renderSafety(i) {
    const s = i && i.safety, card = $('safetyCard');
    show('safetyCard', !!s);
    if (!s) return;
    const everywhere = s.level !== 'off';
    const level = !everywhere || s.siteOff ? 'idle' : s.level;
    card.className = `card safety ${level}`;
    card.textContent = '';
    const [title, ...lines] = !everywhere ? ['Unsafe-site warnings are off', 'Nobody is checking addresses for you right now.']
      : s.siteOff ? ['Not checking this site', 'You told him to skip it.']
      : s.level === 'ok' ? ['The address looks normal', s.listSize ? `It isn’t on the list of ${fmtNum(s.listSize)} known malware sites. That’s not a promise that it’s safe.` : 'The malware list hasn’t downloaded yet.']
      : [s.level === 'danger' ? 'This site looks dangerous' : 'Be careful here', ...s.reasons.slice(0, 2)];
    card.append(el('strong', '', title));
    for (const x of lines) card.append(el('p', 'small muted', x));
    const rows = el('div', 'toggles');
    rows.append(
      switchRow('Unsafe-site warnings', everywhere, false, (on) => save({ safety: on })),
      switchRow('Check this site', !s.siteOff, !everywhere, async (on) => {
        await send({ type: 'safetySite', host: i.host, off: !on });
        again();
      })
    );
    card.append(rows);
  }

  // ---------- Who was at the door ----------
  function mug(name, cat) {
    const c = el('canvas');
    c.width = c.height = 38 * scale;
    const q = c.getContext('2d');
    const [kind, s, dy] = MUGSHOT[cat] || MUGSHOT.analytics;
    q.scale(scale, scale);
    q.fillStyle = { ads: '#ffd0e2', analytics: '#ddd0f2', social: '#cfe3ff', replay: '#c9eadf', custom: '#e2efc4' }[cat] || '#eee';
    q.beginPath(); q.arc(19, 19, 19, 0, 7); q.fill(); q.clip();
    q.translate(19, 37 + dy); q.scale(s, s);
    CAST[kind](q, 1, { look: [0.4, 0], ...clothes(name, kind) });
    return c;
  }
  function renderWatchers(i) {
    const list = (i && i.watchers) || [];
    show('watchersBox', list.length > 0);
    $('watchCount').textContent = list.length;
    const box = $('watchers');
    box.textContent = '';
    for (const w of list) {
      const row = el('div', 'who');
      const top = el('div');
      top.append(el('span', '', w.company), el('small', '', `${fmtNum(w.n)} ${w.n === 1 ? 'try' : 'tries'}`));
      row.append(mug(w.company, w.cat), top, el('p', '', w.blurb));
      box.append(row);
    }
  }

  // ---------- Totals and his rank ----------
  function renderStats(s) {
    const jobs = (s.banners || 0) + (s.popups || 0);
    $('statBanners').textContent = fmtNum(jobs);
    $('statAttempts').textContent = fmtNum(s.attempts);
    $('statTime').textContent = fmtTime((s.banners || 0) * CFG.SECONDS_PER_BANNER + (s.ytSeconds || 0));
    const r = self.rankFor(jobs);
    $('rank').textContent = r.name;
    $('rankBar').style.width = r.next ? `${Math.max(3, Math.round(((jobs - r.from) / (r.at - r.from)) * 100))}%` : '100%';
    $('rankNext').textContent = r.next ? `${fmtNum(r.at - jobs)} more to make ${r.next}` : 'There is nowhere left to promote him to.';
  }

  // ---------- Settings ----------
  let saving = Promise.resolve(); // one after the other, so two quick clicks can't undo each other
  function save(patch) {
    settings = { ...settings, ...patch };
    drawSettings();
    saving = saving.then(async () => {
      const now = (await chrome.storage.local.get('settings')).settings || {};
      await chrome.storage.local.set({ settings: { ...DEFAULTS, ...now, ...patch } });
      again();
    });
    return saving;
  }
  function drawSettings() {
    for (const k of TOGGLES) $(k).checked = settings[k];
    for (const r of document.querySelectorAll('input[name="consentMode"]')) {
      r.checked = r.value === settings.consentMode;
      r.disabled = !settings.enabled;
    }
    $('safetyFeed').disabled = !settings.safety;
  }
  for (const k of TOGGLES) $(k).addEventListener('change', (e) => save({ [k]: e.target.checked }));
  for (const r of document.querySelectorAll('input[name="consentMode"]')) r.addEventListener('change', () => r.checked && save({ consentMode: r.value }));

  // ---------- Report a miss ----------
  $('report').addEventListener('click', async () => {
    const chromeV = (navigator.userAgent.match(/Chrom\w*\/(\d+)/) || [])[1] || '?';
    const host = info ? info.host : '(which website?)';
    const text = [
      `Website: ${host}`,
      'What went wrong: (a banner stayed, a pop-up got in, an ad got in, or the page broke)',
      '',
      `CookieBanned ${chrome.runtime.getManifest().version}, Chrome ${chromeV}`,
      `Mode: ${settings.consentMode}${info && info.paused ? ', paused' : ''}`,
      `Banner: ${info && info.rejected ? info.how : 'not handled'}${info && info.cmp ? `, made with ${info.cmp}` : ''}`,
    ].join('\n');
    if (CFG.ISSUES_URL) {
      const u = new URL(CFG.ISSUES_URL.replace(/\/+$/, '') + '/new');
      u.searchParams.set('title', `Missed on ${host}`);
      u.searchParams.set('body', `${text}\n\n(Everybody can read this report. Take the website's name out, here and in the title, if you would rather keep it to yourself.)`);
      return chrome.tabs.create({ url: u.href });
    }
    const ok = await navigator.clipboard.writeText(text).then(() => true, () => false);
    $('report').textContent = ok ? 'Copied. Send it to the person who makes this.' : 'Couldn’t copy it';
  });


  // ---------- Keeping it up to date while it is open ----------
  function again() {
    lastKey = '';
    refresh();
  }
  async function refresh() {
    const { stats } = await chrome.storage.local.get('stats');
    renderStats(stats || {});
    if (!tab) return;
    const now = await send({ type: 'getTab', tabId: tab.id });
    const key = JSON.stringify(now);
    if (key === lastKey) return;
    if (info && now && info.host === now.host && now.attempts > info.attempts) {
      const w = now.watchers[Math.floor(Math.random() * now.watchers.length)] || {};
      throwOut((MUGSHOT[w.cat] || MUGSHOT.analytics)[0], w.company);
    }
    lastKey = key;
    info = now;
    renderSite(info);
  }

  async function init() {
    settings = { ...DEFAULTS, ...((await chrome.storage.local.get('settings')).settings || {}) };
    drawSettings();
    $('ver').textContent = `v${chrome.runtime.getManifest().version}`;
    if (CFG.WEBSITE_URL) {
      $('about').href = CFG.WEBSITE_URL;
      show('about', true);
    }
    if (CFG.PRO_TEASER && self.PRO_FEATURES) {
      show('proBox', true);
      for (const f of self.PRO_FEATURES) {
        const li = el('li');
        li.append(el('b', '', f.name), ' ' + f.blurb);
        $('proList').append(li);
      }
    }
    $('openReport').addEventListener('click', () => openPage('report.html'));
    const [now] = await chrome.tabs.query({ active: true, currentWindow: true });
    tab = now && /^https?:/.test(now.url || '') ? now : null;
    if (tab) {
      const host = new URL(tab.url).hostname;
      const ask = (m) => send({ ...m, host, tabId: tab.id }).then(() => { said = ''; undo = false; again(); });
      $('pause5').addEventListener('click', () => ask({ type: 'pause', minutes: 5 }));
      $('pauseSite').addEventListener('click', () => ask({ type: 'pause', minutes: 0 }));
      $('resume').addEventListener('click', () => ask({ type: 'resume' }));
    } else renderSite(null);
    await refresh();
    setInterval(refresh, 500);
  }
  init();
})();
