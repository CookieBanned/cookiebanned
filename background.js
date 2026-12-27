// CookieBanned background worker.
// Jobs: watch for tracker requests, keep per-tab and lifetime stats, grade sites,
// run the live counter on the toolbar icon, handle pausing, and switch every
// feature on and off to match your settings.

importScripts('config.js', 'trackers.js', 'safety-core.js', 'third_party/autoconsent-worker.js');

// Extra modules (loaded at the bottom) plug into these.
const extraHandlers = []; // each: async (msg, sender) => result or undefined
const summaryHooks = []; // each: (state) => object merged into the popup summary
const extraReady = []; // promises to wait for before answering
const stopHooks = []; // each: ({ tabId, host, company, cat, domain }) => called whenever something is really stopped

const DEFAULT_SETTINGS = {
  enabled: true, // handle cookie banners
  consentMode: 'max', // 'max' = reject, 'balanced' = reject or else hide, 'hide' = just hide
  blockTrackers: true,
  blockAds: true,
  antiAdblock: true, // beat "please turn off your ad blocker" walls
  antiPeek: true, // anti tab-peeking
  ytSkip: true, // skip YouTube ads
  gpc: true, // send the "do not sell my data" signal
  cleanLinks: true, // strip tracking junk from links
  popups: true, // hide newsletter pop-ups and other begging boxes
  asks: true, // refuse "allow notifications?" and "sign in with Google" boxes nobody asked for
  showToast: true,
  safety: self.CB_CONFIG.SAFETY_DEFAULT_ON !== false, // warn about dangerous and look-alike sites
  safetyFeed: true, // download a public list of malware sites once a day
};
const SECONDS_PER_BANNER = self.CB_CONFIG.SECONDS_PER_BANNER;
const GRADE_COLORS = { A: '#17803f', B: '#5c8a17', C: '#b87a0c', D: '#cf5a16', F: '#b8142f' };
const WEIGHTS = { ads: 7, replay: 10, social: 4, analytics: 3 }; // points lost per tracker
const REASON_NAMES = {
  ads: ['ad tracker', 'ad trackers'],
  replay: ['session recorder', 'session recorders'],
  social: ['social-media tracker', 'social-media trackers'],
  analytics: ['analytics tracker', 'analytics trackers'],
};
const CAT_ORDER = { replay: 0, ads: 1, social: 2, analytics: 3, custom: 4 };

const TRACKER_MAP = new Map(
  self.TRACKERS.map(([domain, cat, company]) => [domain, { cat, company }])
);

// The big lists (made from EasyList by tools/make-lists.py). Chrome does the blocking by itself.
// These are only here so we can say who it was.
let adNames = new Set();
let trackerNames = new Set();
const namesReady = (async () => {
  const load = async (file) => new Set((await (await fetch(chrome.runtime.getURL('lists/' + file))).text()).split('\n').filter(Boolean));
  [adNames, trackerNames] = await Promise.all([load('ads.txt'), load('trackers.txt')]);
})().catch(() => {});

// ---------- Settings (mirrored to Chrome's own sync so they follow you between computers) ----------
let settings = { ...DEFAULT_SETTINGS };
const settingsReady = (async () => {
  const r = await chrome.storage.local.get('settings');
  let s = r.settings;
  if (!s) {
    try {
      const y = await chrome.storage.sync.get('settings');
      if (y.settings) {
        s = y.settings;
        await chrome.storage.local.set({ settings: s });
      }
    } catch {}
  }
  settings = { ...DEFAULT_SETTINGS, ...(s || {}) };
})();

