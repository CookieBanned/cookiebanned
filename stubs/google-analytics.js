// A polite stand-in for Google Analytics and Google Tag Manager. It collects nothing, but it answers,
// so a "buy" button that waits for "yes, I counted that" still works.
(() => {
  'use strict';
  const none = () => {};
  const soon = (f) => {
    if (typeof f === 'function') setTimeout(() => { try { f(); } catch (e) {} }, 0);
  };
  const answer = (args) => {
    for (const a of args) if (a && typeof a === 'object') { soon(a.hitCallback); soon(a.eventCallback); soon(a.event_callback); }
  };
  const tracker = new Proxy({}, { get: (_, k) => (k === 'get' ? () => '' : k === 'send' ? (...a) => answer(a) : k === 'then' ? undefined : none) });
  function ga(...args) {
    if (typeof args[0] === 'function') return void soon(() => args[0](tracker));
    answer(args);
  }
  Object.assign(ga, { create: () => tracker, getByName: () => tracker, getAll: () => [tracker], remove: none, loaded: true });
  const name = window.GoogleAnalyticsObject || 'ga';
  const waiting = (window[name] && window[name].q) || [];
  window[name] = ga;
  for (const a of waiting) ga(...a);
  // the old _gaq list
  const gaq = window._gaq;
  window._gaq = { push: (...items) => { for (const i of items) if (typeof i === 'function') soon(i); else if (Array.isArray(i)) answer(i); return 1; } };
  if (Array.isArray(gaq)) window._gaq.push(...gaq);
  // gtag and Tag Manager talk through this list
  const list = (window.dataLayer = window.dataLayer || []);
  const read = (i) => { if (i && typeof i === 'object') { answer([i]); if (typeof i.length === 'number') answer(Array.from(i)); } };
  Array.from(list).forEach(read);
  const push = list.push;
  list.push = function (...items) { items.forEach(read); return push.apply(list, items); };
  window.google_tag_manager = window.google_tag_manager || {};
})();
