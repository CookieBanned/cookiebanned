// CookieBanned YouTube ad skipper.
// We do NOT block anything on YouTube (that is what turns the player black).
// Instead, when YouTube starts playing an ad, we mute it, fast-forward to the end,
// and press "Skip" when that button shows up. Then we put your sound and speed back.
// YouTube changes its page often, so the button/class names below may need updating.
(() => {
  'use strict';
  if (window.top !== window) return;

  const SKIP_BUTTONS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button',
  ];
  // If YouTube renames its Skip button, we still find any visible button saying "Skip" inside the ad area.
  const AD_AREAS = '.ytp-ad-module, [class*="ad-player-overlay"], [class*="ytp-ad-"]';
  const HIDE_CSS = `
    #masthead-ad, ytd-ad-slot-renderer, ytd-display-ad-renderer,
    ytd-promoted-sparkles-web-renderer, ytd-banner-promo-renderer,
    .ytp-ad-overlay-container { display: none !important; }`;

  let saved = null; // sound/speed to put back after the ad
  let counted = false; // we tell the extension about each ad once

  const visible = (el) => el && el.getClientRects().length > 0;

  function pressSkip(player) {
    for (const sel of SKIP_BUTTONS) {
      for (const b of document.querySelectorAll(sel)) if (visible(b)) b.click();
    }
    // Newer one-button "Skip" pop-ups: any visible button in the player whose whole label is "Skip" / "Skip ad(s)".
    for (const b of player.querySelectorAll('button, [role="button"], a')) {
      if (visible(b) && /^\s*skip( ads?)?\s*$/i.test(b.innerText || b.getAttribute('aria-label') || '')) b.click();
    }
    for (const area of player.querySelectorAll(AD_AREAS)) {
      for (const b of area.querySelectorAll('button, [role="button"]')) {
        if (visible(b) && /^\s*skip/i.test(b.innerText || b.getAttribute('aria-label') || '')) b.click();
      }
    }
  }

  function tick() {
    const player = document.querySelector('.html5-video-player');
    const video = player && (player.querySelector('video.html5-main-video') || player.querySelector('video'));
    if (!player || !video) return;

    if (player.classList.contains('ad-showing')) {
      if (!saved) saved = { muted: video.muted, rate: video.playbackRate };
      pressSkip(player);
      video.muted = true;
      video.playbackRate = 16;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        if (!counted) {
          counted = true;
          chrome.runtime.sendMessage({ type: 'adSkipped', seconds: video.duration }).catch(() => {});
        }
        video.currentTime = Math.max(0, video.duration - 0.1);
      }
    } else {
      if (saved) {
        video.muted = saved.muted;
        video.playbackRate = saved.rate;
        saved = null;
        counted = false;
      }
      // An ad pop-up that doesn't set the "ad-showing" flag (e.g. a one-button Skip card).
      if (player.querySelector('[class*="ytp-ad-"], [class*="ad-player-overlay"]')) pressSkip(player);
    }
  }

  function start() {
    const style = document.createElement('style');
    style.textContent = HIDE_CSS;
    (document.head || document.documentElement).appendChild(style);
    setInterval(tick, 250);
  }

  chrome.storage.local.get(['settings', 'pausedSites']).then(({ settings, pausedSites }) => {
    const s = { ytSkip: true, ...(settings || {}) };
    if (!s.ytSkip) return;
    if (self.CB && self.CB.isPaused(pausedSites, location.hostname)) return;
    start();
  });
})();