// Chrome tells us about every change to the synced copy, including our own a moment later. If we listened to our own
// echo, flicking two switches quickly would undo the second one. So we wait for a quiet second before copying, and
// remember what we sent.
const sent = new Map(); // what we sent -> when
let syncTimer = null;
function copyToSync(value) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    const text = JSON.stringify(value);
    sent.set(text, Date.now());
    chrome.storage.sync.set({ settings: value }).catch(() => sent.delete(text));
  }, 1000);
}
function isEcho(value) {
  const text = JSON.stringify(value), at = sent.get(text);
  sent.delete(text);
  return !!at && Date.now() - at < 15000;
}
chrome.storage.onChanged.addListener((changes, area) => {
  const value = changes.settings && changes.settings.newValue;
  if (area === 'local' && changes.settings) {
    settings = { ...DEFAULT_SETTINGS, ...(value || {}) };
    if (value) copyToSync(value);
    applyAll();
  }
  // A change you made on another computer.
  if (area === 'sync' && value && !isEcho(value) && JSON.stringify({ ...DEFAULT_SETTINGS, ...value }) !== JSON.stringify(settings)) {
    chrome.storage.local.set({ settings: value }).catch(() => {});
  }
});

// ---------- Paused sites ----------
let pausedSites = {}; // host -> time it ends (milliseconds), or 0 = until you resume
const pausedReady = (async () => {
  const r = await chrome.storage.local.get('pausedSites');
  pausedSites = r.pausedSites || {};
  const now = Date.now();
  let changed = false;
  for (const [h, exp] of Object.entries(pausedSites)) {
    if (exp && exp <= now) {
      delete pausedSites[h];
      changed = true;
    }
  }
  if (changed) await chrome.storage.local.set({ pausedSites });
})();

function normHost(h) {
  return String(h || '').toLowerCase().replace(/^www\./, '');
}

function isPaused(host) {
  return self.CB_isPaused(pausedSites, host);
}
self.CB_isPaused = (map, hostname) => {
  const host = normHost(hostname);
  const now = Date.now();
  for (const [h, exp] of Object.entries(map || {})) {
    if (exp && exp <= now) continue;
    if (host === h || host.endsWith('.' + h)) return true;
  }
  return false;
};

function activePausedHosts() {
  const now = Date.now();
  return Object.entries(pausedSites)
    .filter(([h, exp]) => (!exp || exp > now) && /^[a-z0-9.-]+$/.test(h))
    .map(([h]) => h);
}

async function savePaused() {
  await chrome.storage.local.set({ pausedSites });
  await applyAll();
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith('cb-resume:')) return;
  await pausedReady;
  const host = alarm.name.slice('cb-resume:'.length);
  if (pausedSites[host] && pausedSites[host] <= Date.now() + 1000) {
    delete pausedSites[host];
    await savePaused();
  }
});

// ---------- Turning features on and off ----------
function applyRuleset() {
  const want = {
    trackers: settings.blockTrackers,
    ads: settings.blockAds,
    gpc: settings.gpc,
    clean: settings.cleanLinks,
  };
  const enable = Object.keys(want).filter((k) => want[k]);
  const disable = Object.keys(want).filter((k) => !want[k]);
  return chrome.declarativeNetRequest
    .updateEnabledRulesets({ enableRulesetIds: enable, disableRulesetIds: disable })
    .catch(() => {});
}

// Pausing a site = a rule that tells Chrome to let everything through on it.
let pauseChain = Promise.resolve(); // one at a time, or two quick changes could trip over each other
const applyPauseRules = () => (pauseChain = pauseChain.then(writePauseRules));
async function writePauseRules() {
  await Promise.all([pausedReady, namesReady]);
  try {
    const old = await chrome.declarativeNetRequest.getDynamicRules();
    const addRules = [
      ...activePausedHosts().map((h) => ({
        priority: 1000,
        action: { type: 'allowAllRequests' },
        condition: { requestDomains: [h], resourceTypes: ['main_frame', 'sub_frame'] },
      })),
      ...proDynamicRules(), // Pro: site profiles and your own lists
    ].map((r, i) => ({ id: i + 1, ...r }));
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id), addRules });
  } catch {}
}

// Scripts that must run inside the page *before* the page's own code are registered here,
// so they can be switched on and off from the popup (and skipped on paused sites).
const SCRIPT_IDS = ['cb-tabguard', 'cb-adstubs', 'cb-adhide', 'cb-gpc', 'cb-popups', 'cb-asks', 'cb-cookiehide', 'cb-fpshield'];

