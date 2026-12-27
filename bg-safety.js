// CookieBanned unsafe-site protection + keyboard shortcut. Loaded by background.js.
// Two layers:
//   1. Address tricks (safety-core.js): look-alike names, "@" tricks, bare numbers. Works offline.
//   2. A public list of websites known to spread malware (URLhaus data, CC0), downloaded
//      once a day. Your browsing is never sent anywhere: we only download the list and
//      compare against it on your computer.
// Chrome's own Safe Browsing keeps working too. This is an extra layer, not a replacement.

const FEED_ALARM = 'cb-feed';
const MAX_LIST = 60000;
let malwareHosts = new Set();
let malwareMeta = { updated: 0, count: 0, error: '' };
let safetyOff = {}; // sites where you turned the check off: host -> true
let allowUntil = {}; // host -> time you chose "proceed anyway" (valid for 1 hour)

const safetyReady = (async () => {
  const r = await chrome.storage.local.get('malwareList');
  if (r.malwareList && Array.isArray(r.malwareList.hosts)) {
    malwareHosts = new Set(r.malwareList.hosts);
    malwareMeta = { updated: r.malwareList.updated || 0, count: malwareHosts.size, error: r.malwareList.error || '' };
  }
  safetyOff = (await chrome.storage.local.get('safetyOff')).safetyOff || {};
  try {
    allowUntil = (await chrome.storage.session.get('safetyAllow')).safetyAllow || {};
  } catch {}
})();
extraReady.push(safetyReady);

// Accepts "0.0.0.0 bad.example", "127.0.0.1 bad.example", plain "bad.example" or "||bad.example^".
function parseHostList(text) {
  const out = new Set();
  for (let line of String(text).split(/\r?\n/)) {
    line = line.replace(/#.*/, '').trim();
    if (!line) continue;
    let tok = line.split(/\s+/);
    let host = /^(0\.0\.0\.0|127\.0\.0\.1)$/.test(tok[0]) ? tok[1] : tok[0];
    if (!host) continue;
    host = host.replace(/^\|\|/, '').replace(/\^.*$/, '').toLowerCase();
    if (/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host) && host.includes('.') && host !== 'localhost') out.add(host);
    if (out.size >= MAX_LIST) break;
  }
  return out;
}

async function refreshMalwareList(force) {
  await Promise.all([settingsReady, safetyReady]);
  if (!settings.safetyFeed) return { skipped: true };
  if (!force && Date.now() - malwareMeta.updated < 20 * 3600 * 1000 && malwareMeta.count) return { skipped: true };
  let lastError = 'no address worked';
  for (const url of self.CB_CONFIG.MALWARE_FEEDS) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const hosts = parseHostList(await res.text());
      if (hosts.size < 1) throw new Error('list was empty');
      malwareHosts = hosts;
      malwareMeta = { updated: Date.now(), count: hosts.size, error: '' };
      await chrome.storage.local.set({ malwareList: { hosts: [...hosts], updated: malwareMeta.updated, source: url } });
      return { ok: true, count: hosts.size };
    } catch (e) {
      lastError = String((e && e.message) || e);
    }
  }
  // Keep the old list, remember why the refresh failed.
  malwareMeta.error = lastError;
  const r = await chrome.storage.local.get('malwareList');
  await chrome.storage.local.set({ malwareList: { ...(r.malwareList || { hosts: [], updated: 0 }), error: lastError } });
  return { ok: false, error: lastError };
}

function setupFeedAlarm() {
  chrome.alarms.create(FEED_ALARM, { delayInMinutes: 1, periodInMinutes: 720 });
}
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === FEED_ALARM) refreshMalwareList(false);
});
chrome.runtime.onInstalled.addListener(setupFeedAlarm);
chrome.runtime.onStartup.addListener(() => {
  setupFeedAlarm();
  refreshMalwareList(false);
});

function malwareHit(host) {
  const parts = String(host).toLowerCase().split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const d = parts.slice(i).join('.');
    if (malwareHosts.has(d)) return d;
  }
  return null;
}

// Combine the address checks with the malware list.
function assessNavigation(url) {
  const res = self.CBSafety.assessUrl(url);
  const hit = malwareHit(hostOf(url));
  if (hit) {
    res.reasons.unshift({ code: 'malware-list', text: `${hit} is on a public list of websites known to spread malware (viruses and scams).` });
    res.level = 'danger';
  }
  return res;
}

