// CookieBanned anti-adblock wall remover.
// Some sites cover the page with a box saying "We noticed you're using an ad blocker,
// please turn it off". This finds that box, removes it, and gives you your scrolling back.
// It only acts on boxes that are pinned over the page AND talk about ad blockers AND ask
// you to switch it off, so ordinary articles that mention ad blockers are left alone.

(() => {
  'use strict';

  if (window.top !== window) return; // these walls live in the top page

  const MENTIONS_BLOCKER = /ad[\s-]?block|blocking (our |the )?ads|ads? (is|are) (being )?blocked|block(ed|ing)? (all )?ads/i;
  const ASKS_YOU_TO = /disable|turn(ed)? (it )?off|pause|white-?list|allow-?list|allow (ads|us)|support (us|our)|deactivate|switch (it )?off|detected|unblock|exception/i;

  let removed = 0;
  const MAX_REMOVALS = 10;

  function pinnedAncestor(node) {
    let wall = null;
    for (let el = node.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      const cs = getComputedStyle(el);
      const z = parseInt(cs.zIndex, 10);
      if (cs.position === 'fixed' || (cs.position === 'absolute' && z >= 1000)) wall = el;
    }
    return wall;
  }

  function looksLikeWall(el) {
    const text = el.textContent || '';
    if (text.length > 2500 || !ASKS_YOU_TO.test(text)) return false;
    if (el.querySelector('input[type="password"], input[type="email"], textarea')) return false;
    const modal = el.matches('dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]');
    const r = el.getBoundingClientRect();
    const covers = r.width * r.height >= 0.2 * innerWidth * innerHeight;
    return modal || covers;
  }

  function unlockPage() {
    for (const el of [document.documentElement, document.body]) {
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.overflow === 'hidden' || cs.overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
      if (el === document.body && cs.position === 'fixed') el.style.setProperty('position', 'static', 'important');
      if (/blur/.test(cs.filter)) el.style.setProperty('filter', 'none', 'important');
    }
    if (document.body) {
      for (const el of document.body.children) {
        if (/blur/.test(getComputedStyle(el).filter)) el.style.setProperty('filter', 'none', 'important');
      }
    }
  }

  function checkTextNode(n) {
    const t = n.nodeValue || '';
    if (t.length < 8 || t.length > 800 || !MENTIONS_BLOCKER.test(t)) return false;
    const wall = pinnedAncestor(n);
    if (wall && looksLikeWall(wall)) {
      wall.remove();
      removed++;
      unlockPage();
      return true;
    }
    return false;
  }

  function scan(root) {
    if (removed >= MAX_REMOVALS || !root) return;
    if (root.nodeType === 3) {
      checkTextNode(root);
      return;
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (checkTextNode(n)) return;
    }
  }

  function start() {
    scan(document.body);
    [500, 1500, 3500, 7000, 12000].forEach((ms) => setTimeout(() => scan(document.body), ms));

    const pending = new Set();
    let timer = null;
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType === 1 || node.nodeType === 3) pending.add(node);
        }
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        const nodes = [...pending];
        pending.clear();
        for (const node of nodes) if (node.isConnected) scan(node);
      }, 250);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  chrome.storage.local.get(['settings', 'pausedSites', 'pro', 'proActive']).then(({ settings, pausedSites, pro, proActive }) => {
    const s = self.CB.effective({ antiAdblock: true, ...(settings || {}) }, pro, proActive, location.hostname);
    if (!s.antiAdblock) return;
    if (self.CB && self.CB.isPaused(pausedSites, location.hostname)) return;
    start();
  });
})();