// Websites where a name from the hiding lists means something harmless (also from EasyList).
let alone = { popups: [], cookies: [] };
const aloneReady = fetch(chrome.runtime.getURL('lists/alone.json')).then((r) => r.json()).then((a) => void (alone = a)).catch(() => {});
const notOn = (hosts) => hosts.flatMap((h) => [`*://${h}/*`, `*://*.${h}/*`]);

function wantedScripts() {
  const base = ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*']; // YouTube's player breaks if its ad calls are tampered with
  for (const h of activePausedHosts()) base.push(`*://${h}/*`, `*://*.${h}/*`);
  const ex = (...keys) => [...base, ...proExcludeMatches(keys)]; // Pro: sites where a profile turns the feature off
  const list = [];
  if (settings.antiPeek) list.push({ id: 'cb-tabguard', js: ['tabguard.js'], world: 'MAIN', excludeMatches: ex('antiPeek') });
  if (settings.blockAds && settings.antiAdblock) list.push({ id: 'cb-adstubs', js: ['adstubs.js'], world: 'MAIN', excludeMatches: ex('antiAdblock', 'blockAds') });
  if (settings.blockAds) list.push({ id: 'cb-adhide', css: ['adhide.css'], excludeMatches: ex('blockAds') });
  if (settings.gpc) list.push({ id: 'cb-gpc', js: ['gpc.js'], world: 'MAIN', excludeMatches: base });
  if (settings.popups) list.push({ id: 'cb-popups', css: ['annoyances.css'], excludeMatches: [...ex('popups'), ...notOn(alone.popups)] });
  if (settings.asks) list.push({ id: 'cb-asks', js: ['doorbell.js'], world: 'MAIN', allFrames: false, excludeMatches: ex('popups') });
  if (settings.enabled && settings.consentMode === 'hide') list.push({ id: 'cb-cookiehide', css: ['cookiehide.css'], excludeMatches: [...ex('enabled'), ...notOn(alone.cookies)] });
  return list.map((s) => ({
    matches: ['<all_urls>'],
    runAt: 'document_start',
    allFrames: true,
    excludeMatches: base,
    persistAcrossSessions: true,
    ...s,
  }));
}

let syncChain = Promise.resolve();
function syncScripts() {
  syncChain = syncChain
    .then(async () => {
      await Promise.all([settingsReady, pausedReady, aloneReady]);
      const existing = await chrome.scripting.getRegisteredContentScripts({ ids: SCRIPT_IDS });
      if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: existing.map((s) => s.id) });
      const want = wantedScripts();
      if (want.length) await chrome.scripting.registerContentScripts(want);
    })
    .catch(() => {});
  return syncChain;
}

async function applyAll() {
  await settingsReady;
  await Promise.all([applyRuleset(), applyPauseRules(), syncScripts()]);
}

chrome.runtime.onInstalled.addListener(async (details) => {
  await applyAll();
  if (details.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});
chrome.runtime.onStartup.addListener(applyAll);

// ---------- Lifetime stats ----------
// stats = { banners, attempts, ytSeconds, days: {"2026-10-24": {b,a,y}}, companies: {name: {n,c}}, sites: {host: {a,s,t}} }
const emptyStats = () => ({ banners: 0, popups: 0, attempts: 0, ytSeconds: 0, threats: 0, fp: 0, days: {}, companies: {}, sites: {} });
let statsMem = emptyStats();
const statsReady = (async () => {
  const r = await chrome.storage.local.get(['stats', 'statBanners', 'statTrackers']);
  if (r.stats) statsMem = { ...emptyStats(), ...r.stats };
  else statsMem = { ...emptyStats(), banners: r.statBanners || 0, attempts: r.statTrackers || 0 }; // carry over v0.2 numbers
})();

let flushTimer = null;
function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    pruneStats();
    try {
      await chrome.storage.local.set({ stats: statsMem });
    } catch {}
  }, 800);
}

function todayKey() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function dayBucket() {
  const k = todayKey();
  return statsMem.days[k] || (statsMem.days[k] = { b: 0, a: 0, y: 0, t: 0, f: 0, n: 0 });
}

