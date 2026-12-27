// The page you see once, right after installing.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const door = new Door($('door'), { biggest: 5.4, at: (w, s) => (w > 760 ? Math.min(w - 30 * s, w / 2 + 330) : w - 26 * s) });
  const NAMES = { banner: 'Cookie banner', letter: 'Newsletter pop-up', ad: 'Loud ad', tracker: 'Tracker', bell: '“Allow notifications?”', preroll: 'Video ad', pixel: 'Tracking pixel', junk: 'Link junk', peeper: 'Tab peeker' };
  const walk = (kind) => door.send({ kind, name: NAMES[kind] });
  document.fonts.ready.then(() => {
    door.fit();
    door.say('Evening.', 2.2);
    if (!calm) setTimeout(() => walk('banner'), 1500);
  });
  $('try').addEventListener('click', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    if (calm) return door.say('Not tonight.');
    for (const kind of k === 'all' ? Object.keys(NAMES) : [k]) walk(kind);
  });

  const LIST = [
    ['banner', '#8fb9ff', 0.6, 'Cookie banners', 'He says no for you. He knows about 2,000 kinds.'],
    ['ad', '#ff9ac4', 0.72, 'Ads', 'Blocked before they load, and the empty box goes too.'],
    ['tracker', '#cdb4ee', 0.62, 'Trackers', 'Stopped, counted, and used to grade every site A to F.'],
    ['letter', '#ff8f9f', 0.72, 'Newsletter pop-ups', 'Shown out, and the page scrolls again.'],
    ['bell', '#9fdcf5', 0.6, '“Allow notifications?”', 'Refused, unless you clicked something first.'],
    ['preroll', '#ffd98a', 0.66, 'YouTube ads', 'Muted, fast-forwarded and skipped.'],
    ['wall', '#f3b79a', 0.68, 'Ad blocker walls', 'Taken down so you can keep reading.'],
    ['peeper', '#a8e6cf', 0.68, 'Tab peekers', 'Sites can’t tell when you look at another tab.'],
    ['junk', '#c6e88f', 0.64, 'Link junk', 'Tracking tags are cut off the links you open.'],
  ];
  for (const [kind, color, s, title, text] of LIST) {
    const li = document.createElement('li'), h = document.createElement('h3'), p = document.createElement('p');
    h.textContent = title;
    p.textContent = text;
    li.append(portrait(kind, '', 84, 84, color, s), h, p);
    $('cast').append(li);
  }

  // The same switch as in the popup.
  const draw = (on) => { $('safety').checked = on; $('onoff').textContent = on ? 'on' : 'off'; };
  const read = async () => (await chrome.storage.local.get('settings')).settings || {};
  read().then((s) => draw(s.safety ?? self.CB_CONFIG.SAFETY_DEFAULT_ON !== false));
  $('safety').addEventListener('change', async (e) => {
    draw(e.target.checked);
    await chrome.storage.local.set({ settings: { ...(await read()), safety: e.target.checked } });
  });
})();
