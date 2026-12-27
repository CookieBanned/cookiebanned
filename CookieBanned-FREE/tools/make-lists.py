# Turns the EasyList project's filter lists into the files Chrome and CookieBanned understand.
# Run it again whenever you want fresher lists:  python3 tools/make-lists.py path/to/easylist-repo
# The lists are by the EasyList authors (https://easylist.to/), used under CC BY-SA 3.0. See third_party/LICENSES.md.
import json, re, sys, glob, os, collections
if len(sys.argv) < 2: sys.exit('First get the lists:  git clone --depth 1 https://github.com/easylist/easylist\nThen run:  python3 tools/make-lists.py path/to/easylist')
E, ROOT = os.path.abspath(sys.argv[1]), os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'src') if os.path.isdir(os.path.join(ROOT, 'src')) else ROOT
AD_FILES = ['easylist/easylist_adservers.txt', 'easylist/easylist_thirdparty.txt', 'easylist/easylist_general_block.txt', 'easylist/easylist_general_block_dimensions.txt', 'easylist/easylist_specific_block.txt', 'easylist/easylist_allowlist.txt']
TR_FILES = [f'easyprivacy/easyprivacy_{n}.txt' for n in ('trackingservers', 'trackingservers_admiral', 'trackingservers_general', 'trackingservers_international', 'trackingservers_mining', 'trackingservers_notifications', 'trackingservers_thirdparty', 'thirdparty', 'thirdparty_international', 'general', 'general_emailtrackers', 'specific', 'specific_international', 'allowlist', 'allowlist_international')]
CNAME_FILES = sorted(glob.glob(E + '/easyprivacy/easyprivacy_specific_cname_*.txt'))

TYPES = {'script': 'script', 'image': 'image', 'stylesheet': 'stylesheet', 'object': 'object', 'xmlhttprequest': 'xmlhttprequest', 'subdocument': 'sub_frame', 'ping': 'ping', 'websocket': 'websocket', 'font': 'font', 'media': 'media', 'other': 'other'}
KNOWN = set(TYPES) | {'third-party', 'domain', 'match-case', 'document', 'popup', 'generichide', 'genericblock', 'elemhide', 'csp', 'rewrite', 'redirect', 'removeparam', 'all', 'badfilter'}
skipped = collections.Counter()

def lines(path):
    for l in open(path, encoding='utf8'):
        l = l.strip()
        if l and not l.startswith(('!', '[')): yield l

def parse(l):
    """One Adblock-style line -> (allow, pattern, condition) or None when Chrome can't do it."""
    allow = l.startswith('@@'); b = l[2:] if allow else l; pat, opts = b, ''
    i = b.rfind('$')
    if i >= 0:
        o = b[i + 1:]
        if o and all(x.lstrip('~').split('=')[0] in KNOWN for x in o.split(',')): pat, opts = b[:i], o
    if '#@#' in l or '##' in l or '#?#' in l: skipped['cosmetic'] += 1; return None
    c = {}; inc, exc = [], []
    for x in [q for q in opts.split(',') if q]:
        neg = x.startswith('~'); x = x.lstrip('~'); k, _, v = x.partition('=')
        if k == 'third-party': c['domainType'] = 'firstParty' if neg else 'thirdParty'
        elif k == 'match-case': c['isUrlFilterCaseSensitive'] = True
        elif k == 'domain':
            a, n = [], []
            for d in v.split('|'):
                t = n if d.startswith('~') else a; d = d.lstrip('~').lower()
                if '*' in d: skipped['wildcard domain'] += 1; return None
                try: d = d.encode('ascii').decode()
                except UnicodeEncodeError: d = d.encode('idna').decode()
                t.append(d)
            if a: c['initiatorDomains'] = sorted(set(a))
            if n: c['excludedInitiatorDomains'] = sorted(set(n))
        elif k in TYPES: (exc if neg else inc).append(TYPES[k])
        elif k == 'document':
            if not neg and len(opts.split(',')) == 1: skipped['whole page'] += 1; return None
        else: skipped[k] += 1; return None
    if inc: c['resourceTypes'] = sorted(set(inc))
    elif exc: c['excludedResourceTypes'] = sorted(set(exc) | {'main_frame'})
    if len(pat) > 2 and pat.startswith('/') and pat.endswith('/') : skipped['regex'] += 1; return None
    if not pat.isascii() or pat in ('', '*', '||'): skipped['odd pattern'] += 1; return None
    return allow, pat, c

