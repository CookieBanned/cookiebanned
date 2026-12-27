// Tiny helpers shared by the page scripts.
self.CB = {
  // Is this site on a list like { "example.com": expiryTimeOr0 } ?  0 means "until you change it back".
  isPaused(pausedSites, hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
    const now = Date.now();
    for (const [h, expiry] of Object.entries(pausedSites || {})) {
      if (expiry && expiry <= now) continue;
      if (host === h || host.endsWith('.' + h)) return true;
    }
    return false;
  },

  // Settings for this site: your normal settings, plus any Pro per-site profile.
  effective(settings, pro, proActive, hostname) {
    const eff = { ...(settings || {}) };
    if (!proActive || !pro || !pro.profiles) return eff;
    const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
    let best = null;
    let len = -1;
    for (const [k, v] of Object.entries(pro.profiles)) {
      if ((host === k || host.endsWith('.' + k)) && k.length > len) {
        best = v;
        len = k.length;
      }
    }
    return best ? Object.assign(eff, best) : eff;
  },

  isVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.02;
  },

  // The box a piece of text is sitting in, if that box is pinned over the page.
  pinnedBox(node, minZ = 100) {
    let box = null;
    for (let el = node.nodeType === 1 ? node : node.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      const cs = getComputedStyle(el);
      const z = parseInt(cs.zIndex, 10);
      if (cs.position === 'fixed' || cs.position === 'sticky' || (cs.position === 'absolute' && z >= minZ) || el.matches('dialog[open]')) box = el;
    }
    return box;
  },

  // Pop-ups often freeze the page behind them. Once the pop-up is gone, give the scrolling back.
  unlockScroll() {
    // Some apps never scroll the page itself. If there is nothing below the fold, there is nothing to unlock.
    const tall = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0) > innerHeight + 40;
    for (const el of [document.documentElement, document.body]) {
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (tall && (cs.overflow === 'hidden' || cs.overflowY === 'hidden' || cs.overflowY === 'clip')) el.style.setProperty('overflow', 'auto', 'important');
      if (tall && el === document.body && cs.position === 'fixed') {
        const top = parseInt(cs.top, 10) || 0;
        el.style.setProperty('position', 'static', 'important');
        if (top < 0) window.scrollTo(0, -top); // the page was being held at this height
      }
      if (/blur/.test(cs.filter)) el.style.setProperty('filter', 'none', 'important');
    }
    for (const el of document.body ? document.body.children : []) if (/blur/.test(getComputedStyle(el).filter)) el.style.setProperty('filter', 'none', 'important');
  },

  // A short, steady way to find this box again next time.
  nameOf(el) {
    const esc = (s) => CSS.escape(s);
    const only = (sel) => {
      try {
        return document.querySelectorAll(sel).length === 1;
      } catch {
        return false;
      }
    };
    if (el.id && !/\d{4,}/.test(el.id) && only('#' + esc(el.id))) return '#' + esc(el.id);
    const parts = [];
    for (let n = el, d = 0; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement, d++) {
      let part = n.localName;
      const cls = [...n.classList].filter((c) => !/\d{3,}/.test(c)).slice(0, 2);
      if (cls.length) part += cls.map((c) => '.' + esc(c)).join('');
      const same = [...n.parentElement.children].filter((x) => x.localName === n.localName);
      if (same.length > 1 && (!cls.length || d > 3)) part += `:nth-of-type(${same.indexOf(n) + 1})`;
      parts.unshift(part);
      const sel = parts.join(' > ');
      if (only(sel)) return sel;
    }
    return parts.join(' > ');
  },
};
