// CookieBanned "anti tab-peeking".
// Runs inside the page itself (not the extension sandbox) before the site's own scripts.
// Websites can tell when you switch to another tab by asking the browser
// "is this tab hidden?" and by listening for "the tab lost focus" events.
// We make the answer always "no, still here", and swallow the events.
(() => {
  'use strict';

  const fake = (obj, key, value) => {
    try {
      Object.defineProperty(obj, key, { configurable: true, enumerable: true, get: () => value });
    } catch (e) {}
  };

  fake(Document.prototype, 'hidden', false);
  fake(Document.prototype, 'webkitHidden', false);
  fake(Document.prototype, 'visibilityState', 'visible');
  fake(Document.prototype, 'webkitVisibilityState', 'visible');
  try {
    Document.prototype.hasFocus = function hasFocus() {
      return true;
    };
  } catch (e) {}

  // Only the window/document's own events are swallowed. Focus and blur on
  // inputs and buttons also pass through here (they run in the capture phase),
  // and those must keep working or forms would break.
  const swallow = (e) => {
    if (e.target === window || e.target === document) e.stopImmediatePropagation();
  };
  for (const type of ['visibilitychange', 'webkitvisibilitychange', 'blur', 'focus']) {
    window.addEventListener(type, swallow, true);
    document.addEventListener(type, swallow, true);
  }
})();
