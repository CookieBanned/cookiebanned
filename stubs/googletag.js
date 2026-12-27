// A polite stand-in for Google's ad tag. It answers every question with "fine", and shows no ads.
(() => {
  'use strict';
  const yes = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : yes),
    apply: () => yes,
  });
  const run = (f) => {
    try {
      if (typeof f === 'function') f();
    } catch (e) {}
    return 1;
  };
  const old = (window.googletag && window.googletag.cmd) || [];
  const tag = { apiReady: true, pubadsReady: true, getVersion: () => '1', cmd: { push: (...fs) => fs.forEach(run) || 1, length: 0 } };
  window.googletag = new Proxy(tag, { get: (t, k) => (k in t ? t[k] : yes), set: (t, k, v) => ((t[k] = v), true) });
  Array.from(old).forEach(run);
})();