DOM = re.compile(r'^\|\|([a-z0-9][a-z0-9.-]*\.[a-z0-9-]+)\^$')
def is_ip(d): return re.fullmatch(r'[\d.]+', d)

def convert(files):
    big, grouped, single = set(), collections.OrderedDict(), []
    for f in files:
        for l in lines(f if f.startswith('/') else os.path.join(E, f)):
            r = parse(l)
            if not r: continue
            allow, pat, c = r; m = DOM.match(pat.lower())
            if m and not allow and set(c) <= {'domainType'} and c.get('domainType') != 'firstParty': big.add(m.group(1)); continue
            if m: grouped.setdefault((allow, json.dumps(c, sort_keys=True)), []).append(m.group(1)); continue
            pat = re.sub(r'^\*+|\*+$', '', pat) if not pat.startswith('|') else re.sub(r'\*+$', '', pat)
            if len(pat) < 4: skipped['too short'] += 1; continue
            single.append((allow, pat, c))
    # a domain is already covered when its parent is in the list too
    keep = {d for d in big if not any('.'.join(d.split('.')[i:]) in big for i in range(1, d.count('.')))}
    return keep, grouped, single

# Meta's script file does two jobs: "Log in with Facebook" and the tracking pixel. Stop the pixel, keep the login.
EXTRA_TR = [('||connect.facebook.net^*/fbevents.js', {}), ('||connect.facebook.net/signals/', {}), ('||facebook.com/tr?', {'domainType': 'thirdParty'}), ('||facebook.com/tr/', {'domainType': 'thirdParty'})]
YT = ['youtube.com', 'youtube-nocookie.com', 'youtu.be']
MINE = open(os.path.join(OUT, 'trackers.js'), encoding='utf8').read()
mine = {}
for d, cat in re.findall(r'\["([a-z0-9.-]+)", "(\w+)", "[^"]+"\]', MINE): mine[d] = cat
NOT_WHOLE = {'connect.facebook.net', 'googletagmanager.com', 'adservice.google.com'}
# He knows these by name and they count for the grade, but blocking all of them would break forms, logins, video players,
# chat windows or cookie banners. The EasyList authors block only parts of them, and so do we.
NOT_WHOLE |= {'piano.io', 'tiqcdn.com', 'braze.com', 'pardot.com', 'en25.com', 'actonservice.com', 'hs-scripts.com', 'abtasty.com', 'visualwebsiteoptimizer.com', 'posthog.com', 'inmobi.com', 'connatix.com', 'primis.tech', 'vidazoo.com'}

def ruleset(name, files, own, extra=(), stubs=()):
    big, grouped, single = convert(files); big |= {d for d in own if d not in NOT_WHOLE}; big = {d for d in big if not is_ip(d)}
    rules = []; add = lambda pr, act, cond: rules.append({'id': len(rules) + 1, 'priority': pr, 'action': act, 'condition': cond}); B, A = {'type': 'block'}, {'type': 'allow'}
    add(1, B, {'requestDomains': sorted(big), 'domainType': 'thirdParty', 'excludedResourceTypes': ['main_frame']})
    for (allow, c), ds in grouped.items(): add(5 if allow else 1, A if allow else B, {**json.loads(c), 'requestDomains': sorted(set(ds))})
    for allow, pat, c in single: add(5 if allow else 1, A if allow else B, {**c, 'urlFilter': pat})
    for pat, c in extra: add(1, B, {**c, 'urlFilter': pat, 'excludedResourceTypes': ['main_frame']})
    # Ad scripts that pages wait for get a harmless stand-in, so nothing hangs and "is an ad blocker on?" checks pass.
    for doms, kind, path in stubs: add(3, {'type': 'redirect', 'redirect': {'extensionPath': path}}, {'requestDomains': doms, 'domainType': 'thirdParty', 'resourceTypes': kind})
    # Never touch anything on YouTube. Blocking there is what turns the player black.
    add(50, A, {'initiatorDomains': YT, 'excludedResourceTypes': ['main_frame']})
    json.dump(rules, open(os.path.join(OUT, name), 'w'), separators=(',', ':')); return big, grouped, len(rules)

