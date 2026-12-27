// CookieBanned "nothing to see here". Runs inside the page before its own scripts, while Block ads is on.
// Many sites check for an ad blocker by looking for things a real ad script would have left behind.
// We leave them there. (Loading an ad script also "works": Chrome hands over the empty stand-ins in /stubs.)
(() => {
  'use strict';
  try {
    if (!window.adsbygoogle) window.adsbygoogle = { loaded: true, push() {} };
    if (typeof window.canRunAds === 'undefined') window.canRunAds = true;
    if (typeof window.isAdBlockActive === 'undefined') window.isAdBlockActive = false;
  } catch (e) {}
})();
