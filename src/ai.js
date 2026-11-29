/* شش دیار — هوش مصنوعی ربات‌ها */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.AI = factory(root.Engine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  const NOISE = [2.2, 0.9, 0.25]; // آسان، متوسط، سخت
  const TRIBE_W = { peri: 1.3, seer: 1.0, bard: 0.9, smith: 0.8, div: 0.8, merchant: 0.9, nomad: 0.6, guard: 0.7, shadow: 1.1 };

  function gauss(rng) {
    return (rng() + rng() + rng() - 1.5) * 1.15;
  }

  // امتیاز پیش‌بینی‌شده‌ی بازیکن در یک دیار (دوره‌ی جاری + دوره‌های بعد با وزن کمتر)
  function projected(st, rid, pid, delta) {
    const counts = st.markers[rid].slice();
    counts[pid] += delta;
    let total = 0;
    for (let k = st.age; k <= st.maxAge; k++) {
      const w = k === st.age ? 1 : 0.55;
      const r = E.rankRegion(st, rid, k, counts).find((x) => x.pid === pid);
      total += (r ? r.pts : 0) * w;
    }
    return total;
  }

  function cardScore(c, hand) {
    if (c.tribe === 'shadow') return 1.0 + 0.15 * hand.length;
    let t = 0, k = 0;
    for (const h of hand) {
      if (h.tribe === c.tribe) t++;
      if (h.color === c.color && h.tribe !== 'shadow') k++;
      if (h.tribe === 'shadow') {
        t += 0.4;
        k += 0.4;
      }
    }
    return 0.7 * t + 0.45 * k + (TRIBE_W[c.tribe] || 1);
  }

  function evalBand(st, pid, cand, region) {
    const a = cand.a;
    let v = E.BAND_POINTS[Math.min(6, a.scoreSize)];
    if (region != null) v += projected(st, region, pid, 1) - projected(st, region, pid, 0);
    switch (a.tribe) {
      case 'div':
        if (!st.divToken || a.size > st.divToken.size) v += E.DIV_BONUS * 0.7;
        break;
      case 'guard': v += 0.8; break;
      case 'merchant': v += E.MERCHANT_BONUS; break;
      case 'bard': v += 1.0; break;
      case 'seer': v += 1.2; break;
    }
    const rem = st.players[pid].hand.length - a.size;
    const keep = a.tribe === 'nomad' ? rem : Math.min(rem, a.size);
    v -= Math.max(0, rem - keep) * 0.7;
    return v;
  }

  function bestBand(st, pid, level) {
    const cands = E.legalBands(st, pid);
    let best = null;
    for (const cand of cands) {
      const regions = cand.a.regionOptions.length ? cand.a.regionOptions : [null];
      for (const r of regions) {
        const v = evalBand(st, pid, cand, r) + gauss(st.rng) * NOISE[level];
        if (!best || v > best.v) best = { v, cand, region: r };
      }
    }
    return best;
  }

  function bestRecruit(st, pid, level) {
    const hand = st.players[pid].hand;
    let best = { src: 'deck', v: 1.3 + gauss(st.rng) * NOISE[level] * 0.5 };
    st.market.forEach((c, i) => {
      if (!c) return;
      const v = cardScore(c, hand) + gauss(st.rng) * NOISE[level] * 0.5;
      if (v > best.v) best = { src: i, v };
    });
    return best;
  }

  function decide(st, pid, level) {
    level = level == null ? 1 : level;
    const hand = st.players[pid].hand;
    const canRecruit = hand.length < E.HAND_LIMIT;
    const band = bestBand(st, pid, level);
    if (!canRecruit) return { type: 'band', band };
    if (band) {
      const thresh = 4.2 - 1.5 * st.dragonsSeen - (hand.length >= 8 ? 1.5 : 0);
      if (band.v >= thresh || (hand.length >= 9 && band.v > 0)) return { type: 'band', band };
    }
    return { type: 'recruit', src: bestRecruit(st, pid, level).src };
  }

  function chooseSeer(st, pid) {
    const hand = st.players[pid].hand;
    let best = null;
    st.market.forEach((c, i) => {
      if (!c) return;
      const v = cardScore(c, hand);
      if (!best || v > best.v) best = { i, v };
    });
    return best ? best.i : null;
  }

  // کارت‌هایی که باید نگه داشت (بیشترین هم‌افزایی)
  function chooseKeep(st, pid, keep) {
    let hand = st.players[pid].hand.slice();
    while (hand.length > keep) {
      let worst = 0, wv = Infinity;
      hand.forEach((c, i) => {
        const v = cardScore(c, hand.filter((_, j) => j !== i));
        if (v < wv) {
          wv = v;
          worst = i;
        }
      });
      hand.splice(worst, 1);
    }
    return hand.map((c) => c.id);
  }

  // اجرای کامل نوبت یک ربات (همه‌ی مراحل پشت‌سرهم)
  function playTurn(st, pid, level) {
    const act = decide(st, pid, level);
    let res;
    if (act.type === 'recruit') res = E.recruit(st, pid, act.src);
    else res = E.playBand(st, pid, act.band.cand.ids, act.band.cand.a.leaderId, act.band.region);
    if (!res.ok) {
      // اگر چیزی نشد، حداقل کارت بردار
      res = E.recruit(st, pid, 'deck');
    }
    return act;
  }
  function resolvePending(st, level) {
    const p = st.pending;
    if (!p) return;
    if (p.type === 'seer') E.resolveSeer(st, p.pid, chooseSeer(st, p.pid));
    else if (p.type === 'discard') E.resolveDiscard(st, p.pid, chooseKeep(st, p.pid, p.keep));
  }

  return { decide, playTurn, resolvePending, chooseSeer, chooseKeep, cardScore };
});