function pruneStats() {
  const dayKeys = Object.keys(statsMem.days).sort();
  const keep = proActive ? 400 : 90; // Pro keeps over a year of history
  for (const k of dayKeys.slice(0, Math.max(0, dayKeys.length - keep))) delete statsMem.days[k];
  const hosts = Object.entries(statsMem.sites).sort((a, b) => b[1].t - a[1].t);
  for (const [h] of hosts.slice(proActive ? 800 : 300)) delete statsMem.sites[h];
  const names = Object.entries(statsMem.companies).sort((a, b) => b[1].n - a[1].n);
  for (const [c] of names.slice(400)) delete statsMem.companies[c];
}

function fmtBadge(n) {
  if (n < 1000) return String(n);
  if (n < 10000) return (n / 1000).toFixed(1) + 'k';
  if (n < 1000000) return Math.round(n / 1000) + 'k';
  return Math.round(n / 1000000) + 'M';
}

// ---------- Per-tab state ----------
const tabs = new Map(); // tabId -> { host, https, trackers, counts, attempts, rejected, partial }
const loading = new Map();
const persistTimers = new Map();
const badgeTimers = new Map();

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function newState(url, partial = false) {
  return { host: hostOf(url), https: url.startsWith('https:'), trackers: {}, counts: {}, attempts: 0, rejected: false, how: '', cmp: '', popups: 0, partial };
}

function getState(tabId) {
  if (tabs.has(tabId)) return Promise.resolve(tabs.get(tabId));
  if (!loading.has(tabId)) {
    loading.set(tabId, loadState(tabId).finally(() => loading.delete(tabId)));
  }
  return loading.get(tabId);
}

async function loadState(tabId) {
  const key = 'tab' + tabId;
  let state = null;
  try {
    const stored = await chrome.storage.session.get(key);
    state = stored[key] || null;
  } catch {}
  if (!state) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.url && /^https?:/.test(tab.url)) state = newState(tab.url, true);
    } catch {}
  }
  if (tabs.has(tabId)) return tabs.get(tabId); // a navigation got there first
  if (state) tabs.set(tabId, state);
  return state;
}

function persistSoon(tabId) {
  clearTimeout(persistTimers.get(tabId));
  persistTimers.set(
    tabId,
    setTimeout(() => {
      const state = tabs.get(tabId);
      if (state) chrome.storage.session.set({ ['tab' + tabId]: state }).catch(() => {});
    }, 400)
  );
}

chrome.webNavigation.onBeforeNavigate.addListener(async (d) => {
  if (d.frameId !== 0 || !/^https?:/.test(d.url)) return;
  tabs.set(d.tabId, newState(d.url));
  await pausedReady;
  updateBadge(d.tabId, tabs.get(d.tabId));
  persistSoon(d.tabId);
});

// Chrome wipes a tab's badge when the page commits, so put it back (this is what shows "off" on paused sites).
chrome.webNavigation.onCommitted.addListener(async (d) => {
  if (d.frameId !== 0) return;
  await pausedReady;
  const state = tabs.get(d.tabId);
  if (state) updateBadge(d.tabId, state);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabs.delete(tabId);
  grayTabs.delete(tabId);
  chrome.storage.session.remove('tab' + tabId).catch(() => {});
});

// ---------- Tracker detection and the live counter ----------
function matchTracker(host) {
  const mine = customBlockHit(host); // Pro: your own block list
  if (mine) return { domain: mine, cat: 'custom', company: 'Your block list' };
  const parts = String(host).split('.');
  let listed = null;
  for (let i = 0; i < parts.length - 1; i++) {
    const domain = parts.slice(i).join('.');
    const hit = TRACKER_MAP.get(domain);
    if (hit) return { domain, ...hit };
    if (!listed && adNames.has(domain)) listed = { domain, cat: 'ads', company: domain };
    if (!listed && trackerNames.has(domain)) listed = { domain, cat: 'analytics', company: domain };
  }
  return listed;
}
const isUnder = (host, domain) => host === domain || host.endsWith('.' + domain);

