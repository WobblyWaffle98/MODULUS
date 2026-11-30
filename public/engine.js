/* Rule engine for flat-price alerts. Pure functions, no DOM, so it can be tested in Node. */
(function (g) {
  const f2 = (x) => x.toFixed(2), sg = (x) => (x >= 0 ? '+' : '') + x.toFixed(2);
  const ld = (t, off) => new Date(t + (off || 0) * 1000).toISOString().slice(0, 10); // exchange-local date
  const hm = (t) => new Date(t).toISOString().slice(11, 16) + ' UTC';
  const sma = (a, n) => a.map((_, i) => (i < n - 1 ? null : a.slice(i - n + 1, i + 1).reduce((s, x) => s + x, 0) / n));
  const ema = (a, n) => {
    const o = a.map(() => null);
    if (a.length < n) return o;
    const k = 2 / (n + 1);
    let e = a.slice(0, n).reduce((s, x) => s + x, 0) / n;
    o[n - 1] = e;
    for (let i = n; i < a.length; i++) { e = a[i] * k + e * (1 - k); o[i] = e; }
    return o;
  };
  const series = (name, closes) => {
    if (name === 'price') return closes;
    const m = /^(SMA|EMA)\s+(\d+)$/.exec(name);
    return m[1] === 'SMA' ? sma(closes, +m[2]) : ema(closes, +m[2]);
  };
  const WIN = { 15: '15 minutes', 60: '1 hour', 240: '4 hours', 1440: '1 day', 7200: '5 days' };
  const OPS = { xa: 'crosses above', xb: 'crosses below', ia: 'is above', ib: 'is below', ca: 'closes above (daily close)', cb: 'closes below (daily close)' };

  function txt(c, unit) {
    if (c.k === 'lvl') return `price ${OPS[c.op]} ${f2(c.v)}`;
    if (c.k === 'mom') return `price ${c.dir === 'moves' ? 'moves up or down' : c.dir} by ${c.amt}${c.unit === '%' ? '%' : ' ' + (unit || '$/bbl')} within ${WIN[c.win] || c.win + ' min'}`;
    return `${c.a} ${c.op === 'xa' ? 'crosses above' : 'crosses below'} ${c.b}`;
  }

  // d = { intra: [{t,o,h,l,c}] (5m bars), daily: [...], off: exchange gmt offset in seconds }
  const closedDaily = (d, now) => d.daily.filter((b) => ld(b.t, d.off) < ld(now || Date.now(), d.off));

  function evalCond(c, d, since, now) {
    const bars = d.intra || [];
    if (!bars.length) return { met: false, info: 'no intraday price data yet' };
    const last = bars[bars.length - 1], px = last.c;
    const sinceI = since && typeof since === 'object' ? since.intra : since;
    const sinceD = since && typeof since === 'object' ? since.daily : since;
    if (c.k === 'lvl') {
      const v = c.v;
      if (c.op === 'ia') return { met: px > v, info: `now ${f2(px)} (${sg(px - v)} vs level)` };
      if (c.op === 'ib') return { met: px < v, info: `now ${f2(px)} (${sg(px - v)} vs level)` };
      if (c.op === 'ca' || c.op === 'cb') {
        const cl = closedDaily(d, now), b = cl[cl.length - 1];
        if (!b) return { met: false, info: 'no completed daily bar yet' };
        return { met: c.op === 'ca' ? b.c > v : b.c < v, info: `last daily close ${f2(b.c)} on ${ld(b.t, d.off)}` };
      }
      let met = false, when = '';
      if (sinceI != null) {
        for (let i = 1; i < bars.length; i++) {
          if (bars[i].t <= sinceI) continue;
          const pc = bars[i - 1].c;
          if (c.op === 'xa' && pc < v && bars[i].h >= v) { met = true; when = hm(bars[i].t); }
          if (c.op === 'xb' && pc > v && bars[i].l <= v) { met = true; when = hm(bars[i].t); }
        }
      }
      return { met, info: met ? `crossed around ${when}, now ${f2(px)}` : `now ${f2(px)} (${sg(px - v)} vs level)` };
    }
    if (c.k === 'mom') {
      const t0 = last.t - c.win * 60000;
      let ref = null;
      for (let i = bars.length - 1; i >= 0; i--) if (bars[i].t <= t0) { ref = bars[i]; break; }
      if (!ref && Array.isArray(d.daily)) {
        for (let i = d.daily.length - 1; i >= 0; i--) if (d.daily[i].t <= t0) { ref = d.daily[i]; break; }
      }
      if (!ref) return { met: false, info: 'not enough price history for this window' };
      const dl = px - ref.c, pct = (dl / ref.c) * 100, m = c.unit === '%' ? pct : dl;
      const met = c.dir === 'moves' ? Math.abs(m) >= c.amt : c.dir === 'rises' ? m >= c.amt : m <= -c.amt;
      return { met, info: `${sg(dl)} (${sg(pct)}%) since ${hm(ref.t)}` };
    }
    // technical: evaluated on completed daily closes
    const cl = closedDaily(d, now), closes = cl.map((b) => b.c), n = closes.length;
    const A = series(c.a, closes), B = series(c.b, closes);
    if (n < 2 || A[n - 1] == null || B[n - 1] == null) return { met: false, info: 'not enough daily history' };
    let met = false;
    if (sinceD != null) {
      for (let i = 1; i < n; i++) {
        if (ld(cl[i].t, d.off) <= ld(sinceD, d.off) || A[i - 1] == null || B[i - 1] == null) continue;
        if (c.op === 'xa' && A[i - 1] <= B[i - 1] && A[i] > B[i]) met = true;
        if (c.op === 'xb' && A[i - 1] >= B[i - 1] && A[i] < B[i]) met = true;
      }
    }
    return { met, info: `${c.a} ${f2(A[n - 1])} vs ${c.b} ${f2(B[n - 1])} (daily closes)` };
  }

  function evalRule(r, d, since, now) {
    const unit = (d && d.unit) || r.unit;
    const res = r.c.map((c) => Object.assign({ txt: txt(c, unit) }, evalCond(c, d, since, now)));
    return { met: r.m === 'any' ? res.some((x) => x.met) : res.every((x) => x.met), res };
  }

 
  // Persistent alerts: fire on every monitoring cycle while the rule is met.
  function step(r, d, now) {
    const since = r.last == null ? null : { intra: r.last, daily: r.lastD ?? r.last };
    const e = evalRule(r, d, since, now);

    const fire = e.met ? e : null;

    r.st = e.met;

    const n = d.intra.length;
    r.last = n > 1 ? d.intra[n - 2].t : (n ? d.intra[0].t - 1 : now || Date.now());
    const cl = Array.isArray(d.daily) ? closedDaily(d, now) : [];
    if (cl.length) r.lastD = cl[cl.length - 1].t;
    else if (r.lastD == null) r.lastD = 0;

    r.ev = {
      met: e.met,
      res: e.res.map((x) => ({
        txt: x.txt,
        met: x.met,
        info: x.info
      })),
      t: now || Date.now()
    };

    return fire;
  }


  // Trader helpers: Wilder-style average true range and classic floor pivots.
  const atr = (b, n) => {
    n = n || 14;
    if (b.length <= n) return null;
    const tr = b.map((x, i) => (i ? Math.max(x.h - x.l, Math.abs(x.h - b[i - 1].c), Math.abs(x.l - b[i - 1].c)) : x.h - x.l));
    return tr.slice(-n).reduce((s, x) => s + x, 0) / n;
  };
  const pivots = (p) => { const P = (p.h + p.l + p.c) / 3, r = p.h - p.l; return { P, r1: 2 * P - p.l, r2: P + r, s1: 2 * P - p.h, s2: P - r }; };

  const api = { atr, pivots, sma, ema, txt, evalCond, evalRule, step, ld, closedDaily, WIN, OPS };
  if (typeof module !== 'undefined') module.exports = api; else g.HZ = api;
})(typeof window !== 'undefined' ? window : globalThis);
