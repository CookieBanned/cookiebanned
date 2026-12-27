// Builds the cookie-banner engine from DuckDuckGo's open-source autoconsent library (MPL 2.0).
//   npm pack @duckduckgo/autoconsent   (then unpack the .tgz it makes)
//   npm install esbuild                 (in the folder you run this from)
//   node tools/make-banners.mjs path/to/autoconsent
// One change to their rules: when a notice has nothing but an OK button, their rule presses OK.
// CookieBanned never presses accept, so those rules are turned into "just hide it" rules here.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
if (!process.argv[2]) { console.log('Tell me where autoconsent is:  node tools/make-banners.mjs path/to/autoconsent'); process.exit(1); }
const A = path.resolve(process.argv[2]), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(root, fs.existsSync(path.join(root, 'src')) ? 'src' : '.', 'third_party');
const require = createRequire(process.env.NPM_AT || path.join(process.cwd(), 'x.js')), esbuild = require('esbuild'), lib = path.join(A, 'dist', 'autoconsent.esm.js'), { encodeRules, filterCompactRules, decodeRules } = await import(pathToFileURL(lib));
const version = JSON.parse(fs.readFileSync(path.join(A, 'package.json'))).version, { autoconsent } = JSON.parse(fs.readFileSync(path.join(A, 'rules', 'rules.json')));

const clicks = (steps) => { const out = new Set(); const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) k === 'click' || k === 'waitForThenClick' ? out.add(JSON.stringify(v)) : walk(v); }; walk(steps); return out; };
const same = (a, b) => a.size > 0 && a.size === b.size && [...a].every((x) => b.has(x));
const plain = (s) => typeof s === 'string' && !s.startsWith('xpath/');
let turned = 0, dropped = 0;
const rules = autoconsent.flatMap((r) => {
  if (r.cosmetic || !same(clicks(r.optOut), clicks(r.optIn))) return [r];
  const box = r.detectPopup.map((s) => s.visible).filter(plain), pre = (r.prehideSelectors || []).filter(plain), hide = box.length ? box : pre;
  if (!hide.length) { dropped++; return []; }
  turned++; const { test, ...rest } = r; return [{ ...rest, cosmetic: true, optOut: hide.map((s) => ({ hide: s })) }];
});
const compact = encodeRules(rules); fs.writeFileSync(path.join(OUT, 'banner-rules.json'), JSON.stringify(compact));
const note = `/* DuckDuckGo's autoconsent, version ${version}. https://github.com/duckduckgo/autoconsent\n   This file is subject to the Mozilla Public License 2.0, see LICENSE-MPL-2.0.txt beside it. Bundled, not changed, by tools/make-banners.mjs. */`;
const build = (file, code) => esbuild.buildSync({ stdin: { contents: code, resolveDir: A }, bundle: true, format: 'iife', outfile: path.join(OUT, file), banner: { js: note }, target: 'chrome120', legalComments: 'inline' });
build('autoconsent.js', `import AutoConsent from ${JSON.stringify(lib)}; self.CBAutoConsent = AutoConsent;`);
build('autoconsent-worker.js', `import { evalSnippets, filterCompactRules } from ${JSON.stringify(lib)}; self.CBBannerSnippets = evalSnippets; self.CBBannerFilter = filterCompactRules;`);
fs.copyFileSync(path.join(A, 'LICENSE'), path.join(OUT, 'LICENSE-MPL-2.0.txt'));
const main = filterCompactRules(compact, { url: 'https://example.com/', mainFrame: true }), frame = filterCompactRules(compact, { url: 'https://example.com/', mainFrame: false });
console.log('autoconsent', version, 'rules in', autoconsent.length, 'out', rules.length, '| OK-only notices turned into hide:', turned, 'dropped:', dropped);
for (const f of fs.readdirSync(OUT)) console.log(' ', f, Math.round(fs.statSync(path.join(OUT, f)).size / 1024), 'KB');
console.log('sent to a normal page:', Math.round(JSON.stringify(main).length / 1024), 'KB, to a frame:', Math.round(JSON.stringify(frame).length / 1024), 'KB', '| generic', main.r.length, 'frame', frame.r.length);
fs.writeFileSync(path.join(OUT, 'version.json'), JSON.stringify({ autoconsent: version, banners: rules.length + 12 }));