// Somebody we know is at the door. This says nothing about whether they got in.
function noteTracker(state, tracker) {
  state.counts = state.counts || {};
  state.counts[tracker.company] = (state.counts[tracker.company] || 0) + 1;
  if (state.trackers[tracker.domain]) return;
  state.trackers[tracker.domain] = { cat: tracker.cat, company: tracker.company };
  // Pro "Tracker Reach" also remembers which companies were on which sites.
  const site = statsMem.sites[state.host] || (proActive ? (statsMem.sites[state.host] = { a: 0, s: 100, t: Date.now() }) : null);
  if (!site) return;
  site.s = Math.min(site.s, scoreOf(state));
  if (proActive) {
    site.c = site.c || [];
    if (!site.c.includes(tracker.company) && site.c.length < 30) site.c.push(tracker.company);
  }
}

async function pageState(details) {
  if (details.tabId < 0 || details.type === 'main_frame') return null;
  const state = await getState(details.tabId);
  if (!state || !state.host) return null;
  await Promise.all([settingsReady, pausedReady, statsReady, namesReady, ...extraReady]);
  return state;
}

chrome.webRequest.onBeforeRequest.addListener(
  async (details) => {
    const state = await pageState(details);
    if (!state) return;
    const tracker = matchTracker(hostOf(details.url));
    // Visiting a company's own site doesn't count as being tracked by it.
    if (!tracker || isUnder(state.host, tracker.domain)) return;
    noteTracker(state, tracker);
    updateBadgeSoon(details.tabId);
    persistSoon(details.tabId);
  },
  { urls: ['<all_urls>'] }
);