BAIT = ['googlesyndication.com', 'doubleclick.net', 'googleadservices.com', 'amazon-adsystem.com', 'adnxs.com', 'taboola.com', 'outbrain.com', 'criteo.com', 'criteo.net', 'pubmatic.com', 'rubiconproject.com', 'casalemedia.com', 'indexww.com', 'openx.net', 'adsrvr.org', 'moatads.com']
ads, ag, na = ruleset('rules_ads.json', AD_FILES, [d for d, c in mine.items() if c == 'ads'], stubs=[(BAIT, ['script'], '/stubs/script.js'), (BAIT, ['xmlhttprequest'], '/stubs/empty.txt'), (['googletagservices.com', 'securepubads.g.doubleclick.net'], ['script'], '/stubs/googletag.js')])
trk, tg, nt = ruleset('rules_trackers.json', TR_FILES + CNAME_FILES, [d for d, c in mine.items() if c != 'ads'], EXTRA_TR, stubs=[(['google-analytics.com', 'googletagmanager.com'], ['script'], '/stubs/google-analytics.js')])
# the more specific stand-in must win over the general one
R = json.load(open(os.path.join(OUT, 'rules_ads.json')))
for r in R:
    if r['action'].get('redirect', {}).get('extensionPath') == '/stubs/googletag.js': r['priority'] = 4
json.dump(R, open(os.path.join(OUT, 'rules_ads.json'), 'w'), separators=(',', ':'))

# Plain name lists, so the popup can say who was at the door even when Chrome does the blocking.
os.makedirs(os.path.join(OUT, 'lists'), exist_ok=True)
more = lambda g: {d for (allow, _), ds in g.items() if not allow for d in ds}
cname = set()
for f in CNAME_FILES:
    for l in lines(f):
        m = DOM.match(l.split('$')[0].lower())
        if m: cname.add(m.group(1))
trackers = (trk | more(tg)) - cname - ads
write = lambda n, s: open(os.path.join(OUT, 'lists', n), 'w').write('\n'.join(sorted(s)) + '\n')
write('ads.txt', ads); write('trackers.txt', trackers)
for n in ('rules_ads.json', 'rules_trackers.json', 'lists/ads.txt', 'lists/trackers.txt'): print(f'{n:22s} {os.path.getsize(os.path.join(OUT, n)) / 1024:8.0f} KB')
print('ad rules', na, 'ad domains', len(ads), '| tracker rules', nt, 'tracker domains', len(trk), '(of them disguised first-party:', len(cname), ')'); print('skipped', dict(skipped))
json.dump({'adDomains': len(ads), 'trackerDomains': len(trk), 'patterns': na + nt}, open(os.path.join(OUT, 'lists', 'counts.json'), 'w'))

# ---------- Things to hide: newsletter pop-ups, notification begging, leftover ad boxes ----------
def hides(files):
    """-> generic selectors, {site: [selectors]}. Plain CSS only."""
    gen, spec, off, let = [], collections.defaultdict(list), set(), collections.defaultdict(set)
    for f in files:
        for l in lines(os.path.join(E, f)):
            m = re.match(r'^([^#]*)#(@?)#(.+)$', l)
            if not m or re.search(r':-abp-|:has-text|:xpath|:matches-|:upward|:remove|:style|\+js|\{|\}|:contains|:nth-ancestor|:min-text|:watch-attr|:others|<|:has\(.*:has\(', l): continue
            doms, neg, sel = m.groups(); sel = sel.strip()
            if neg:
                if doms: [let[d.lower()].add(sel) for d in doms.split(',') if not d.startswith('~')]
                else: off.add(sel)
                continue
            if not doms or all(d.startswith('~') for d in doms.split(',')): gen.append(sel) if not doms else None; continue
            for d in doms.split(','):
                if not d.startswith('~') and '*' not in d: spec[d.lower()].append(sel)
    for d in let: spec[d] = [x for x in spec[d] if x not in let[d]]
    for d in [d for d in spec if not spec[d]]: del spec[d]
    return [g for g in dict.fromkeys(gen) if g not in off], spec, let
