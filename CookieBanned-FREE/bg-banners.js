// CookieBanned banners and pop-ups, the background half. Loaded by background.js.
//   - hands the banner engine (third_party/autoconsent) the rules that fit the page
//   - remembers what you kicked out by hand, so it stays out
//   - counts banners and pop-ups, and hides leftovers on sites we know

// ---------- The rule book, about 2,000 kinds of banner ----------
let ruleBook = null;
const getRuleBook = () => (ruleBook = ruleBook || fetch(chrome.runtime.getURL('third_party/banner-rules.json')).then((r) => r.json()));

const ENGINE = {
  enabled: true,
  autoAction: 'optOut', // always the "no thanks" route
  disabledCmps: [],
  enablePrehide: true, // keep known banners invisible while we deal with them
  enableCosmeticRules: true, // notices with nothing to choose are hidden
  enableGeneratedRules: true,
  detectRetries: 20,
  isMainWorld: false,
  prehideTimeout: 2000,
  enablePopupMutationObserver: true,
  enableHeuristicDetection: false,
  heuristicMode: 'off', // banners nobody has met before are handled by banners.js, which is pickier about what counts as one
  detectMultipleCmps: true,
  logs: { lifecycle: false, rulesteps: false, detectionsteps: false, evals: false, errors: false, messages: false, waits: false },
};

// ---------- Things you kicked out by hand: host -> [selector] ----------
let kicks = {};
const kicksReady = chrome.storage.local.get('kicks').then((r) => void (kicks = r.kicks || {}));
extraReady.push(kicksReady);
function kicksFor(host) {
  const h = normHost(host);
  return Object.entries(kicks).flatMap(([k, list]) => (h === k || h.endsWith('.' + k) ? list : []));
}

// ---------- Leftover ad boxes and pop-ups on particular websites ----------
let hideBook = null;
const getHideBook = () => (hideBook = hideBook || fetch(chrome.runtime.getURL('lists/hide.json')).then((r) => r.json()));
async function hideLeftovers(tabId, frameId, host) {
  const s = effectiveFor(host);
  if (isPaused(host) || !(s.blockAds || s.popups) || /(^|\.)(youtube|youtube-nocookie)\.com$/.test(host)) return;
  const book = await getHideBook();
  const parts = host.split('.');
  const sels = [];
  for (let i = 0; i < parts.length - 1; i++) sels.push(...(book[parts.slice(i).join('.')] || []));
  if (!sels.length) return;
  const css = sels.map((x) => `${x}{display:none!important}`).join('\n');
  chrome.scripting.insertCSS({ target: { tabId, frameIds: [frameId] }, css, origin: 'USER' }).catch(() => {});
}
chrome.webNavigation.onCommitted.addListener(async (d) => {
  if (d.frameId !== 0 || !/^https?:/.test(d.url)) return;
  await Promise.all([settingsReady, pausedReady, ...extraReady]);
  hideLeftovers(d.tabId, 0, hostOf(d.url));
});

// The names in annoyances.css as one long selector, so the page script can count what was hidden.
let popupBook = null;
const getPopupBook = () => (popupBook = popupBook || fetch(chrome.runtime.getURL('annoyances.css')).then((r) => r.text()).then((t) => t.replace(/\/\*[\s\S]*?\*\//g, '').split('{ display: none !important; }').map((x) => x.trim()).filter(Boolean).join(',')));

async function showToast(tabId, state, how) {
  if (!settings.showToast) return;
  // Wait a moment so the tracker count has time to build up.
  setTimeout(() => {
    chrome.tabs
      .sendMessage(tabId, { type: 'toast', how, seconds: SECONDS_PER_BANNER, attempts: state.attempts || 0, totalSeconds: statsMem.banners * SECONDS_PER_BANNER + statsMem.ytSeconds }, { frameId: 0 })
      .catch(() => {});
  }, 900);
}

extraHandlers.push(async (msg, sender) => {
  const tabId = sender.tab && sender.tab.id;

  // A page has just opened: should the engine run here, and with which rules?
  if (msg.type === 'bannerInit') {
    const top = hostOf((sender.tab && sender.tab.url) || '') || hostOf(sender.url || '');
    const host = hostOf(sender.url || '');
    const s = effectiveFor(top);
    if (!s.enabled || isPaused(top)) return { off: true };
    const out = { mode: s.consentMode, kicks: sender.frameId === 0 ? kicksFor(host) : [] };
    if (s.consentMode === 'hide') return out;
    return { ...out, config: ENGINE, rules: { autoconsent: [], compact: self.CBBannerFilter(await getRuleBook(), { url: sender.url, mainFrame: sender.frameId === 0 }) } };
  }

  // Some banners only listen to their own code. The engine asks for one of its ready-made snippets to be run in the page.
  if (msg.type === 'bannerEval') {
    const func = self.CBBannerSnippets[msg.snippetId];
    if (!func || tabId == null) return { result: false };
    const target = sender.documentId ? { tabId, documentIds: [sender.documentId] } : { tabId, frameIds: [sender.frameId] };
    const [r] = await chrome.scripting.executeScript({ target, world: 'MAIN', func }).catch(() => [{}]);
    return { result: r && r.result };
  }

  // A banner was dealt with.
  if (msg.type === 'bannerDone') {
    if (tabId == null) return null;
    const state = await getState(tabId);
    if (!state) return null;
    state.cmp = String(msg.cmp || state.cmp || '').slice(0, 60);
    if (state.rejected) return null; // already counted (banners can load in several frames)
    state.rejected = true;
    state.how = msg.how === 'hidden' ? 'hidden' : 'rejected';
    persistSoon(tabId);
    statsMem.banners++;
    dayBucket().b++;
    scheduleFlush();
    showToast(tabId, state, state.how);
    return null;
  }

  // A newsletter box, a "sign in with Google" box or a request to send notifications was turned away.
  if (msg.type === 'popupDone') {
    if (tabId == null) return null;
    const state = await getState(tabId);
    const n = Math.max(1, Math.min(10, Math.round(Number(msg.n) || 1)));
    if (state) state.popups = (state.popups || 0) + n;
    statsMem.popups = (statsMem.popups || 0) + n;
    dayBucket().n = (dayBucket().n || 0) + n;
    persistSoon(tabId);
    scheduleFlush();
    return null;
  }

  if (msg.type === 'popupBook') return getPopupBook();

  // You pressed "Kick it out".
  if (msg.type === 'kickAdd') {
    const host = normHost(hostOf((sender.tab && sender.tab.url) || ''));
    const sel = String(msg.selector || '');
    if (!host || !sel || sel.length > 300 || /[{};<>]/.test(sel.replace(/ > /g, ' '))) return { error: 'bad selector' };
    const list = (kicks[host] = kicks[host] || []);
    if (!list.includes(sel)) list.push(sel);
    if (list.length > 20) list.shift();
    await chrome.storage.local.set({ kicks });
    return { ok: true };
  }
  if (msg.type === 'kickUndo') {
    const h = normHost(msg.host);
    for (const k of Object.keys(kicks)) if (h === k || h.endsWith('.' + k)) delete kicks[k];
    await chrome.storage.local.set({ kicks });
    if (msg.tabId != null) chrome.tabs.reload(msg.tabId).catch(() => {});
    return { ok: true };
  }
  return undefined;
});

summaryHooks.push((state) => ({ cmp: state.cmp || '', kicks: kicksFor(state.host).length }));