// Only count what Chrome really stopped: a request it refused, or one that was handed our empty stand-in.
async function stopped(details) {
  const state = await pageState(details);
  if (!state) return;
  const host = hostOf(details.url);
  let tracker = matchTracker(host);
  if (!tracker || isUnder(state.host, tracker.domain)) {
    // Caught by a pattern instead of a name, like "facebook.com/tr" or "/ads/banner.js" on the site itself.
    const meta = /(^|\.)facebook\.(com|net)$/.test(host);
    const own = isUnder(host, self.CBSafety.parseHost(state.host).reg);
    const cat = meta ? 'social' : /[^a-z](ads?|adv|advert\w*|banners?|sponsor\w*|prebid|gpt|doubleclick)[^a-z]/i.test(details.url) ? 'ads' : 'analytics';
    tracker = { domain: own ? 'on ' + host : host, cat, company: meta ? 'Meta' : own ? 'This site itself' : host };
    noteTracker(state, tracker);
  }
  state.attempts = (state.attempts || 0) + 1;
  statsMem.attempts++;
  dayBucket().a++;
  const c = statsMem.companies[tracker.company] || (statsMem.companies[tracker.company] = { n: 0, c: tracker.cat });
  c.n++;
  const site = statsMem.sites[state.host] || (statsMem.sites[state.host] = { a: 0, s: 100, t: 0 });
  site.a++;
  site.t = Date.now();
  site.s = Math.min(site.s, scoreOf(state));
  scheduleFlush();
  for (const h of stopHooks) h({ tabId: details.tabId, host: state.host, company: tracker.company, cat: tracker.cat, domain: host });
  updateBadgeSoon(details.tabId);
  persistSoon(details.tabId);
}
chrome.webRequest.onErrorOccurred.addListener((d) => void (d.error === 'net::ERR_BLOCKED_BY_CLIENT' && stopped(d)), { urls: ['<all_urls>'] });
chrome.webRequest.onBeforeRedirect.addListener((d) => void (/^chrome-extension:\/\/[^/]+\/stubs\//.test(d.redirectUrl) && stopped(d)), { urls: ['<all_urls>'] });

// ---------- Grading ----------
function joinList(parts) {
  if (parts.length <= 1) return parts.join('');
  return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
}

function countCats(state) {
  const counts = { ads: 0, analytics: 0, social: 0, replay: 0 };
  for (const t of Object.values(state.trackers)) if (t.cat in counts) counts[t.cat]++; // 'custom' isn't graded
  return counts;
}

function scoreOf(state) {
  const counts = countCats(state);
  let score = 100;
  for (const k of Object.keys(WEIGHTS)) score -= counts[k] * WEIGHTS[k];
  if (!state.https) score -= 25;
  return Math.max(0, Math.min(100, score));
}

function gradeOf(score) {
  return score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
}

// One short sentence saying why the site got its grade.
function explain(counts, https, total, partial) {
  if (partial && total === 0) return 'Not scanned yet. Reload the page and we’ll check it.';
  const parts = Object.keys(WEIGHTS)
    .filter((k) => counts[k] > 0)
    .sort((a, b) => counts[b] * WEIGHTS[b] - counts[a] * WEIGHTS[a])
    .map((k) => `${counts[k]} ${REASON_NAMES[k][counts[k] === 1 ? 0 : 1]}`);
  if (!https) parts.unshift('no encryption (HTTP)');
  if (!parts.length) return 'No known trackers seen, and the connection is encrypted.';
  return 'Lost points for ' + joinList(parts) + '.';
}

// Up to three short facts for the popup. Everything here is something we actually saw on the page.
// kind: 'good', 'warn', 'bad' or 'wait' (that is the color of the dot).
function bulletsFor(list, counts, https, partial) {
  const total = list.length;
  if (partial && total === 0) return [{ kind: 'wait', text: 'I only just got here. Reload the page and I can check it properly.' }];
  const names = (cat) => {
    const arr = [...new Set(list.filter((t) => t.cat === cat).map((t) => t.company))];
    return arr.slice(0, 3).join(', ') + (arr.length > 3 ? ` +${arr.length - 3}` : '');
  };
  const companies = new Set(list.map((t) => t.company)).size;
  const out = [];
  if (!https) out.push({ kind: 'bad', text: 'No encryption. Anything you type here travels in the open.' });
  if (total > 0) {
    out.push({
      kind: total >= 8 ? 'bad' : 'warn',
      text: `${total} tracker${total === 1 ? '' : 's'} at the door, from ${companies} ${companies === 1 ? 'company' : 'companies'}`,
    });
  }
  if (counts.ads) out.push({ kind: 'bad', text: `Ad companies: ${names('ads')}` });
  if (counts.replay) out.push({ kind: 'bad', text: `Session recording: ${names('replay')} can replay your clicks and scrolling.` });
  if (counts.social) out.push({ kind: 'warn', text: `Social media: ${names('social')} can link this visit to your profile.` });
  if (counts.analytics) out.push({ kind: 'warn', text: `Analytics: ${names('analytics')}. They measure what you do on the page.` });
  if (total === 0) {
    out.push({ kind: 'good', text: 'No known trackers seen.' });
    if (https) out.push({ kind: 'good', text: 'The connection is encrypted.' });
  }
  return out.slice(0, 3);
}

function watchersFor(state, list) {
  const groups = {};
  for (const t of list) {
    const g = groups[t.company] || (groups[t.company] = { company: t.company, cat: t.cat, domains: 0 });
    g.domains++;
    if (CAT_ORDER[t.cat] < CAT_ORDER[g.cat]) g.cat = t.cat;
  }
  return Object.values(groups)
    .map((g) => ({ ...g, n: (state.counts || {})[g.company] || 0, blurb: self.companyBlurb(g.company, g.cat) }))
    .sort((a, b) => CAT_ORDER[a.cat] - CAT_ORDER[b.cat] || b.n - a.n);
}

function summarize(state) {
  const list = Object.entries(state.trackers).map(([domain, t]) => ({ domain, ...t }));
  const counts = countCats(state);
  const score = scoreOf(state);
  const grade = gradeOf(score);

  // Rough estimate of how likely your data is being passed to advertisers/brokers.
  let risk = 'Low';
  if (counts.ads >= 3 || (counts.ads >= 1 && counts.replay >= 1)) risk = 'High';
  else if (counts.ads >= 1 || counts.analytics + counts.social + counts.replay >= 3) risk = 'Medium';

  const out = {
    host: state.host,
    https: state.https,
    rejected: state.rejected,
    how: state.how || '',
    popups: state.popups || 0,
    partial: !!state.partial,
    paused: isPaused(state.host),
    pausedUntil: pausedUntilFor(state.host),
    attempts: state.attempts || 0,
    score,
    grade,
    color: GRADE_COLORS[grade],
    risk,
    reason: explain(counts, state.https, list.length, !!state.partial),
    bullets: bulletsFor(list, counts, state.https, !!state.partial),
    watchers: watchersFor(state, list),
    counts,
    total: list.length,
    trackers: list,
  };
  for (const h of summaryHooks) Object.assign(out, h(state));
  return out;
}

function pausedUntilFor(host) {
  const h = normHost(host);
  for (const [k, exp] of Object.entries(pausedSites)) {
    if ((!exp || exp > Date.now()) && (h === k || h.endsWith('.' + k))) return exp;
  }
  return null;
}

// The toolbar icon's live number: tracking attempts stopped on this page.
function updateBadge(tabId, state) {
  const paused = isPaused(state.host);
  const text = paused ? 'off' : state.attempts ? fmtBadge(state.attempts) : '';
  const color = paused ? '#6b7280' : GRADE_COLORS[gradeOf(scoreOf(state))];
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
  // On a break he turns gray.
  if (paused || grayTabs.has(tabId)) {
    const on = (n) => `icons/${paused ? 'off' : ''}${n}.png`;
    chrome.action.setIcon({ tabId, path: { 16: on(16), 32: on(32) } }).catch(() => {});
    if (paused) grayTabs.add(tabId);
    else grayTabs.delete(tabId);
  }
}
const grayTabs = new Set();

function updateBadgeSoon(tabId) {
  if (badgeTimers.has(tabId)) return;
  badgeTimers.set(
    tabId,
    setTimeout(() => {
      badgeTimers.delete(tabId);
      const s = tabs.get(tabId);
      if (s) updateBadge(tabId, s);
    }, 120)
  );
}

// ---------- Messages from the popup and content scripts ----------
// Our helpers inside web pages may only ask for these. Everything else (settings, pauses, your numbers, licenses) is
// for our own windows. If a nasty website ever took over a helper, this is all it could reach.
const FROM_PAGES = new Set(['bannerInit', 'bannerEval', 'bannerDone', 'popupDone', 'popupBook', 'kickAdd', 'pageSafety', 'adSkipped']);
const OURS = chrome.runtime.getURL('');
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const fromUs = sender.id === chrome.runtime.id && String(sender.url || '').startsWith(OURS);
  if (!msg || typeof msg.type !== 'string' || (!fromUs && !FROM_PAGES.has(msg.type))) return false;
  handleMessage(msg, sender)
    .then(sendResponse)
    .catch(() => sendResponse(null));
  return true;
});