function siteSafetyOff(host) {
  const h = String(host || '').toLowerCase().replace(/^www\./, '');
  return Object.keys(safetyOff).some((k) => h === k || h.endsWith('.' + k));
}
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'local' && ch.safetyOff) safetyOff = ch.safetyOff.newValue || {};
});

function isAllowed(host) {
  const exp = allowUntil[host];
  return !!exp && exp > Date.now();
}

chrome.webNavigation.onBeforeNavigate.addListener(async (d) => {
  if (d.frameId !== 0 || !/^https?:/.test(d.url)) return;
  await Promise.all([settingsReady, safetyReady, statsReady]);
  if (!settings.safety || siteSafetyOff(hostOf(d.url))) return;
  const res = assessNavigation(d.url);
  const state = tabs.get(d.tabId);
  if (state) state.safety = { level: res.level, reasons: res.reasons.map((r) => r.text) };
  if (res.level !== 'danger') return;
  const host = hostOf(d.url);
  if (isAllowed(host)) return;
  statsMem.threats = (statsMem.threats || 0) + 1;
  dayBucket().t = (dayBucket().t || 0) + 1;
  scheduleFlush();
  const page = `${chrome.runtime.getURL('warning.html')}?u=${encodeURIComponent(d.url)}&r=${encodeURIComponent(JSON.stringify(res.reasons.map((r) => r.text)))}`;
  chrome.tabs.update(d.tabId, { url: page }).catch(() => {});
});

summaryHooks.push((state) => {
  const s = state.safety || { level: 'ok', reasons: [] };
  return {
    safety: {
      level: settings.safety ? s.level : 'off',
      siteOff: siteSafetyOff(state.host),
      reasons: s.reasons,
      listSize: malwareMeta.count,
      listUpdated: malwareMeta.updated,
    },
  };
});

extraHandlers.push(async (msg, sender) => {
  if (msg.type === 'pageSafety') {
    // A page asks about the links on it. We answer only about hosts it already contains.
    if (!settings.safety || siteSafetyOff(hostOf((sender.tab && sender.tab.url) || ''))) return { page: { level: 'off', reasons: [] }, bad: {} };
    const url = (sender.tab && sender.tab.url) || '';
    const page = assessNavigation(url);
    const bad = {};
    for (const h of (msg.hosts || []).slice(0, 300)) {
      const hit = malwareHit(String(h));
      if (hit) bad[h] = `${hit} is on a list of malware websites`;
    }
    return { page: { level: page.level, reasons: page.reasons.map((r) => r.text) }, bad };
  }
  if (msg.type === 'safetyAllow') {
    const host = hostOf(msg.url);
    if (!host) return null;
    allowUntil[host] = Date.now() + 3600 * 1000;
    chrome.storage.session.set({ safetyAllow: allowUntil }).catch(() => {});
    return { ok: true };
  }
  if (msg.type === 'safetySite') {
    const h = String(msg.host || '').toLowerCase().replace(/^www\./, '');
    if (!/^[a-z0-9.-]+$/.test(h)) return null;
    if (msg.off) safetyOff[h] = 0; // 0 = until you switch it back on
    else for (const k of Object.keys(safetyOff)) if (h === k || h.endsWith('.' + k)) delete safetyOff[k];
    await chrome.storage.local.set({ safetyOff });
    return { ok: true };
  }
  if (msg.type === 'refreshFeed') return refreshMalwareList(true);
  if (msg.type === 'safetyStatus') return { ...malwareMeta };
  return undefined;
});

// ---------- Keyboard shortcuts: pause or resume the current site, or kick something out ----------
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-pause' && command !== 'kick') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || '')) return;
  if (command === 'kick') {
    const say = (note) => chrome.tabs.sendMessage(tab.id, { type: 'toast', note }, { frameId: 0 }).catch(() => {});
    const r = await chrome.tabs.sendMessage(tab.id, { type: 'kick' }, { frameId: 0 }).catch(() => null);
    if (r && r.ok) say(r.how === 'rejected' ? 'Found the “no” button.' : 'Out it goes. It stays out of this site.');
    else if (r) say('I can’t see anything covering this page.');
    return;
  }
  await pausedReady;
  const host = hostOf(tab.url);
  const type = isPaused(host) ? 'resume' : 'pause';
  await handleMessage({ type, host, minutes: 5, tabId: tab.id }, {});
});
