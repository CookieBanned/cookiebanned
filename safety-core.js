// CookieBanned safety checks that need NO internet.
// Give it a web address and it says "looks fine", "be careful" or "looks like a trick",
// and explains why in plain English. It only looks at the address itself.
// It cannot know whether a site is really safe. It only catches the common tricks.
(function (root) {
  'use strict';

  // ---------- Names of big brands that scammers copy ----------
  // official = other real domains the brand owns (the main one, brand.com, is always allowed).
  const BRANDS = {
    paypal: { name: 'PayPal', main: 'paypal.com', official: ['paypalobjects.com', 'paypal-community.com'] },
    google: { name: 'Google', main: 'google.com', official: ['gstatic.com', 'googleapis.com', 'googleusercontent.com', 'googlevideo.com', 'ggpht.com', 'youtube.com', 'gmail.com', 'goo.gl', 'withgoogle.com', 'blogspot.com', 'googlesource.com'] },
    apple: { name: 'Apple', main: 'apple.com', official: ['icloud.com', 'cdn-apple.com', 'mzstatic.com'] },
    icloud: { name: 'iCloud', main: 'icloud.com', official: ['apple.com'] },
    microsoft: { name: 'Microsoft', main: 'microsoft.com', official: ['live.com', 'office.com', 'office365.com', 'outlook.com', 'microsoftonline.com', 'msn.com', 'bing.com', 'windows.com', 'xbox.com', 'skype.com', 'azure.com', 'sharepoint.com', 'onedrive.com', 'windowsazure.com', 'azurewebsites.net', 'msftconnecttest.com'] },
    outlook: { name: 'Outlook', main: 'outlook.com', official: ['microsoft.com', 'live.com', 'office.com'] },
    amazon: { name: 'Amazon', main: 'amazon.com', official: ['amazonaws.com', 'amazon-adsystem.com', 'media-amazon.com', 'ssl-images-amazon.com', 'amazontrust.com', 'a2z.com', 'awsstatic.com', 'primevideo.com', 'audible.com', 'amzn.to', 'amzn.com'] },
    facebook: { name: 'Facebook', main: 'facebook.com', official: ['fb.com', 'fbcdn.net', 'facebook.net', 'messenger.com', 'instagram.com', 'whatsapp.com', 'whatsapp.net', 'meta.com', 'oculus.com', 'fb.me'] },
    instagram: { name: 'Instagram', main: 'instagram.com', official: ['cdninstagram.com', 'facebook.com', 'fb.com'] },
    whatsapp: { name: 'WhatsApp', main: 'whatsapp.com', official: ['whatsapp.net', 'facebook.com', 'wa.me'] },
    netflix: { name: 'Netflix', main: 'netflix.com', official: ['nflxvideo.net', 'nflximg.net', 'nflxext.com', 'nflxso.net', 'fast.com'] },
    linkedin: { name: 'LinkedIn', main: 'linkedin.com', official: ['licdn.com', 'lnkd.in'] },
    dropbox: { name: 'Dropbox', main: 'dropbox.com', official: ['dropboxusercontent.com', 'dropboxstatic.com', 'getdropbox.com'] },
    github: { name: 'GitHub', main: 'github.com', official: ['githubusercontent.com', 'githubassets.com', 'github.io', 'githubapp.com', 'ghcr.io'] },
    coinbase: { name: 'Coinbase', main: 'coinbase.com', official: [] },
    binance: { name: 'Binance', main: 'binance.com', official: ['binance.us', 'bnbstatic.com'] },
    spotify: { name: 'Spotify', main: 'spotify.com', official: ['scdn.co', 'spotifycdn.com'] },
    twitter: { name: 'Twitter / X', main: 'twitter.com', official: ['x.com', 'twimg.com', 't.co'] },
    wellsfargo: { name: 'Wells Fargo', main: 'wellsfargo.com', official: [] },
    bankofamerica: { name: 'Bank of America', main: 'bankofamerica.com', official: ['bofa.com'] },
    docusign: { name: 'DocuSign', main: 'docusign.com', official: ['docusign.net'] },
    adobe: { name: 'Adobe', main: 'adobe.com', official: ['adobelogin.com', 'typekit.net', 'adobedtm.com', 'behance.net'] },
    ebay: { name: 'eBay', main: 'ebay.com', official: ['ebaystatic.com', 'ebayimg.com'] },
  };

  const KEYWORDS = ['login', 'logon', 'signin', 'secure', 'security', 'verify', 'verification', 'account', 'accounts', 'update', 'support', 'helpdesk', 'billing', 'payment', 'wallet', 'recover', 'recovery', 'unlock', 'confirm', 'suspended', 'authenticate', 'password', 'service', 'alert'];
  const KEYWORD_TOKENS = new Set([...KEYWORDS, 'id', 'sign', 'in', 'help', 'care', 'team', 'online', 'official']);

  // Free domain endings that scammers love; a brand name on these is never the real thing.
  const SKETCHY_CC = new Set(['tk', 'ml', 'ga', 'cf', 'gq']);
  const TWO_PART = new Set([
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au', 'co.nz', 'org.nz',
    'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'co.in', 'net.in', 'org.in', 'com.br', 'net.br', 'org.br', 'com.mx', 'com.ar',
    'com.cn', 'net.cn', 'org.cn', 'com.tw', 'com.hk', 'com.sg', 'co.za', 'com.tr', 'co.kr', 'or.kr', 'com.ua', 'com.ph',
    'com.my', 'com.vn', 'co.id', 'co.il', 'com.eg', 'com.pk', 'com.ng', 'co.ke',
  ]);
  // Places where anyone can make a free site name. The name in front is chosen by whoever signed up.
  const HOSTING = new Set([
    'github.io', 'gitlab.io', 'herokuapp.com', 'vercel.app', 'netlify.app', 'pages.dev', 'web.app', 'firebaseapp.com',
    'blogspot.com', 'wordpress.com', 'weebly.com', 'wixsite.com', '000webhostapp.com', 'azurewebsites.net', 'cloudfront.net',
    'amazonaws.com', 'appspot.com', 'glitch.me', 'repl.co', 'onrender.com', 'fly.dev', 'workers.dev', 'surge.sh',
    'ngrok.io', 'ngrok-free.app', 'trycloudflare.com', 'duckdns.org', 'no-ip.org', 'ddns.net', 'myshopify.com', 'webflow.io',
  ]);

  // Letters from other alphabets that look like Latin letters.
  const LOOKALIKE = {
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'һ': 'h', 'ԁ': 'd',
    'ɡ': 'g', 'ӏ': 'l', 'ո': 'n', 'ս': 'u', 'ν': 'v', 'ο': 'o', 'α': 'a', 'ε': 'e', 'ρ': 'p', 'τ': 't', 'ι': 'i', 'κ': 'k',
    'ı': 'i', 'ℓ': 'l', '０': '0', '１': '1',
  };

  // ---------- Small helpers ----------
  function parseHost(host) {
    host = String(host || '').toLowerCase().replace(/\.$/, '');
    const labels = host.split('.');
    if (labels.length < 2) return { host, reg: host, label: host, tld: '', sub: [] };
    const last2 = labels.slice(-2).join('.');
    let n = 2;
    if ((TWO_PART.has(last2) || HOSTING.has(last2)) && labels.length >= 3) n = 3;
    const regLabels = labels.slice(-n);
    const tld = n === 3 ? labels.slice(-2).join('.') : labels[labels.length - 1];
    return { host, reg: regLabels.join('.'), label: regLabels[0], tld, sub: labels.slice(0, -n) };
  }

  function isIPv4(h) {
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(h) && h.split('.').every((n) => Number(n) <= 255);
  }
  function isPrivateIPv4(h) {
    const [a, b] = h.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127);
  }

  // Punycode (the "xn--" names) back into real letters. Standard algorithm from RFC 3492.
  function punyDecode(input) {
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    const out = [];
    let basic = input.lastIndexOf('-');
    if (basic < 0) basic = 0;
    for (let j = 0; j < basic; j++) out.push(input.charCodeAt(j));
    const adapt = (delta, numPoints, first) => {
      let k = 0;
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / numPoints);
      for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
      return Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
    };
    let n = 128, i = 0, bias = 72;
    for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length; ) {
      const oldi = i;
      for (let w = 1, k = base; ; k += base) {
        if (idx >= input.length) return null;
        const c = input.charCodeAt(idx++);
        const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
        if (digit >= base) return null;
        i += digit * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
      }
      const len = out.length + 1;
      bias = adapt(i - oldi, len, oldi === 0);
      n += Math.floor(i / len);
      i %= len;
      out.splice(i++, 0, n);
    }
    try {
      return String.fromCodePoint(...out);
    } catch {
      return null;
    }
  }

  function decodeLabel(label) {
    if (!label.startsWith('xn--')) return label;
    return punyDecode(label.slice(4)) || label;
  }

  function mapLookalikes(s) {
    return [...s].map((ch) => LOOKALIKE[ch] || ch).join('');
  }

  // 0 -> o, 1 -> l, rn -> m ... the tricks in "paypa1" and "arnazon".
  function untrick(s) {
    return s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/5/g, 's');
  }

  function tokensOf(label) {
    return label.split(/[^a-z0-9]+/).filter(Boolean);
  }

  function hasDoubledLetter(label, brand) {
    if (label.length !== brand.length + 1) return false;
    for (let i = 0; i < label.length - 1; i++) {
      if (label[i] === label[i + 1] && label.slice(0, i) + label.slice(i + 1) === brand) return true;
    }
    return false;
  }

  function isOfficial(brandKey, p) {
    const b = BRANDS[brandKey];
    if (p.reg === b.main || b.official.includes(p.reg)) return true;
    if (p.label !== brandKey) return false;
    if (HOSTING.has(p.tld)) return false;
    if (p.tld === 'com' || p.tld === 'net' || p.tld === 'org') return true;
    if (TWO_PART.has(p.tld)) return true;
    return /^[a-z]{2}$/.test(p.tld) && !SKETCHY_CC.has(p.tld);
  }

  function brandWithKeyword(label, brandKey) {
    const toks = tokensOf(label);
    if (toks.includes(brandKey) && toks.some((t) => KEYWORD_TOKENS.has(t))) return true;
    return KEYWORDS.some((k) => label === brandKey + k || label === k + brandKey);
  }

  // ---------- The main check ----------
  // Returns { level: 'ok' | 'warn' | 'danger', reasons: [{ code, text }] }.
  function assessUrl(urlString) {
    const reasons = [];
    let u;
    try {
      u = new URL(urlString);
    } catch {
      return { level: 'ok', reasons };
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { level: 'ok', reasons };
    const host = u.hostname.toLowerCase().replace(/\.$/, '');
    let danger = false;
    const add = (code, text, isDanger) => {
      reasons.push({ code, text });
      if (isDanger) danger = true;
    };

    // 1. "https://paypal.com@evil.example/": everything before the @ is ignored.
    if (u.username) {
      const looksLikeSite = /\./.test(decodeURIComponent(u.username));
      add('userinfo', `This address has an "@" trick in it. Your browser ignores everything before the "@", so the real site is ${host}.`, looksLikeSite);
    }

    // 2. An address that is just numbers.
    if (isIPv4(host) && !isPrivateIPv4(host)) {
      add('ip', `This address is just numbers (${host}) instead of a name. Real websites almost never do that.`, false);
    }
    if (host.startsWith('[')) return finish();
    if (isIPv4(host) || !host.includes('.')) return finish(); // nothing more to check on plain IPs or local names

    const p = parseHost(host);

    // 3. Look-alike letters from other alphabets.
    const decodedLabels = host.split('.').map(decodeLabel);
    const decodedHost = decodedLabels.join('.');
    for (const label of decodedLabels) {
      const hasLatin = /[a-z]/.test(label);
      const hasOther = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u.test(label);
      if (hasLatin && hasOther) {
        add('mixed-script', 'This name mixes letters from different alphabets (for example Latin and Cyrillic). Scammers do this to copy real sites.', false);
        break;
      }
    }
    const mapped = mapLookalikes(decodedHost);
    const hasNonAscii = /[^\x00-\x7f]/.test(decodedHost);

    // 4. Pretending to be a big brand.
    const mappedParts = parseHost(mapped);
    const candidates = [{ p, host, hom: false }];
    if (hasNonAscii && mapped !== decodedHost) candidates.push({ p: mappedParts, host: mapped, hom: true });
    scan: for (const c of candidates) {
      for (const key of Object.keys(BRANDS)) {
        const b = BRANDS[key];
        if (c.hom) {
          // After swapping the look-alike letters for the real ones, does it become the real brand name?
          if (isOfficial(key, c.p) || c.p.label === key || tokensOf(c.p.label).includes(key)) {
            add('homograph', `This name uses look-alike letters to copy ${b.name}. It is not ${b.main}.`, true);
            break scan;
          }
          continue;
        }
        if (isOfficial(key, c.p)) continue; // the real thing
        const l = c.p.label;
        // "paypal.com.something-else.ru" or "paypal.com-secure.net"
        const embedded = new RegExp(`(^|[.-])${key}\\.(com|net|org)(?=$|[.-])`);
        if (embedded.test(c.host)) {
          add('embedded', `This address contains "${b.main}", but it is not ${b.name}. The real site here is ${c.p.reg}.`, true);
          break scan;
        }
        if (untrick(l) === key && l !== key) {
          add('lookalike', `This name is a sneaky misspelling of ${b.name} ("${l}"). It is not ${b.main}.`, true);
          break scan;
        }
        if (hasDoubledLetter(l, key) && key.length >= 6) {
          add('typo', `This name looks like a typo of ${b.name} ("${l}"). It is not ${b.main}.`, false);
          break scan;
        }
        if (brandWithKeyword(l, key)) {
          add('brand-keyword', `This name uses "${b.name}" plus a word like "login" or "support", but it is not ${b.name}'s real website.`, false);
          break scan;
        }
        // brand + keyword used as a sub-name: login-paypal.example.com
        if (c.p.sub.some((sub) => sub === key || brandWithKeyword(sub, key))) {
          add('brand-subdomain', `The front of this address says "${b.name}", but the real site is ${c.p.reg}, not ${b.name}.`, false);
          break scan;
        }
      }
    }
    return finish();

    function finish() {
      const unique = [];
      const seen = new Set();
      for (const r of reasons) {
        if (!seen.has(r.code)) {
          seen.add(r.code);
          unique.push(r);
        }
      }
      return { level: danger ? 'danger' : unique.length ? 'warn' : 'ok', reasons: unique };
    }
  }

  // "Does this link's visible text name one site while the link really goes to another?"
  const REDIRECTORS = new Set([
    't.co', 'l.facebook.com', 'lm.facebook.com', 'google.com', 'bing.com', 'duckduckgo.com', 'lnkd.in', 'bit.ly', 'goo.gl',
    'ow.ly', 'tinyurl.com', 'youtu.be', 'amzn.to', 'href.li', 'out.reddit.com', 'reddit.com', 'safelinks.protection.outlook.com',
    'urldefense.com', 'l.instagram.com', 'facebook.com', 'linkedin.com', 'medium.com', 'feedburner.com', 'doubleclick.net',
    'googleadservices.com', 'awin1.com', 'click.linksynergy.com', 'shareasale.com', 'go.redirectingat.com', 'rstyle.me',
  ]);
  function deceptiveLink(text, href, pageHost) {
    const t = String(text || '').trim().toLowerCase();
    if (!t || t.length > 90 || /\s/.test(t)) return null;
    const m = t.match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?(?:[/?#].*)?$/);
    if (!m) return null;
    let target;
    try {
      target = new URL(href).hostname.toLowerCase();
    } catch {
      return null;
    }
    const shown = parseHost(m[1].replace(/^www\./, ''));
    const real = parseHost(target);
    if (shown.reg === real.reg) return null;
    if (pageHost && parseHost(pageHost).reg === real.reg) return null;
    if (REDIRECTORS.has(real.reg) || REDIRECTORS.has(real.host)) return null;
    return { shown: shown.reg, real: real.reg };
  }

  const api = { assessUrl, deceptiveLink, parseHost, punyDecode, BRANDS };
  root.CBSafety = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