async function handleMessage(msg, sender) {
  await Promise.all([settingsReady, pausedReady, statsReady, ...extraReady]);
  for (const h of extraHandlers) {
    const r = await h(msg, sender);
    if (r !== undefined) return r;
  }

  if (msg.type === 'getTab') {
    const state = await getState(msg.tabId);
    return state ? summarize(state) : null;
  }

  if (msg.type === 'pause') {
    const h = normHost(msg.host);
    if (!/^[a-z0-9.-]+$/.test(h)) return null;
    pausedSites[h] = msg.minutes ? Date.now() + msg.minutes * 60000 : 0;
    if (msg.minutes) chrome.alarms.create('cb-resume:' + h, { when: pausedSites[h] });
    await savePaused();
    if (msg.tabId != null) chrome.tabs.reload(msg.tabId).catch(() => {});
    return { ok: true };
  }

  if (msg.type === 'resume') {
    const h = normHost(msg.host);
    delete pausedSites[h];
    chrome.alarms.clear('cb-resume:' + h).catch(() => {});
    await savePaused();
    if (msg.tabId != null) chrome.tabs.reload(msg.tabId).catch(() => {});
    return { ok: true };
  }

  // "Clear my numbers" on the report page.
  if (msg.type === 'resetStats') {
    statsMem = emptyStats();
    await chrome.storage.local.set({ stats: statsMem });
    return { ok: true };
  }

  if (msg.type === 'adSkipped') {
    const secs = Math.max(0, Math.min(180, Math.round(Number(msg.seconds) || 0)));
    statsMem.ytSeconds += secs;
    dayBucket().y += secs;
    scheduleFlush();
    return null;
  }

  return null;
}

importScripts('bg-banners.js', 'bg-safety.js', 'bg-pro.js');
