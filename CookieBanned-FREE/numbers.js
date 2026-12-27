// Adding up your own numbers, for the report and for Year on the Door. Nothing here talks to the internet.
self.Numbers = (() => {
  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  const many = (n, one, more = one + 's') => `${fmt(n)} ${n === 1 ? one : more}`;
  function time(sec) {
    sec = Math.round(sec);
    if (sec < 60) return `${sec} sec`;
    if (sec < 3600) return `${Math.round(sec / 60)} min`;
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const add = (t, d) => { t.banners += d.b || 0; t.popups += d.n || 0; t.attempts += d.a || 0; t.yt += d.y || 0; t.threats += d.t || 0; t.fp += d.f || 0; return t; };
  const zero = () => ({ banners: 0, popups: 0, attempts: 0, yt: 0, threats: 0, fp: 0 });
  const secs = (t) => t.banners * self.CB_CONFIG.SECONDS_PER_BANNER + t.yt;
  // Days in a row that he had something to do, up to today.
  function streak(stats) {
    const days = stats.days || {}, busy = (d) => { const q = days[key(d)]; return q && (q.b || q.a || q.y || q.n); };
    const d = new Date();
    if (!busy(d)) d.setDate(d.getDate() - 1); // today may not have started yet
    let n = 0;
    while (busy(d)) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  return { key, fmt, many, time, add, zero, secs, streak };
})();
