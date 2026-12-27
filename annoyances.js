// CookieBanned pop-up patrol: newsletter boxes, notification begging, uninvited sign-in boxes.
// annoyances.css (made from Fanboy's lists) already keeps the known ones invisible. This file
//   1. counts them and gives you your scrolling back,
//   2. spots the ones nobody has listed yet: a box that jumps out by itself, wants your email
//      and talks like a newsletter,
//   3. counts the requests doorbell.js turned away.
(() => {
  'use strict';
  if (window.top !== window || typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
  const { isVisible, pinnedBox, unlockScroll } = self.CB;
  const tell = (n) => chrome.runtime.sendMessage({ type: 'popupDone', n }).catch(() => {});

  // Pages often ask in their very first line of code, so listen from the start and count once we know the settings.
  let asks = 0;
  let on = false;
  addEventListener('__cb_ask', () => {
    if (++asks > 12) return;
    if (on) tell(1);
  });

  // Anything you opened yourself is yours to keep.
  let touched = 0;
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, (e) => e.isTrusted && (touched = Date.now()), true);
  const uninvited = () => Date.now() - touched > 1500;
  // Pressing "Join our newsletter" yourself means you want to see the box, even one from the list.
  let wanted = 0;
  addEventListener('click', (e) => {
    const b = e.isTrusted && e.target.closest && e.target.closest('a, button, [role="button"], input[type="button"], input[type="submit"], label');
    if (b && /news ?letter|subscribe|sign ?up|mailing|e-?mail|join|updates|offers?\b|notif|alerts?\b/i.test(`${b.innerText || b.value || ''} ${b.getAttribute('aria-label') || ''}`)) wanted = Date.now();
  }, true);

  const TALK = /news ?letter|subscribe|mailing list|join (our|the|us|\d)|sign ?up (for|to|and|now|today)|stay (in|up to) (the loop|touch|date)|don.t miss|never miss|\d ?% off|% off your|off your (first|next)|exclusive (offers|deals|access)|in(to)? your inbox|be the first to|unlock (\d|your|a )|get (the )?(latest|updates)|wait!|before you go/i;
  const QUIET_PAGE = /\/(log-?in|sign-?in|sign-?up|register|subscribe|newsletter|account|checkout|cart|unsubscribe|preferences)\b/i;

  function isBeggar(box) {
    if (!box || !isVisible(box) || box.matches('header, nav, main, form[action*="search"]')) return false;
    const text = box.innerText || '';
    if (text.length > 1600 || !TALK.test(text)) return false;
    if (box.querySelector('input[type="password"], textarea, main, article, [autocomplete*="cc-"]')) return false;
    const mail = [...box.querySelectorAll('input')].some((i) => i.type === 'email' || /e-?mail/i.test(`${i.name} ${i.id} ${i.placeholder} ${i.getAttribute('aria-label') || ''}`));
    if (!mail) return false;
    const r = box.getBoundingClientRect();
    const share = (Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / (innerWidth * innerHeight);
    const bar = r.top <= 1 && r.height < 90; // a slim strip along the top is no bother
    return share > 0.05 && !bar;
  }

  const thrown = new WeakSet();
  let known = '';
  let first = true; // the first time we look at this page
  const seen = new WeakMap(); // box -> what it looked like last time
  let count = 0;
  function bounce(box) {
    if (thrown.has(box)) return;
    thrown.add(box);
    // Take the grey sheet behind it too, when it is the box's own wrapper or next-door neighbour.
    box.style.setProperty('display', 'none', 'important');
    for (const s of box.parentElement ? box.parentElement.children : []) {
      const cs = getComputedStyle(s);
      if (cs.position === 'fixed' && s.offsetWidth >= innerWidth * 0.98 && s.offsetHeight >= innerHeight * 0.95 && !(s.innerText || '').trim()) s.style.setProperty('display', 'none', 'important');
    }
    unlockScroll();
    count++;
    tell(1);
  }

  function look() {
    if (count > 12 || !document.body) return;
    // 1. One from the list (the style sheet keeps it hidden). Many pages carry such a box around and never open it,
    //    so it only counts when it appears or changes while you are here, or when the page is frozen behind it.
    if (known) {
      const frozen = [document.documentElement, document.body].some((e) => getComputedStyle(e).overflowY === 'hidden');
      let fresh = false;
      for (const el of document.querySelectorAll(known)) {
        if (thrown.has(el) || (!el.childElementCount && el.localName !== 'iframe')) continue;
        const now = `${el.className}|${el.getAttribute('style')}|${el.hidden}|${el.getAttribute('aria-hidden')}|${el.hasAttribute('open')}`, before = seen.get(el);
        seen.set(el, now);
        if (before === undefined ? first && !frozen : before === now) continue;
        thrown.add(el);
        if (Date.now() - wanted < 2500) {
          el.style.setProperty('display', 'block', 'important');
          continue;
        }
        let inside = false;
        for (let p = el.parentElement; p; p = p.parentElement) if (thrown.has(p)) inside = true;
        if (!inside) fresh = true;
      }
      first = false;
      if (fresh) {
        count++;
        tell(1);
        const middle = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        if (!middle || !pinnedBox(middle, 1000)) unlockScroll();
      }
    }
    // 2. a new one?
    if (!uninvited() || QUIET_PAGE.test(location.pathname)) return;
    for (const i of document.querySelectorAll('input[type="email"], input[name*="mail" i], input[placeholder*="mail" i]')) {
      const box = pinnedBox(i, 10);
      if (box && !thrown.has(box) && isBeggar(box)) bounce(box);
    }
  }

  let timer = null;
  function start() {
    chrome.runtime.sendMessage({ type: 'popupBook' }).then((r) => (known = r || ''), () => {}).finally(look);
    [1500, 4000, 8000, 15000, 30000].forEach((ms) => setTimeout(look, ms));
    new MutationObserver(() => {
      if (!timer) timer = setTimeout(() => ((timer = null), look()), 350);
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'open', 'aria-hidden'] });
  }

  chrome.storage.local.get(['settings', 'pausedSites', 'pro', 'proActive']).then(({ settings, pausedSites, pro, proActive }) => {
    const s = self.CB.effective({ popups: true, asks: true, ...(settings || {}) }, pro, proActive, location.hostname);
    if ((!s.popups && !s.asks) || self.CB.isPaused(pausedSites, location.hostname)) return;
    on = true;
    if (asks) tell(Math.min(asks, 12));
    if (s.popups) start();
  });
})();
