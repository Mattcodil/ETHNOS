/* شش دیار — رابط کاربری */
(function () {
  'use strict';
  const E = window.Engine, AI = window.AI;
  const fa = E.fa;
  const PCOL = ['#ffd166', '#7dd3fc', '#f9a8d4', '#bef264'];
  const BOTS = ['رستم', 'تهمینه', 'آرش'];
  const LEVELS = ['آسان', 'متوسط', 'سخت'];
  const INK = { 2: '#1b1b1b' }; // رنگ نوشته روی دیار زرد

  let G = null;
  const cfg = { opp: 2, level: 1 };
  const ui = { sel: new Set(), mkt: null, deck: false, keep: new Set(), sheet: null, modal: null, busy: false, pulse: null, last: {}, prevHand: null };
  const $app = document.getElementById('app');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- کمکی‌ها ---------- */
  const me = () => G.players[0];
  const myTurn = () => G && G.phase === 'turn' && G.current === 0 && !G.pending;
  const tribeOrder = () => G.tribeIds;
  function sortedHand() {
    const ord = tribeOrder();
    return me().hand.slice().sort((a, b) => ord.indexOf(a.tribe) - ord.indexOf(b.tribe) || (a.color ?? 9) - (b.color ?? 9));
  }

  function cardHTML(c, o) {
    o = o || {};
    if (!c) return '<div class="card empty ' + (o.mini ? 'mini' : '') + '"></div>';
    const T = E.TRIBE_BY_ID[c.tribe];
    const R = c.color == null ? null : E.REGIONS[c.color];
    const col = R ? R.color : '#7b8190';
    const ink = R && INK[R.id] ? INK[R.id] : '#fff';
    const cls = ['card', o.mini ? 'mini' : '', o.sel ? 'sel' : '', o.dim ? 'dim' : '', o.isNew ? 'new' : ''].join(' ');
    return (
      '<div class="' + cls + '" data-act="' + (o.act || '') + '" data-id="' + c.id + '"' +
      (o.idx != null ? ' data-idx="' + o.idx + '"' : '') +
      ' style="--c:' + col + '"><div class="strip" style="color:' + ink + '">' + (R ? R.glyph : '✦') +
      '</div><div class="ico">' + T.icon + '</div><div class="nm">' + T.name + '</div></div>'
    );
  }

  /* ---------- نمایش ---------- */
  function render() {
    if (!G) return renderStart();
    const handEl = document.querySelector('.hand');
    const scroll = handEl ? handEl.scrollLeft : 0;
    $app.innerHTML = gameHTML() + (ui.modal ? modalHTML() : '') + (ui.sheet ? sheetHTML() : '');
    const h = document.querySelector('.hand');
    if (h) h.scrollLeft = scroll;
    ui.pulse = null;
    ui.prevHand = new Set(me().hand.map((c) => c.id));
  }

  function renderStart() {
    $app.innerHTML =
      '<div class="start"><div class="hero"><div class="logo">🏔️</div><h1>شش دیار</h1>' +
      '<div class="sub">نبرد قبایل برای فرمانروایی بر شش سرزمین</div>' +
      '<div class="opt"><div class="t">تعداد حریف‌ها</div><div class="chips">' +
      [1, 2, 3].map((n) => '<button class="chip ' + (cfg.opp === n ? 'on' : '') + '" data-act="opp" data-v="' + n + '">' + fa(n) + ' ربات</button>').join('') +
      '</div></div>' +
      '<div class="opt"><div class="t">سطح هوش ربات‌ها</div><div class="chips">' +
      LEVELS.map((l, i) => '<button class="chip ' + (cfg.level === i ? 'on' : '') + '" data-act="level" data-v="' + i + '">' + l + '</button>').join('') +
      '</div></div>' +
      '<button class="btn primary" data-act="start">شروع بازی</button>' +
      '<div class="note">نمونه‌ی اولیه — بازی چهارنفره ۳ دوره، دو و سه‌نفره ۲ دوره دارد.</div>' +
      '</div></div>' + (ui.modal ? modalHTML() : '');
  }

  function gameHTML() {
    const dragons = [0, 1, 2].map((i) => '<i class="' + (i < G.dragonsSeen ? 'on' : '') + '"></i>').join('');
    const pl = G.players
      .map((p) => {
        const mk = G.markers.reduce((a, row) => a + row[p.id], 0);
        const last = ui.last[p.id] ? '<span title="آخرین گروه"><bdi>' + ui.last[p.id] + '</bdi></span>' : '';
        return (
          '<div class="pl ' + (G.current === p.id && G.phase !== 'gameOver' ? 'cur' : '') + '" style="--pc:' + PCOL[p.id] + '">' +
          '<div class="r1"><span class="dot"></span><b>' + p.name + '</b><span class="sc">' + fa(p.score) + '</span></div>' +
          '<div class="r2"><span>🃏' + fa(p.hand.length) + '</span><span>🚩' + fa(mk) + '</span>' + (p.id ? last : '') + '</div></div>'
        );
      })
      .join('');
    const tribes = '<div class="tribes" data-act="tribes">قبایل این بازی: ' +
      G.tribeIds.map((t) => '<span class="i">' + E.TRIBE_BY_ID[t].icon + '</span>').join('') + ' ⓘ</div>';

    return (
      '<div class="game">' +
      '<div class="top"><div class="ttl">شش دیار</div><div class="age">دوره ' + fa(G.age) + ' از ' + fa(G.maxAge) + '</div>' +
      '<div class="dragons">🐉 ' + dragons + '</div><button class="ib" data-act="rules">؟</button></div>' +
      '<div class="players">' + pl + '</div>' + tribes +
      '<div class="board">' + G.regions.map(regionHTML).join('') + '</div>' +
      marketHTML() +
      '<div class="log" data-act="history">' + (G.history.length ? G.history[G.history.length - 1].text : '') + '</div>' +
      handHTML() + barHTML() + '</div>'
    );
  }

  function regionHTML(r) {
    const rank = E.rankRegion(G, r.id, G.age);
    const lead = rank.length ? rank[0].pid : -1;
    const tied = rank.length > 1 && rank[1].markers === rank[0].markers && rank[1].g === rank[0].g ? rank[0].markers : -1;
    const toks = r.tokens
      .map((v, i) => '<i class="' + (i === G.age - 1 ? 'first' : i < G.age - 1 ? 'next' : 'off') + '">' + fa(v) + '</i>')
      .join('');
    const mks = G.players
      .filter((p) => G.markers[r.id][p.id] > 0)
      .map((p) => '<span class="mk ' + (p.id === lead && tied < 0 ? 'lead' : '') + '" style="--pc:' + PCOL[p.id] + '">' + fa(G.markers[r.id][p.id]) + '</span>')
      .join('');
    const cls = ['region', ui.pulse === r.id ? 'pulse' : '', ui.sheet && ui.sheet.pickRegion && ui.sheet.regionOptions.includes(r.id) ? 'target' : ''].join(' ');
    return (
      '<div class="' + cls + '" style="--c:' + r.color + '"><div class="rh ' + (INK[r.id] ? 'dark' : '') + '"><span>' + r.glyph + '</span>' + r.name + '</div>' +
      '<div class="tok">' + toks + '</div><div class="mks">' + (mks || '<span class="none">—</span>') + '</div></div>'
    );
  }

  function marketHTML() {
    const seer = G.phase === 'seer' && G.pending && G.pending.pid === 0;
    const can = (myTurn() && me().hand.length < E.HAND_LIMIT) || seer;
    const cards = G.market
      .map((c, i) => cardHTML(c, { mini: true, idx: i, act: can && c ? (seer ? 'seerMkt' : 'market') : '', sel: ui.mkt === i, dim: !can && !!c }))
      .join('');
    const deck =
      '<div class="card back mini ' + (ui.deck ? 'sel' : '') + '" data-act="' + (myTurn() && me().hand.length < E.HAND_LIMIT ? 'deck' : '') + '">' +
      '<div class="big">🂠</div><small>بسته</small><small>' + fa(G.deck.length) + '</small></div>';
    return '<div class="market"><div class="lbl">کارت‌های رو</div><div class="row">' + cards + deck + '</div></div>';
  }

  function handHTML() {
    const discard = G.phase === 'discard' && G.pending && G.pending.pid === 0;
    const hand = sortedHand();
    if (!hand.length) return '<div class="hand"><div class="empty-msg">دستت خالی است</div></div>';
    const html = hand
      .map((c) =>
        cardHTML(c, {
          act: discard ? 'keep' : myTurn() ? 'hand' : '',
          sel: discard ? ui.keep.has(c.id) : ui.sel.has(c.id),
          dim: discard && !ui.keep.has(c.id),
          isNew: ui.prevHand && !ui.prevHand.has(c.id),
        })
      )
      .join('');
    return '<div class="hand ' + (hand.length > 6 ? 'tight' : '') + '">' + html + '</div>';
  }

  function barHTML() {
    if (G.phase === 'ageSummary' || G.phase === 'gameOver') return '<div class="bar"><div class="hint">پایان دوره…</div></div>';
    if (G.pending && G.pending.pid === 0) {
      if (G.pending.type === 'seer')
        return '<div class="bar"><div class="hint ok">🔮 یک کارت رایگان از کارت‌های رو بردار.</div>' +
          (ui.mkt != null ? '<button class="btn primary" data-act="seerOk">بردار</button>' : '') +
          '<button class="btn ghost" data-act="seerSkip">نمی‌خواهم</button></div>';
      const k = Math.min(G.pending.keep, me().hand.length);
      return '<div class="bar"><div class="hint">فقط ' + fa(k) + ' کارت را نگه دار (انتخاب‌شده‌ها): ' + fa(ui.keep.size) + ' از ' + fa(k) + '</div>' +
        '<button class="btn primary" data-act="keepOk" ' + (ui.keep.size === k ? '' : 'disabled') + '>تأیید</button></div>';
    }
    if (!myTurn()) {
      return '<div class="bar"><div class="hint wait">نوبت ' + G.players[G.current].name + '</div></div>';
    }
    const full = me().hand.length >= E.HAND_LIMIT;
    if (ui.sel.size) {
      const a = E.analyzeBand(G, 0, [...ui.sel], null);
      if (a.ok)
        return '<div class="bar"><div class="hint ok">گروه ' + fa(a.size) + ' نفره — ' + (a.sameTribe ? 'هم‌قبیله' : 'هم‌رنگ') + '</div>' +
          '<button class="btn ghost" data-act="clear">لغو</button><button class="btn primary" data-act="play">ببند گروه</button></div>';
      return '<div class="bar"><div class="hint bad">' + a.reason + '</div><button class="btn ghost" data-act="clear">لغو</button></div>';
    }
    if (ui.mkt != null)
      return '<div class="bar"><div class="hint">این کارت را برمی‌داری؟</div><button class="btn ghost" data-act="clear">لغو</button><button class="btn primary" data-act="recruit">بردار</button></div>';
    if (ui.deck)
      return '<div class="bar"><div class="hint">یک کارت ناشناخته از بسته؛ شاید اژدها بیاید!</div><button class="btn ghost" data-act="clear">لغو</button><button class="btn primary" data-act="recruit">بکش</button></div>';
    return '<div class="bar"><div class="hint">' + (full ? 'دستت پر است؛ باید گروه ببندی.' : 'نوبت توست: یک کارت بردار، یا چند کارت هم‌قبیله/هم‌رنگ را برای بستن گروه انتخاب کن.') + '</div></div>';
  }

  /* ---------- برگه‌ی انتخاب سرگروه ---------- */
  function sheetHTML() {
    const s = ui.sheet;
    const a = E.analyzeBand(G, 0, s.ids, s.leaderId);
    const hand = me().hand;
    const cards = s.ids.map((id) => hand.find((c) => c.id === id));
    const row = cards
      .map((c) => cardHTML(c, { act: c.tribe === 'shadow' ? '' : 'leader', sel: c.id === s.leaderId, dim: c.tribe === 'shadow' }))
      .join('');
    const T = E.TRIBE_BY_ID[a.tribe];
    let pv = '<b>' + T.icon + ' ' + T.name + ':</b> ' + T.desc + '<br>';
    if (a.tribe === 'peri') {
      s.pickRegion = true;
      s.regionOptions = a.regionOptions;
      if (a.regionOptions.length) {
        if (!a.regionOptions.includes(s.region)) s.region = a.regionOptions[0];
        pv += 'پرچم کجا بزنی؟';
      } else pv += 'اندازه‌ی گروه برای پرچم‌گذاری کافی نیست.';
    } else {
      s.pickRegion = false;
      const R = E.REGIONS[a.leader.color];
      s.region = a.regionOptions.length ? a.regionOptions[0] : null;
      pv += a.regionOptions.length
        ? '🚩 یک پرچم در <b>' + R.glyph + ' ' + R.name + '</b> می‌زنی.'
        : '🚩 پرچم نمی‌زنی: برای ' + R.name + ' باید گروهی بزرگ‌تر از ' + fa(E.markerCount(G, a.leader.color, 0)) + ' نفر ببندی.';
    }
    const pts = E.BAND_POINTS[Math.min(6, a.scoreSize)];
    pv += '<br>⭐ امتیاز اندازه‌ی گروه در پایان دوره: <b>' + fa(pts) + '</b>';
    const rem = hand.length - a.size;
    const keep = a.tribe === 'nomad' ? rem : Math.min(rem, a.size);
    if (rem - keep > 0) pv += '<br>🗑️ بعد از این، ' + fa(rem - keep) + ' کارت از دستت باید دور ریخته شود.';
    const regionChips =
      a.tribe === 'peri' && a.regionOptions.length
        ? '<div class="chips">' + a.regionOptions.map((r) => '<button class="chip ' + (s.region === r ? 'on' : '') + '" data-act="sheetRegion" data-v="' + r + '">' + E.REGIONS[r].glyph + ' ' + E.REGIONS[r].name + '</button>').join('') + '</div>'
        : '';
    return (
      '<div class="ov" data-act="cancelSheet"><div class="sheet" data-stop="1"><h2>سرگروه را انتخاب کن</h2>' +
      '<p>رنگِ سرگروه، دیارِ پرچم را تعیین می‌کند و قدرتِ قبیله‌ی او فعال می‌شود.</p>' +
      '<div class="cards-row">' + row + '</div><div class="pv">' + pv + '</div>' + regionChips +
      '<div class="btns"><button class="btn ghost" data-act="cancelSheet">برگشت</button><button class="btn primary" data-act="confirmBand">تأیید و اجرا</button></div></div></div>'
    );
  }

  /* ---------- پنجره‌ها ---------- */
  function modalHTML() {
    const m = ui.modal;
    let body = '';
    if (m.type === 'rules') {
      body =
        '<h2>راهنمای بازی</h2>' +
        '<p>هدف: در پایان آخرین دوره بیشترین امتیاز را داشته باشی. بازی چهارنفره ۳ دوره و دو یا سه‌نفره ۲ دوره دارد.</p>' +
        '<h3>نوبت تو — یکی از این دو کار</h3><ul>' +
        '<li><b>برداشتن کارت:</b> یک کارت از ردیف «کارت‌های رو» یا از روی بسته (ناشناخته). دستت حداکثر ۱۰ کارت می‌گیرد.</li>' +
        '<li><b>بستن گروه:</b> چند کارت <b>هم‌قبیله</b> یا <b>هم‌رنگ</b> بازی کن (سایه‌ها جوکرند). یکی را سرگروه کن.</li></ul>' +
        '<h3>وقتی گروه می‌بندی</h3><ul>' +
        '<li>اگر اندازه‌ی گروه <b>بیشتر</b> از تعداد پرچم‌هایت در دیارِ هم‌رنگ سرگروه باشد، یک پرچم در آن دیار می‌زنی. (در بازی دو‌نفره، پرچم‌های هر دو نفر حساب می‌شود.)</li>' +
        '<li>قدرت قبیله‌ی سرگروه فعال می‌شود (فقط سرگروه).</li>' +
        '<li>سپس فقط به اندازه‌ی تعداد کارت‌های گروه می‌توانی کارت در دست نگه داری؛ بقیه دور ریخته می‌شود.</li></ul>' +
        '<h3>پایان دوره</h3><ul>' +
        '<li>وقتی <b>سومین اژدها</b> از بسته بیرون بیاید، دوره بلافاصله تمام می‌شود.</li>' +
        '<li>هر دیار: بیشترین پرچم، نشانِ بزرگ‌تر را می‌برد. دوره‌ی ۱ فقط نفر اول؛ دوره‌ی ۲ نفر اول و دوم؛ دوره‌ی ۳ تا نفر سوم. (در تساوی، امتیازها تقسیم می‌شود.)</li>' +
        '<li>امتیاز اندازه‌ی گروه‌ها: ۱ نفر ←۰، ۲←۱، ۳←۳، ۴←۶، ۵←۱۰، ۶ و بیشتر ←۱۵.</li>' +
        '<li>پرچم‌ها تا آخر بازی روی نقشه می‌مانند؛ کارت‌ها دوباره بُر می‌خورند.</li></ul>' +
        '<div class="btns"><button class="btn primary" data-act="closeModal">بستن</button></div>';
    } else if (m.type === 'tribes') {
      body =
        '<h2>قبایل این بازی</h2><p>هر قبیله ۱۲ کارت دارد. فقط قدرتِ سرگروه فعال می‌شود.</p>' +
        G.tribeIds.map((id) => {
          const T = E.TRIBE_BY_ID[id];
          return '<div class="tr"><div class="i">' + T.icon + '</div><div><b>' + T.name + '</b><br><span style="font-size:13px;color:#cdd5ea">' + T.desc + '</span></div></div>';
        }).join('') +
        '<div class="btns"><button class="btn primary" data-act="closeModal">بستن</button></div>';
    } else if (m.type === 'history') {
      body = '<h2>رویدادها</h2><div class="hist">' + G.history.slice().reverse().map((e) => '<div>' + e.text + '</div>').join('') + '</div>' +
        '<div class="btns"><button class="btn primary" data-act="closeModal">بستن</button></div>';
    } else if (m.type === 'summary') {
      body = summaryHTML();
    }
    return '<div class="ov" data-act="' + (m.type === 'summary' ? '' : 'closeModal') + '"><div class="sheet" data-stop="1">' + body + '</div></div>';
  }

  function summaryHTML() {
    const s = G.summary;
    const head = '<tr><th></th>' + G.players.map((p) => '<th style="color:' + PCOL[p.id] + '">' + p.name + '</th>').join('') + '</tr>';
    const rows = s.regions
      .map((r) => {
        const R = G.regions[r.id];
        const cells = G.players
          .map((p) => {
            const x = r.ranks.find((q) => q.pid === p.id);
            return '<td>' + (x ? (x.pts ? '<b><bdi>+' + fa(x.pts) + '</bdi></b>' : '۰') + ' <small style="color:var(--dim)"><bdi>' + fa(x.markers) + '🚩</bdi></small>' : '—') + '</td>';
          })
          .join('');
        return '<tr><td class="rn" style="color:' + R.color + '">' + R.glyph + ' ' + R.name + '</td>' + cells + '</tr>';
      })
      .join('');
    const bandRow = '<tr><td class="rn">⭐ اندازه‌ی گروه‌ها</td>' + s.bands.map((v) => '<td>' + (v ? '<bdi>+' + fa(v) + '</bdi>' : '۰') + '</td>').join('') + '</tr>';
    const divRow = s.div ? '<tr><td class="rn">👹 نشان دیو</td>' + G.players.map((p) => '<td>' + (p.id === s.div.pid ? '<bdi>+' + fa(s.div.pts) + '</bdi>' : '—') + '</td>').join('') + '</tr>' : '';
    const tot = '<tr class="tot"><td class="rn">جمع امتیاز</td>' + s.after.map((v, i) => '<td style="color:' + PCOL[i] + '">' + fa(v) + '</td>').join('') + '</tr>';
    const over = G.phase === 'gameOver';
    let title = 'پایان دوره‌ی ' + fa(s.age);
    let extra = '';
    if (over) {
      const names = G.winners.map((w) => G.players[w].name).join(' و ');
      const iWon = G.winners.includes(0);
      title = (iWon ? '🏆 پیروزی! ' : '') + (G.winners.length > 1 ? 'مساوی: ' : 'برنده: ') + names;
      extra = '<p>' + (iWon ? 'فرمانروای شش دیار شدی!' : 'این بار ' + names + ' فرمانروا شد. دوباره امتحان کن!') + '</p>';
    }
    return (
      '<h2 class="' + (over ? 'win' : '') + '">' + title + '</h2>' + extra +
      '<table class="sum">' + head + rows + bandRow + divRow + tot + '</table>' +
      '<div class="btns">' + (over
        ? '<button class="btn primary" data-act="again">بازی دوباره</button>'
        : '<button class="btn primary" data-act="nextAge">دوره‌ی بعد ←</button>') + '</div>'
    );
  }

  /* ---------- رویدادها و جریان بازی ---------- */
  function flushEvents() {
    G.events.forEach((e) => {
      if (e.type === 'band') {
        const T = E.TRIBE_BY_ID[e.band.tribe];
        ui.last[e.pid] = T.icon + fa(e.band.size);
        if (e.region != null) ui.pulse = e.region;
      }
      if (e.type === 'age') ui.last = {};
    });
    G.events.length = 0;
  }

  function clearSel() {
    ui.sel.clear();
    ui.mkt = null;
    ui.deck = false;
    ui.sheet = null;
  }

  function afterAction() {
    flushEvents();
    clearSel();
    if (G.phase === 'ageSummary' || G.phase === 'gameOver') {
      ui.modal = { type: 'summary' };
      render();
      return;
    }
    if (G.pending && G.pending.pid === 0) {
      if (G.pending.type === 'discard') ui.keep = new Set(AI.chooseKeep(G, 0, G.pending.keep));
      render();
      return;
    }
    render();
    if (!G.players[G.current].human) botLoop();
  }

  async function botLoop() {
    if (ui.busy) return;
    ui.busy = true;
    try {
      while (G && G.phase === 'turn' && !G.pending && !G.players[G.current].human) {
        await sleep(750);
        if (!G) return;
        AI.playTurn(G, G.current, cfg.level);
        while (G.pending && !G.players[G.pending.pid].human) AI.resolvePending(G);
        flushEvents();
        if (G.phase === 'ageSummary' || G.phase === 'gameOver') break;
        render();
      }
    } finally {
      ui.busy = false;
    }
    if (G && (G.phase === 'ageSummary' || G.phase === 'gameOver')) {
      ui.modal = { type: 'summary' };
    }
    render();
  }

  function startGame() {
    const players = [{ name: 'تو', human: true }];
    for (let i = 0; i < cfg.opp; i++) players.push({ name: BOTS[i], human: false });
    G = E.newGame({ players });
    ui.last = {};
    ui.modal = null;
    ui.prevHand = null;
    clearSel();
    flushEvents();
    render();
    if (!G.players[G.current].human) botLoop();
  }

  const H = {
    opp: (el) => { cfg.opp = +el.dataset.v; render(); },
    level: (el) => { cfg.level = +el.dataset.v; render(); },
    start: startGame,
    hand: (el) => {
      const id = el.dataset.id;
      ui.mkt = null; ui.deck = false;
      ui.sel.has(id) ? ui.sel.delete(id) : ui.sel.add(id);
      render();
    },
    market: (el) => {
      const i = +el.dataset.idx;
      ui.sel.clear(); ui.deck = false;
      ui.mkt = ui.mkt === i ? null : i;
      render();
    },
    deck: () => { ui.sel.clear(); ui.mkt = null; ui.deck = !ui.deck; render(); },
    clear: () => { clearSel(); render(); },
    recruit: () => {
      const src = ui.deck ? 'deck' : ui.mkt;
      if (src == null) return;
      const r = E.recruit(G, 0, src);
      if (!r.ok) { console.warn(r.reason); return; }
      afterAction();
    },
    play: () => {
      const ids = [...ui.sel];
      const a = E.analyzeBand(G, 0, ids, null);
      if (!a.ok) return;
      // سرگروه پیش‌فرض: اولین کارتی که پرچم‌گذاری ممکن می‌کند
      let leaderId = a.leaderId;
      for (const c of a.cards) {
        if (c.tribe === 'shadow') continue;
        const b = E.analyzeBand(G, 0, ids, c.id);
        if (b.regionOptions.length) { leaderId = c.id; break; }
      }
      ui.sheet = { ids, leaderId, region: null };
      render();
    },
    leader: (el) => { ui.sheet.leaderId = el.dataset.id; render(); },
    sheetRegion: (el) => { ui.sheet.region = +el.dataset.v; render(); },
    cancelSheet: () => { ui.sheet = null; render(); },
    confirmBand: () => {
      const s = ui.sheet;
      const r = E.playBand(G, 0, s.ids, s.leaderId, s.region);
      if (!r.ok) { console.warn(r.reason); return; }
      afterAction();
    },
    seerMkt: (el) => { const i = +el.dataset.idx; ui.mkt = ui.mkt === i ? null : i; render(); },
    seerOk: () => { if (ui.mkt == null) return; E.resolveSeer(G, 0, ui.mkt); afterAction(); },
    seerSkip: () => { E.resolveSeer(G, 0, null); afterAction(); },
    keep: (el) => {
      const id = el.dataset.id;
      const k = Math.min(G.pending.keep, me().hand.length);
      if (ui.keep.has(id)) ui.keep.delete(id);
      else if (ui.keep.size < k) ui.keep.add(id);
      render();
    },
    keepOk: () => {
      const r = E.resolveDiscard(G, 0, [...ui.keep]);
      if (!r.ok) { console.warn(r.reason); return; }
      afterAction();
    },
    rules: () => { ui.modal = { type: 'rules' }; render(); },
    tribes: () => { ui.modal = { type: 'tribes' }; render(); },
    history: () => { ui.modal = { type: 'history' }; render(); },
    closeModal: () => { ui.modal = null; render(); },
    nextAge: () => {
      ui.modal = null;
      E.startNextAge(G);
      ui.prevHand = null;
      flushEvents();
      render();
      if (!G.players[G.current].human) botLoop();
    },
    again: () => { G = null; ui.modal = null; render(); },
  };

  $app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (!act) return;
    // کلیک روی پس‌زمینه‌ی تیره بسته می‌شود، کلیک داخل برگه نه
    if (el.classList.contains('ov') && e.target !== el) return;
    if (H[act]) H[act](el);
  });

  window.__six = { get G() { return G; }, cfg, ui, H, render };
  render();
})();
