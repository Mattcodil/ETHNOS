/* شش دیار — موتور قوانین (بدون وابستگی به رابط کاربری) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGIONS = [
    { id: 0, name: 'البرز', glyph: '▲', color: '#d64545' },
    { id: 1, name: 'کویر', glyph: '●', color: '#ef8a2b' },
    { id: 2, name: 'مرو', glyph: '◆', color: '#e3c13b' },
    { id: 3, name: 'خزر', glyph: '■', color: '#34a56f' },
    { id: 4, name: 'خلیج', glyph: '★', color: '#3b82c4' },
    { id: 5, name: 'زاگرس', glyph: '✚', color: '#8b5cf6' },
  ];

  const TRIBES = [
    { id: 'peri', name: 'پریان', icon: '🧚', desc: 'پرچم را در هر دیاری که بخواهی بگذار.' },
    { id: 'smith', name: 'آهنگران', icon: '⚒️', desc: 'در امتیازِ اندازه‌ی گروه، یک کارت اضافه حساب می‌شود.' },
    { id: 'div', name: 'دیوان', icon: '👹', desc: 'اگر بزرگ‌ترین گروهِ دیوان این دوره باشد، نشان دیو را می‌گیری: ۳ امتیاز در پایان دوره.' },
    { id: 'bard', name: 'رامشگران', icon: '🎻', desc: 'یک کارت از روی بسته بردار.' },
    { id: 'nomad', name: 'کوچ‌نشینان', icon: '🐪', desc: 'همه‌ی کارت‌های دستت را نگه می‌داری (بدون دور ریختن).' },
    { id: 'merchant', name: 'بازرگانان', icon: '💰', desc: 'همان لحظه ۲ امتیاز بگیر.' },
    { id: 'seer', name: 'پیشگویان', icon: '🔮', desc: 'یک کارت از کارت‌های رو را رایگان بردار.' },
    { id: 'guard', name: 'نگهبانان', icon: '🛡️', desc: 'یک نشان نگهبان می‌گیری؛ در تساوی، هر که نگهبان بیشتری دارد برنده است.' },
    { id: 'shadow', name: 'سایه‌ها', icon: '👻', desc: 'جوکر: به هر گروهی می‌پیوندد، سرگروه نمی‌شود و در امتیاز اندازه حساب نمی‌شود.', wild: true },
  ];
  const TRIBE_BY_ID = {};
  TRIBES.forEach((t) => (TRIBE_BY_ID[t.id] = t));

  const BAND_POINTS = [0, 0, 1, 3, 6, 10, 15];
  const HAND_LIMIT = 10;
  const DIV_BONUS = 3;
  const MERCHANT_BONUS = 2;

  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  function fa(n) {
    return String(n).replace(/[0-9]/g, (d) => FA_DIGITS[d]);
  }

  function makeRng(seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function emit(st, type, pid, text, extra) {
    const ev = Object.assign({ type, pid, text }, extra || {});
    st.events.push(ev);
    st.history.push(ev);
    if (st.history.length > 80) st.history.shift();
  }
  const pname = (st, pid) => st.players[pid].name;

  /* ---------- ساخت بازی ---------- */
  function newGame(opts) {
    const seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 4294967296);
    const rng = makeRng(seed);
    const n = opts.players.length;
    const tribeIds = shuffle(TRIBES.map((t) => t.id), rng).slice(0, 6);

    const tiers = [
      [4, 4, 5, 5, 5, 6],
      [6, 6, 7, 7, 8, 8],
      [8, 9, 10, 10, 11, 12],
    ].map((t) => shuffle(t.slice(), rng));
    const regions = REGIONS.map((r, i) =>
      Object.assign({}, r, { tokens: [tiers[0][i], tiers[1][i], tiers[2][i]] })
    );

    const allCards = [];
    tribeIds.forEach((tid) => {
      if (tid === 'shadow') {
        for (let k = 0; k < 12; k++) allCards.push({ id: 'shadow-' + k, tribe: 'shadow', color: null });
      } else {
        for (let c = 0; c < 6; c++)
          for (let k = 0; k < 2; k++) allCards.push({ id: tid + '-' + c + '-' + k, tribe: tid, color: c });
      }
    });

    const st = {
      rng,
      seed,
      n,
      players: opts.players.map((p, i) => ({ id: i, name: p.name, human: !!p.human, hand: [], score: 0 })),
      tribeIds,
      regions,
      markers: REGIONS.map(() => Array(n).fill(0)),
      allCards,
      age: 0,
      maxAge: n >= 4 ? 3 : 2,
      events: [],
      history: [],
      phase: 'turn',
      current: 0,
      turnNo: 0,
    };
    startAge(st, Math.floor(rng() * n));
    return st;
  }

  function startAge(st, first) {
    st.age++;
    st.dragonsSeen = 0;
    st.ageOver = false;
    st.scored = false;
    st.bands = [];
    st.guard = st.players.map(() => []);
    st.divToken = null;
    st.pending = null;
    st.summary = null;
    st.phase = 'turn';

    const cards = shuffle(st.allCards.slice(), st.rng);
    st.players.forEach((p) => {
      p.hand = [cards.pop()];
    });
    const market = [];
    for (let i = 0; i < 5; i++) market.push(cards.pop());
    const dragons = [0, 1, 2].map((i) => ({ id: 'dragon-' + i, dragon: true }));
    const half = Math.floor(cards.length / 2);
    const bottom = shuffle(cards.slice(0, half).concat(dragons), st.rng);
    st.deck = bottom.concat(cards.slice(half));
    st.market = market;
    st.current = first;
    emit(st, 'age', null, 'دوره‌ی ' + fa(st.age) + ' آغاز شد. ' + pname(st, first) + ' شروع می‌کند.');
    skipIfStuck(st);
  }

  function startNextAge(st) {
    if (st.phase !== 'ageSummary') return;
    let first = 0;
    st.players.forEach((p) => {
      if (p.score < st.players[first].score) first = p.id;
    });
    startAge(st, first);
  }

  /* ---------- کارت کشیدن ---------- */
  function drawTop(st) {
    while (st.deck.length) {
      const c = st.deck.pop();
      if (c.dragon) {
        st.dragonsSeen++;
        emit(st, 'dragon', null, '🐉 اژدها! (' + fa(st.dragonsSeen) + ' از ۳)', { n: st.dragonsSeen });
        if (st.dragonsSeen >= 3) {
          st.ageOver = true;
          return null;
        }
        continue;
      }
      return c;
    }
    st.ageOver = true;
    return null;
  }
  function refillMarket(st, idx) {
    if (st.ageOver) {
      st.market[idx] = null;
      return;
    }
    st.market[idx] = drawTop(st);
  }

  /* ---------- تحلیل گروه ---------- */
  function markerCount(st, rid, pid) {
    const arr = st.markers[rid];
    return st.n === 2 ? arr[0] + arr[1] : arr[pid];
  }

  function analyzeBand(st, pid, cardIds, leaderId) {
    const hand = st.players[pid].hand;
    if (!cardIds || !cardIds.length) return { ok: false, reason: 'کارتی انتخاب نشده.' };
    const cards = [];
    const seen = new Set();
    for (const id of cardIds) {
      if (seen.has(id)) return { ok: false, reason: 'کارت تکراری.' };
      seen.add(id);
      const c = hand.find((x) => x.id === id);
      if (!c) return { ok: false, reason: 'کارت در دست تو نیست.' };
      cards.push(c);
    }
    const real = cards.filter((c) => c.tribe !== 'shadow');
    if (!real.length) return { ok: false, reason: 'گروه باید دست‌کم یک کارت غیر سایه داشته باشد.' };
    const sameTribe = real.every((c) => c.tribe === real[0].tribe);
    const sameColor = real.every((c) => c.color === real[0].color);
    if (!sameTribe && !sameColor) return { ok: false, reason: 'کارت‌های گروه باید هم‌قبیله یا هم‌رنگ باشند.' };
    let leader = null;
    if (leaderId != null) {
      leader = cards.find((c) => c.id === leaderId);
      if (!leader || leader.tribe === 'shadow') return { ok: false, reason: 'سرگروه نامعتبر است.' };
    } else leader = real[0];
    const size = cards.length;
    const tribe = leader.tribe;
    const scoreSize = real.length + (tribe === 'smith' ? 1 : 0);
    let regionOptions = [];
    if (tribe === 'peri') {
      for (let r = 0; r < 6; r++) if (size > markerCount(st, r, pid)) regionOptions.push(r);
    } else if (size > markerCount(st, leader.color, pid)) regionOptions = [leader.color];
    return { ok: true, cards, leader, leaderId: leader.id, tribe, size, scoreSize, regionOptions, sameTribe, sameColor };
  }

  /* ---------- اقدام‌ها ---------- */
  function guard(st, pid, phase) {
    if (st.phase !== phase) return { ok: false, reason: 'اکنون ممکن نیست.' };
    if (phase === 'turn' && st.current !== pid) return { ok: false, reason: 'نوبت تو نیست.' };
    if (st.pending && st.pending.pid !== pid) return { ok: false, reason: 'نوبت تو نیست.' };
    return null;
  }

  function recruit(st, pid, src) {
    const g = guard(st, pid, 'turn');
    if (g) return g;
    const p = st.players[pid];
    if (p.hand.length >= HAND_LIMIT) return { ok: false, reason: 'دستت پر است (حداکثر ۱۰ کارت).' };
    let card = null;
    if (src === 'deck') {
      card = drawTop(st);
      if (card) {
        p.hand.push(card);
        emit(st, 'recruit', pid, pname(st, pid) + ' یک کارت از بسته برداشت.', { from: 'deck' });
      }
    } else {
      card = st.market[src];
      if (!card) return { ok: false, reason: 'کارتی آنجا نیست.' };
      p.hand.push(card);
      emit(st, 'recruit', pid, pname(st, pid) + ' کارت «' + TRIBE_BY_ID[card.tribe].name + '» را برداشت.', { from: 'market', card });
      refillMarket(st, src);
    }
    endTurn(st);
    return { ok: true, card };
  }

  function playBand(st, pid, cardIds, leaderId, regionChoice) {
    const g = guard(st, pid, 'turn');
    if (g) return g;
    const a = analyzeBand(st, pid, cardIds, leaderId);
    if (!a.ok) return a;
    const p = st.players[pid];
    const set = new Set(cardIds);
    p.hand = p.hand.filter((c) => !set.has(c.id));
    const band = { pid, cards: a.cards, leaderId: a.leaderId, tribe: a.tribe, size: a.size, scoreSize: a.scoreSize, region: null };
    st.bands.push(band);

    let region = null;
    if (a.regionOptions.length) {
      region = a.regionOptions.includes(regionChoice) ? regionChoice : a.regionOptions[0];
      st.markers[region][pid]++;
      band.region = region;
    }
    const T = TRIBE_BY_ID[a.tribe];
    let text = pname(st, pid) + ' گروهی ' + fa(a.size) + ' نفره با سرگروه «' + T.name + '» بست';
    text += region != null ? ' و در ' + st.regions[region].name + ' پرچم زد.' : ' (پرچمی نزد).';
    emit(st, 'band', pid, text, { band, region });

    switch (a.tribe) {
      case 'div':
        if (!st.divToken || a.size > st.divToken.size) {
          st.divToken = { pid, size: a.size };
          emit(st, 'ability', pid, '👹 ' + pname(st, pid) + ' نشان دیو را گرفت.');
        }
        break;
      case 'guard':
        st.guard[pid].push(a.size);
        break;
      case 'merchant':
        p.score += MERCHANT_BONUS;
        emit(st, 'ability', pid, '💰 ' + pname(st, pid) + ' ' + fa(MERCHANT_BONUS) + ' امتیاز گرفت.');
        break;
      case 'bard': {
        const c = drawTop(st);
        if (c) {
          p.hand.push(c);
          emit(st, 'ability', pid, '🎻 ' + pname(st, pid) + ' یک کارت از بسته کشید.');
        }
        break;
      }
      case 'nomad':
        band.keepAll = true;
        break;
    }

    if (st.ageOver) {
      finishAge(st);
      return { ok: true, band };
    }
    if (a.tribe === 'seer' && st.market.some(Boolean)) {
      st.phase = 'seer';
      st.pending = { type: 'seer', pid, band };
      return { ok: true, band, pending: st.pending };
    }
    beginDiscard(st, pid, band);
    return { ok: true, band, pending: st.pending };
  }

  function beginDiscard(st, pid, band) {
    const keep = band.keepAll ? Infinity : band.size;
    if (st.players[pid].hand.length <= keep) {
      st.pending = null;
      endTurn(st);
    } else {
      st.phase = 'discard';
      st.pending = { type: 'discard', pid, keep, band };
    }
  }

  function resolveSeer(st, pid, idx) {
    const g = guard(st, pid, 'seer');
    if (g) return g;
    const band = st.pending.band;
    st.phase = 'turn';
    if (idx != null) {
      const card = st.market[idx];
      if (!card) {
        st.phase = 'seer';
        return { ok: false, reason: 'کارتی آنجا نیست.' };
      }
      st.players[pid].hand.push(card);
      emit(st, 'ability', pid, '🔮 ' + pname(st, pid) + ' کارت «' + TRIBE_BY_ID[card.tribe].name + '» را رایگان برداشت.');
      refillMarket(st, idx);
    }
    st.pending = null;
    if (st.ageOver) {
      finishAge(st);
      return { ok: true };
    }
    beginDiscard(st, pid, band);
    return { ok: true, pending: st.pending };
  }

  function resolveDiscard(st, pid, keepIds) {
    const g = guard(st, pid, 'discard');
    if (g) return g;
    const p = st.players[pid];
    const keep = st.pending.keep;
    const ids = new Set(keepIds);
    const kept = p.hand.filter((c) => ids.has(c.id));
    if (kept.length !== Math.min(keep, p.hand.length) || ids.size !== kept.length)
      return { ok: false, reason: 'باید دقیقاً ' + fa(keep) + ' کارت نگه داری.' };
    const dropped = p.hand.length - kept.length;
    p.hand = kept;
    if (dropped) emit(st, 'discard', pid, pname(st, pid) + ' ' + fa(dropped) + ' کارت دور ریخت.');
    st.pending = null;
    st.phase = 'turn';
    endTurn(st);
    return { ok: true };
  }

  function hasAction(st, pid) {
    const h = st.players[pid].hand;
    return h.length < HAND_LIMIT || h.some((c) => c.tribe !== 'shadow');
  }

  function endTurn(st) {
    st.phase = 'turn';
    if (st.ageOver) {
      finishAge(st);
      return;
    }
    st.current = (st.current + 1) % st.n;
    st.turnNo++;
    skipIfStuck(st);
  }
  function skipIfStuck(st) {
    for (let i = 0; i < st.n; i++) {
      if (hasAction(st, st.current)) return;
      emit(st, 'pass', st.current, pname(st, st.current) + ' نمی‌تواند بازی کند و رد می‌شود.');
      st.current = (st.current + 1) % st.n;
    }
    st.ageOver = true;
    finishAge(st);
  }

  /* ---------- امتیازدهی ---------- */
  function guardTotal(st, pid) {
    return (st.guard[pid] || []).reduce((a, b) => a + b, 0);
  }
  function guardMax(st, pid) {
    return Math.max(0, ...(st.guard[pid] || []));
  }

  // نتیجه‌ی یک دیار برای دوره‌ی ageNum؛ counts می‌تواند برای پیش‌بینی جایگزین شود.
  function rankRegion(st, rid, ageNum, counts) {
    counts = counts || st.markers[rid];
    const entries = [];
    for (let p = 0; p < st.n; p++)
      if (counts[p] > 0) entries.push({ pid: p, markers: counts[p], g: guardTotal(st, p), gm: guardMax(st, p) });
    entries.sort((a, b) => b.markers - a.markers || b.g - a.g || b.gm - a.gm);
    const tokens = st.regions[rid].tokens;
    const val = (pos) => {
      const idx = ageNum - 1 - pos;
      return pos < 3 && idx >= 0 ? tokens[idx] : 0;
    };
    const same = (a, b) => a.markers === b.markers && a.g === b.g && a.gm === b.gm;
    const out = [];
    let i = 0;
    while (i < entries.length) {
      let j = i;
      while (j + 1 < entries.length && same(entries[j + 1], entries[i])) j++;
      let total = 0;
      for (let k = i; k <= j; k++) total += val(k);
      const share = Math.floor(total / (j - i + 1));
      for (let k = i; k <= j; k++)
        out.push({ pid: entries[k].pid, markers: entries[k].markers, pts: share, tied: j > i, pos: i });
      i = j + 1;
    }
    return out;
  }

  function finishAge(st) {
    if (st.scored) return;
    st.scored = true;
    st.pending = null;
    const before = st.players.map((p) => p.score);
    const sum = { age: st.age, regions: [], bands: [], div: null, before, after: null };
    st.regions.forEach((r) => {
      const ranks = rankRegion(st, r.id, st.age);
      ranks.forEach((x) => (st.players[x.pid].score += x.pts));
      sum.regions.push({ id: r.id, ranks });
    });
    const bandTotals = Array(st.n).fill(0);
    st.bands.forEach((b) => {
      const pts = BAND_POINTS[Math.min(6, b.scoreSize)];
      bandTotals[b.pid] += pts;
      st.players[b.pid].score += pts;
    });
    sum.bands = bandTotals;
    if (st.divToken) {
      st.players[st.divToken.pid].score += DIV_BONUS;
      sum.div = { pid: st.divToken.pid, pts: DIV_BONUS };
    }
    sum.after = st.players.map((p) => p.score);
    st.summary = sum;
    emit(st, 'ageEnd', null, 'دوره‌ی ' + fa(st.age) + ' به پایان رسید.');
    if (st.age >= st.maxAge) {
      st.phase = 'gameOver';
      const totalMarkers = (pid) => st.markers.reduce((a, row) => a + row[pid], 0);
      let best = null;
      st.players.forEach((p) => {
        const key = [p.score, totalMarkers(p.id)];
        if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1]))
          best = { key, winners: [p.id] };
        else if (key[0] === best.key[0] && key[1] === best.key[1]) best.winners.push(p.id);
      });
      st.winners = best.winners;
    } else st.phase = 'ageSummary';
  }

  /* ---------- فهرست گروه‌های ممکن (برای هوش مصنوعی و راهنمای رابط) ---------- */
  function legalBands(st, pid) {
    const hand = st.players[pid].hand;
    const n = hand.length;
    const out = [];
    for (let mask = 1; mask < 1 << n; mask++) {
      const cards = [];
      for (let i = 0; i < n; i++) if (mask & (1 << i)) cards.push(hand[i]);
      const real = cards.filter((c) => c.tribe !== 'shadow');
      if (!real.length) continue;
      const sameTribe = real.every((c) => c.tribe === real[0].tribe);
      const sameColor = real.every((c) => c.color === real[0].color);
      if (!sameTribe && !sameColor) continue;
      const ids = cards.map((c) => c.id);
      const seenKey = new Set();
      for (const c of real) {
        const key = c.tribe + ':' + c.color;
        if (seenKey.has(key)) continue;
        seenKey.add(key);
        const a = analyzeBand(st, pid, ids, c.id);
        if (a.ok) out.push({ ids, a });
      }
    }
    return out;
  }

  return {
    REGIONS, TRIBES, TRIBE_BY_ID, BAND_POINTS, HAND_LIMIT, DIV_BONUS, MERCHANT_BONUS,
    fa, makeRng, shuffle,
    newGame, startNextAge, recruit, playBand, resolveSeer, resolveDiscard,
    analyzeBand, legalBands, rankRegion, markerCount, hasAction, guardTotal,
  };
});
