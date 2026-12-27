// CookieBanned in the page. Runs inside every page (and frame) and deals with cookie banners the way you chose:
//   max      - press "reject" or "only necessary". Notices with nothing to choose are hidden.
//   balanced - the same, but a banner without any way to say no is hidden too.
//   hide     - don't choose anything, just hide the banner.
// It never presses "accept", in any of them.
(() => {
  'use strict';
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
  if (!/^https?:$/.test(location.protocol)) return;
  const { isVisible, pinnedBox, unlockScroll, nameOf } = self.CB;
  const isTop = window.top === window;
  const send = (m) => chrome.runtime.sendMessage(m).catch(() => null);

  let mode = 'max';
  let done = false; // a banner was handled in this frame
  let engineState = '';
  const born = Date.now();

  function report(how, cmp) {
    if (done) return;
    done = true;
    send({ type: 'bannerDone', how, cmp });
    if (isTop) setTimeout(freeScroll, 700);
  }

  // The banner is gone, but some pages stay frozen behind it.
  function freeScroll() {
    const middle = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    if (middle && pinnedBox(middle, 1000)) return; // something else is open on top, leave it
    unlockScroll();
  }

  // ---------- 1. The engine (DuckDuckGo's autoconsent) ----------
  function startEngine(r) {
    const engine = new self.CBAutoConsent(async (m) => {
      if (m.type === 'eval') {
        const res = await send({ type: 'bannerEval', snippetId: m.snippetId });
        engine.receiveMessageCallback({ type: 'evalResp', id: m.id, result: res ? res.result : false });
      } else if (m.type === 'autoconsentDone') {
        report(m.isCosmetic ? 'hidden' : 'rejected', m.cmp);
      } else if (m.type === 'report') {
        engineState = m.state && m.state.lifecycle;
      }
    });
    engine.receiveMessageCallback({ type: 'initResp', rules: r.rules, config: r.config });
  }

  // ---------- 2. A second look, for banners the engine doesn't know ----------
  // "Cookie" on its own can be a biscuit, a game or a dog. These are the ways a consent banner says it.
  const COOKIE_WORD = new RegExp(
    [
      'cookies',
      'cookie[- ]?(policy|policies|consent|notice|settings?|preferences|banner|law|statement|richtlinie|einstellungen|hinweis|beleid|politik|voorkeuren)',
      '(utilizz\\p{L}+|usa|uso|plik\\p{L}*|di|i|dei|use|uses|using|dụng|menggunakan|使用) ?(\\S+ )?cookie',
      'cookie ?[をのはが及]',
      'kakor|evästee|informasjonskaps|sütik|süti-|çerez|печенье|файл\\p{L}* cookie|クッキー|쿠키|คุกกี้|עוגיות|ملفات تعريف الارتباط',
    ].join('|'),
    'iu'
  );
  const PARTNER_TALK = /we and our (\S+ )?partners|store and\/or access information|personali[sz]ed (ads|advertising)|tracking technolog|legitimate interest|do not sell (or share )?my/i;
  // "Decline" also lives in sign-in pages, invitations and contracts. Those are none of our business.
  const NOT_OURS = /access to your|wants? (to )?(access|permission)|sign(ing)? in|log ?in to|authori[sz]e|invit(e|ation)|your account|terms of (service|use) .{0,40}(accept|agree) to continue|order|payment|delivery|contract/i;
  const WEB_TALK = /consent|track|analy|personali[sz]|web ?site|our site|experience|partners|privacy|necessary|preferences/i;
  const cookieTalk = (t) => PARTNER_TALK.test(t) || (COOKIE_WORD.test(t) && (!NOT_OURS.test(t) || WEB_TALK.test(t)));
  const ONLY_NEEDED = [
    /\b(only|just)\s+(strictly\s+)?(necessary|essential|required|needed)\b/,
    /\b(strictly\s+)?(necessary|essential|required|essentials)\s+(cookies\s+)?only\b/,
    /\b(nur|solo|apenas|alleen|kun|endast|bara|tylko|uniquement|seulement|sadece|csak|pouze)\s+(\S+\s+)?(notwendig\S*|erforderlich\S*|essenziell\S*|essentiell\S*|necesari\S*|esencial\S*|necess\S*|noodzakelijk\S*|nødvendig\S*|nödvändig\S*|niezbędn\S*|nécessaires?|essentiels?|gerekli|szükséges\S*|nezbytn\S*)/,
  ];
  const SAYS_NO = [
    /^(reject|decline|deny|refuse|disagree|opt out)\b/,
    /^(i )?(do not|don't|don’t) (accept|agree|consent|allow)/,
    /^(no,? thanks?|no thank you)\b/,
    /^continue without (accepting|agreeing|consent)/,
    /^(tout refuser|refuser|je refuse|continuer sans accepter)/,
    /^(alle(s)? ablehnen|ablehnen|nicht zustimmen)/,
    /^(rechazar|denegar|no acepto)/,
    /^(rifiuta|rifiuto|continua senza accettare|non accetto)/,
    /^(rejeitar|recusar)/,
    /^(alles weigeren|weigeren|alles afwijzen|afwijzen)/,
    /^(afvis|avvis|avslå|avvisa|neka|hylkää|kiellä|odrzuć|odmów|odmítnout|odmietnuť|elutasít|reddet|respinge|odbij|rebutja|keeldu|atmesti|noraidīt|tolak|từ chối)/,
    /^(отклонить|отказаться|запретить|відхилити|отхвърл|απόρριψη|拒否|すべて拒否|全て拒否|同意しない|拒绝|全部拒绝|拒絕|全部拒絕|거부|모두 거부|ปฏิเสธ|رفض|דחה|דחיית)/,
  ];
  const BANNER_BUTTON = /accept|agree|allow|got it|^ok$|okay|understand|continue|consent|reject|decline|deny|settings|preferences|manage|choices|close|zustimmen|accepter|aceptar|accetta/i;
  const CLICKABLE = 'button, a, [role="button"], input[type="button"], input[type="submit"]';

  const clean = (t) => (t || '').toLowerCase().replace(/[^\p{L}\p{N}\s'’,-]/gu, ' ').replace(/\s+/g, ' ').trim();
  function saysNo(text) {
    const t = clean(text);
    if (!t || t.length > 48) return false;
    if (ONLY_NEEDED.some((re) => re.test(t))) return true;
    return SAYS_NO.some((re) => re.test(t));
  }
  const label = (el) => el.innerText || el.value || el.getAttribute('aria-label') || el.title || '';

  // Everything on the page, including inside open shadow roots.
  function* roots() {
    yield document;
    if (!document.body) return;
    let n = 0;
    for (const el of document.querySelectorAll('*')) {
      if (el.shadowRoot) yield el.shadowRoot;
      if (++n > 6000) return;
    }
  }

  // The banner a "no" button belongs to. It has to talk about cookies and be a pinned box, a dialog, or a whole consent frame.
  function bannerAround(el) {
    if (!isTop) {
      const text = (document.body && document.body.innerText) || '';
      return text.length < 6000 && cookieTalk(text) ? document.body : null;
    }
    for (let n = el.parentElement || (el.getRootNode().host), d = 0; n && n !== document.body && d < 14; n = n.parentElement || (n.getRootNode && n.getRootNode().host), d++) {
      const text = n.textContent || '';
      if (text.length > 6000) return null;
      if (!cookieTalk(text) || n.querySelector('input[type="password"], textarea')) continue;
      const cs = getComputedStyle(n);
      const pinned = cs.position === 'fixed' || cs.position === 'sticky' || (cs.position === 'absolute' && parseInt(cs.zIndex, 10) > 9);
      if (pinned || n.matches('dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]') || /cookie|consent|gdpr|cmp/i.test(`${n.id} ${n.className && n.className.baseVal === undefined ? n.className : ''}`)) return n;
    }
    return null;
  }

  function pressNo() {
    for (const root of roots()) {
      for (const el of root.querySelectorAll(CLICKABLE)) {
        const quick = el.textContent || el.value || el.getAttribute('aria-label') || '';
        if (quick.length > 90 || !saysNo(quick) || !isVisible(el) || !saysNo(label(el))) continue;
        if (!bannerAround(el)) continue;
        el.click();
        return true;
      }
    }
    return false;
  }

  function looksLikeBanner(el) {
    const text = el.textContent || '';
    if (text.length > 3000 || !cookieTalk(text)) return false;
    if (el.querySelector('input[type="password"], input[type="email"], textarea')) return false;
    if (el.matches('header, nav, main') || el.querySelector('main, article')) return false;
    return [...el.querySelectorAll(CLICKABLE)].some((b) => BANNER_BUTTON.test(label(b).trim()));
  }
  const FRAMES = 'iframe[id^="sp_message_iframe"], iframe[src*="privacy-mgmt"], iframe[src*="consent"], iframe[title*="cookie" i], iframe[title*="consent" i], iframe[id*="cmp" i]';
  function findBanner() {
    for (const f of document.querySelectorAll(FRAMES)) if (isVisible(f)) return pinnedBox(f, 1) || f;
    if (!document.body) return null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const t = n.nodeValue || '';
      if (t.length < 8 || t.length > 1500 || !cookieTalk(t)) continue;
      const box = pinnedBox(n, 10);
      if (box && isVisible(box) && looksLikeBanner(box)) return box;
    }
    for (const el of document.querySelectorAll('*')) if (el.shadowRoot && COOKIE_WORD.test(el.shadowRoot.textContent || '') && [...el.shadowRoot.querySelectorAll(CLICKABLE)].some((b) => isVisible(b) && BANNER_BUTTON.test(label(b)))) return el;
    return null;
  }

  function hide(el) {
    el.style.setProperty('display', 'none', 'important');
    // the grey sheet behind it, if there is one
    for (const s of document.querySelectorAll('body > div, body > span')) {
      const cs = getComputedStyle(s);
      const seeThrough = /rgba\(.*, ?0?\.\d+\)|\/ ?0?\.\d+\)/.test(cs.backgroundColor) || Number(cs.opacity) < 0.95;
      if (cs.position === 'fixed' && seeThrough && !s.textContent.trim() && s.offsetWidth >= innerWidth * 0.98 && s.offsetHeight >= innerHeight * 0.95 && cs.pointerEvents !== 'none') s.style.setProperty('display', 'none', 'important');
    }
    unlockScroll();
  }

  function secondLook(last) {
    if (done) return;
    // The engine knows this one and is on it. Give it a few seconds before stepping in.
    if (/^(cmpDetected|openPopupDetected|runningOptOut)$/.test(engineState) && Date.now() - born < 6500) return;
    if (mode !== 'hide' && pressNo()) return report('rejected', 'by its words');
    if (isTop && (mode === 'hide' || (mode === 'balanced' && last))) {
      const el = findBanner();
      if (el) {
        hide(el);
        report('hidden', 'by its looks');
      }
    }
  }

  // ---------- 3. "Kick it out": you pressed the button because something is still there ----------
  function biggestOverlay() {
    let best = null;
    let size = 0;
    const spots = [[0.5, 0.5], [0.5, 0.88], [0.5, 0.97], [0.12, 0.9], [0.88, 0.9], [0.5, 0.2], [0.5, 0.04], [0.9, 0.5]];
    for (const [x, y] of spots) {
      const el = document.elementFromPoint(innerWidth * x, innerHeight * y);
      const box = el && pinnedBox(el, 10);
      if (!box || !isVisible(box) || box.matches('header, nav') || box.querySelector('main, article')) continue;
      const r = box.getBoundingClientRect();
      const isBar = r.top <= 2 && r.height < 140 && box.querySelector('nav, [role="navigation"], [role="search"], input[type="search"]');
      if (!isBar && r.width * r.height > size) {
        best = box;
        size = r.width * r.height;
      }
    }
    return best;
  }
  function kick() {
    if (mode !== 'hide' && pressNo()) {
      done = false;
      report('rejected', 'by its words');
      return { ok: true, how: 'rejected' };
    }
    const el = findBanner() || biggestOverlay();
    if (!el) return { ok: false };
    const cookie = COOKIE_WORD.test(el.textContent || '') || el.localName === 'iframe' || !!el.querySelector('iframe');
    const selector = nameOf(el);
    hide(el);
    send({ type: 'kickAdd', selector });
    if (cookie) {
      done = false;
      report('hidden', 'kicked out by you');
    } else send({ type: 'popupDone', n: 1 });
    return { ok: true, how: 'hidden' };
  }

  // ---------- The little note in the corner ----------
  const fmtTime = (sec) => (sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.floor(sec / 60)}m${sec % 60 ? ` ${sec % 60}s` : ''}` : `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`);
  let note = null;
  function toast(msg) {
    if (note) note.remove(); // one at a time
    const n = Number(msg.attempts) || 0;
    const total = Number(msg.totalSeconds) || 0;
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      .t{display:flex;gap:12px;align-items:center;max-width:330px;background:#21151b;color:#fff3e2;border-radius:18px;padding:10px 18px 11px 11px;font:500 14px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 0 0 3px #f5b83d,0 12px 34px rgba(20,0,8,.45);transform:translateY(130%);opacity:0;transition:transform .32s cubic-bezier(.2,1.5,.4,1),opacity .2s}
      .t.on{transform:none;opacity:1}svg{flex:none;width:54px;height:54px}b{display:block;color:#f5b83d;font-size:16px;font-weight:800;line-height:1.2}small{display:block;font-size:12px;color:#d9bfb3;margin-top:2px}
      @media (prefers-reduced-motion:reduce){.t{transition:opacity .2s;transform:none}}</style>
      <div class="t" role="status">${self.CB_FACE || ''}<div><b></b><span></span><small></small></div></div>`;
    if (msg.note) {
      root.querySelector('b').textContent = msg.note;
      for (const x of root.querySelectorAll('.t span,.t small')) x.remove();
    } else {
      root.querySelector('b').textContent = msg.how === 'hidden' ? 'Shown the door.' : 'Cookie banned.';
      root.querySelector('span').textContent = `Cookie banner ${msg.how === 'hidden' ? 'hidden' : 'rejected'}${n ? `, ${n} tracking attempt${n === 1 ? '' : 's'} stopped` : ''}.`;
      root.querySelector('small').textContent = total > (Number(msg.seconds) || 0) ? `About ${fmtTime(total)} saved so far.` : `About ${fmtTime(Number(msg.seconds) || 0)} saved.`;
    }
    document.documentElement.appendChild(host);
    note = host;
    const box = root.querySelector('.t');
    requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
    const away = () => {
      box.classList.remove('on');
      setTimeout(() => host.remove(), 350);
    };
    box.addEventListener('click', away);
    setTimeout(away, 4800);
  }

  if (isTop) {
    chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
      if (msg && msg.type === 'toast') toast(msg);
      if (msg && msg.type === 'kick') reply(kick());
    });
  }

  // ---------- Start ----------
  function whenReady(fn) {
    if (document.readyState === 'loading') addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }
  (async () => {
    const r = await send({ type: 'bannerInit' });
    if (!r || r.off) return;
    mode = r.mode;
    if (r.kicks && r.kicks.length) {
      const style = document.createElement('style');
      style.textContent = r.kicks.map((s) => `${s}{display:none!important}`).join('\n');
      (document.head || document.documentElement).appendChild(style);
      whenReady(() => setTimeout(() => r.kicks.some((s) => document.querySelector(s)) && freeScroll(), 1200));
    }
    if (r.rules) startEngine(r);
    whenReady(() => {
      const times = mode === 'hide' ? [60, 400, 1200, 2500, 5000, 9000] : [900, 2000, 3500, 6800, 9500, 14000];
      times.forEach((ms, i) => setTimeout(() => secondLook(i >= times.length - 3), ms));
      if (mode === 'hide' && isTop) [600, 2600, 6000].forEach((ms) => setTimeout(freeScroll, ms));
      // Banners like to turn up late, so keep half an eye open for the first half minute.
      let timer = null;
      const watch = new MutationObserver(() => {
        if (!timer && Date.now() - born > 900) timer = setTimeout(() => ((timer = null), secondLook(false)), 600);
      });
      watch.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(() => watch.disconnect(), 30000);
    });
  })();
})();
