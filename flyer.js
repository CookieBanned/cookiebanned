// The picture you can share: a club flyer with your own numbers on it. Needs cast.js and the fonts from brand.css.
//   drawFlyer(canvas, { above, big, below, small, foot, who: ['ad', 'tracker'] })
self.drawFlyer = async (c, o) => {
  await Promise.all(['400 40px "Bagel Fat One"', '500 20px Rubik', '700 20px Rubik'].map((f) => document.fonts.load(f)));
  const g = c.getContext('2d'), W = (c.width = 1200), H = (c.height = 630);
  const folds = 15, step = W / folds;
  for (let i = 0; i < folds; i++) { const x = i * step, f = g.createLinearGradient(x, 0, x + step, 0); f.addColorStop(0, '#520719'); f.addColorStop(0.42, '#8f1230'); f.addColorStop(0.62, '#a51d3d'); f.addColorStop(1, '#520719'); g.fillStyle = f; g.fillRect(x, 0, step + 1, H); }
  const lamp = g.createRadialGradient(930, 330, 40, 930, 380, 520); lamp.addColorStop(0, 'rgba(255,214,150,.5)'); lamp.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = lamp; g.fillRect(0, 0, W, H);
  const dim = g.createLinearGradient(0, 0, 760, 0); dim.addColorStop(0, 'rgba(33,3,12,.74)'); dim.addColorStop(0.7, 'rgba(33,3,12,.5)'); dim.addColorStop(1, 'rgba(33,3,12,0)'); g.fillStyle = dim; g.fillRect(0, 0, W, H);
  g.fillStyle = '#21030c'; g.fillRect(0, 566, W, 64); g.fillStyle = GOLD; g.fillRect(0, 561, W, 6);

  // thrown out, in the air
  const spots = [[688, 116, -0.7, 1.02], [846, 66, 0.5, 0.86], [1098, 138, 0.9, 0.98]], who = o.who && o.who.length ? o.who : [['ad', 'x'], ['tracker', 'y'], ['banner', 'z']];
  spots.forEach(([x, y, r, s], i) => { const [kind, name] = who[i % who.length]; g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); g.translate(0, 54); CAST[kind](g, i + 1, { look: [i % 2 ? 0.8 : -0.8, 0.5], ...clothes(name, kind) }); g.restore(); });
  g.save(); g.translate(950, 606); shadow(g, 128, 0.5); g.restore();
  doorman(g, { x: 950, y: 606, s: 8.9, t: 1, look: [-0.8, -0.3], arms: [ARMS.fling, ARMS.hip], mouth: 'flat', brow: 1, lean: -0.05 });

  const fits = (s, size, max, font = FAT) => { while (size > 16 && wide(g, s, `400 ${size}px ${font}`) > max) size -= 2; return `400 ${size}px ${font}`; };
  const L = 62, max = 590;
  g.save(); g.translate(L + 22, 66); g.restore(); doormanHead(g, L + 24, 68, 1.36, [0, 0], 'flat', 0); words(g, 'Cookie', L + 62, 79, `400 34px ${FAT}`, '#fff3e2'); words(g, 'Banned', L + 62 + wide(g, 'Cookie', `400 34px ${FAT}`), 79, `400 34px ${FAT}`, GOLD);
  words(g, o.above, L, 196, fits(o.above, 46, max), '#fff3e2');
  const f = fits(o.big, 178, 515), px = parseInt(f.split(' ')[1]); words(g, o.big, L - 4, 226 + px * 0.76, f, GOLD);
  const y = 226 + px * 0.76 + 80; words(g, o.below, L, y, fits(o.below, 54, max), '#fff3e2');
  g.font = `500 27px ${UI}`; g.fillStyle = '#f3d9c4'; let line = '', yy = y + 50;
  for (const w of o.small.split(' ')) { if (g.measureText(line + w).width > max - 40) { g.fillText(line.trim(), L, yy); line = ''; yy += 37; } line += w + ' '; }
  g.fillText(line.trim(), L, yy);
  words(g, o.foot, L, 607, `700 23px ${UI}`, '#f0d9bd');
};
// Buttons every flyer has. ids: download, copyPic, copy, shareX, shareReddit, shareWhatsApp (whichever are on the page).
self.flyerButtons = (canvas, name, text) => {
  const $ = (id) => document.getElementById(id), flash = (b, s) => { const was = b.textContent; b.textContent = s; setTimeout(() => (b.textContent = was), 1500); };
  const png = () => new Promise((ok) => canvas.toBlob(ok));
  $('download').onclick = async () => saveFile(await png(), name);
  $('copyPic').onclick = async () => flash($('copyPic'), await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]).then(() => 'Copied', () => 'Could not copy'));
  $('copy').onclick = async () => flash($('copy'), await navigator.clipboard.writeText(text).then(() => 'Copied', () => 'Could not copy'));
  const e = encodeURIComponent(text), go = { shareX: 'https://x.com/intent/post?text=', shareReddit: 'https://www.reddit.com/submit?title=', shareWhatsApp: 'https://wa.me/?text=' };
  for (const id in go) if ($(id)) $(id).href = go[id] + e;
};
self.saveFile = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
