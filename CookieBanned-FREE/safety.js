// CookieBanned page safety: a warning bar for tricky or unencrypted login pages,
// and a red dotted underline on links that go to known-bad sites or say one thing but go somewhere else.
(() => {
  'use strict';
  if (window.top !== window) return;
  if (typeof chrome === 'undefined' || !chrome.runtime) return;
  const S = self.CBSafety;
  if (!S) return;

  const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/;
  let bannerShown = false;

  function showBanner(level, lines) {
    if (bannerShown || !lines.length) return;
    bannerShown = true;
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;top:0;left:0;right:0;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      .b{display:flex;gap:14px;align-items:center;background:${level === 'danger' ? '#b8142f' : '#ffdf96'};color:${level === 'danger' ? '#fff' : '#21151b'};padding:9px 18px 10px;font:500 15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 4px 0 #21151b}
      svg{flex:none;width:46px;height:46px}.t{flex:1}b{display:block;font-weight:800;font-size:16px}button{all:initial;font:700 14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#fff3e2;color:#21151b;border-radius:10px;padding:8px 15px;cursor:pointer;box-shadow:0 3px 0 rgba(33,21,27,.35)}button:focus-visible{outline:3px solid #1f6bff}
    </style><div class="b" role="alert">${self.CB_FACE || ''}<div class="t"><b>${level === 'danger' ? 'This page looks dangerous.' : 'Careful on this page.'}</b><span></span></div><button type="button">Got it</button></div>`;
    root.querySelector('span').textContent = lines.slice(0, 2).join(' ');
    root.querySelector('button').addEventListener('click', () => host.remove());
    document.documentElement.appendChild(host);
  }

  function checkPasswordOverHttp() {
    if (location.protocol !== 'http:' || PRIVATE.test(location.hostname)) return null;
    return document.querySelector('input[type="password"]')
      ? 'This page asks for a password but is not encrypted (HTTP). Anyone on your network could read what you type.'
      : null;
  }

  const marked = new WeakSet();
  function mark(a, color, tip) {
    if (marked.has(a)) return;
    marked.add(a);
    a.style.setProperty('text-decoration', `underline dotted ${color} 2px`, 'important');
    a.style.setProperty('text-underline-offset', '3px', 'important');
    const old = a.getAttribute('title');
    a.setAttribute('title', (old ? old + '\n' : '') + 'CookieBanned: ' + tip);
  }

  async function scan() {
    const links = [...document.querySelectorAll('a[href]')].slice(0, 600);
    const byHost = new Map();
    for (const a of links) {
      let u;
      try {
        u = new URL(a.href);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname) continue;
      if (!byHost.has(u.hostname)) byHost.set(u.hostname, []);
      byHost.get(u.hostname).push(a);
    }
    const hosts = [...byHost.keys()].slice(0, 300);
    const res = await chrome.runtime.sendMessage({ type: 'pageSafety', hosts }).catch(() => null);
    if (!res) return;

    const lines = res.page.reasons.slice();
    const pw = checkPasswordOverHttp();
    if (pw) lines.push(pw);
    if (res.page.level !== 'off' && lines.length) showBanner(res.page.level === 'danger' ? 'danger' : 'warn', lines);

    for (const [host, anchors] of byHost) {
      const bad = res.bad && res.bad[host];
      const local = S.assessUrl(anchors[0].href);
      for (const a of anchors) {
        if (bad) mark(a, '#ff4d4d', bad + '. Think twice before opening it.');
        else if (local.level === 'danger') mark(a, '#ff4d4d', local.reasons[0].text);
        else if (local.level === 'warn') mark(a, '#f5a623', local.reasons[0].text);
        else {
          const d = S.deceptiveLink(a.textContent, a.href, location.hostname);
          if (d) mark(a, '#f5a623', `this link says ${d.shown} but actually goes to ${d.real}.`);
        }
      }
    }
  }

  chrome.storage.local.get(['settings', 'pausedSites', 'safetyOff']).then(({ settings, pausedSites, safetyOff }) => {
    const s = { safety: self.CB_CONFIG ? self.CB_CONFIG.SAFETY_DEFAULT_ON !== false : true, ...(settings || {}) };
    if (!s.safety) return;
    if (self.CB && self.CB.isPaused(safetyOff, location.hostname)) return; // same matching rules as pausing
    if (self.CB && self.CB.isPaused(pausedSites, location.hostname)) return;
    scan();
    setTimeout(scan, 3000);
  });
})();