def css(path, note, sels, per=200):
    with open(os.path.join(OUT, path), 'w') as f:
        f.write(note)
        for i in range(0, len(sels), per): f.write(',\n'.join(sels[i:i + per]) + ' { display: none !important; }\n')
F = 'fanboy-addon/fanboy_'
news, news_s, news_l = hides([F + 'newsletter_allowlist_general_hide.txt', F + 'newsletter_shopping_allowlist_general_hide.txt', F + 'newsletter_general_hide.txt', F + 'newsletter_specific_hide.txt', F + 'newsletter_international_hide.txt', F + 'newsletter_shopping_specific_hide.txt'])
bell, bell_s, bell_l = hides([F + 'notifications_allowlist_general_hide.txt', F + 'notifications_general_hide.txt', F + 'notifications_specific_hide.txt'])
# In-page newsletter forms at the bottom of an article are nobody's problem. Only hide the ones that jump out at you.
JUMPY = re.compile(r'pop-?up|modal|overlay|lightbox|fly-?out|flyin|slide-?in|slidein|sticky|float|takeover|interstitial|toast|exit|drawer|bounce|backdrop|privy|klaviyo|justuno|sumo|optin|wisepops|sleeknote|mailmunch|hellobar|dialog', re.I)
news = [n for n in news if JUMPY.search(n)]
adg, ads_s, _ = hides(['easylist/easylist_specific_hide.txt'])
note = '/* Pop-ups that beg for your email or for notifications. Made by tools/make-lists.py from Fanboy\'s lists in the EasyList project\n   (the EasyList authors, https://easylist.to/), used under CC BY-SA 3.0. */\n'
OWN = ['#credential_picker_container', '#credential_picker_iframe', 'iframe[src^="https://accounts.google.com/gsi/iframe/select"]', '[id^="onesignal-slidedown"]', '#onesignal-popover-container', '.onesignal-slidedown-container', '#pushengage-optin-container', '.webpush-swal2-container', '#wzrk_wrapper', '.wzrk-overlay', '.izooto-optin-container', '[id^="sg-popup-content-wrapper"]', '.sgpb-popup-overlay']
css('annoyances.css', note, list(dict.fromkeys(OWN + news + bell)))
hide = collections.defaultdict(list)
for src in (news_s, bell_s, ads_s):
    for d, l in src.items(): hide[d] += [x for x in l if x not in hide[d]]
json.dump(hide, open(os.path.join(OUT, 'lists', 'hide.json'), 'w'), separators=(',', ':'), sort_keys=True)
ck, ck_s, ck_l = hides(['easylist_cookie/easylist_cookie_allowlist_general_hide.txt', 'easylist_cookie/easylist_cookie_general_hide.txt'])
css('cookiehide.css', '/* Every cookie notice we know by name. Only used by the "Just hide it" style. Made by tools/make-lists.py from the EasyList Cookie List\n   (the EasyList authors, https://easylist.to/), used under CC BY-SA 3.0. */\n', ck, 400)
# Websites where one of those names means something harmless. The general hiding stays off there.
used = lambda let, names: sorted(d for d, sels in let.items() if sels & set(names) and re.fullmatch(r'[a-z0-9.-]+\.[a-z0-9-]+', d))
alone = {'popups': sorted(set(used(news_l, news) + used(bell_l, bell))), 'cookies': used(ck_l, ck)}
json.dump(alone, open(os.path.join(OUT, 'lists', 'alone.json'), 'w'), separators=(',', ':')); print('left alone:', {k: len(v) for k, v in alone.items()})
print('annoyances', len(OWN + news + bell), 'cookie notices', len(ck), 'sites with their own hide list', len(hide), 'KB', [round(os.path.getsize(os.path.join(OUT, n)) / 1024) for n in ('annoyances.css', 'cookiehide.css', 'lists/hide.json')])
