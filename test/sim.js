// شبیه‌سازی ربات‌علیه‌ربات برای یافتن خطا و سنجش تعادل
const E = require('../src/engine.js');
const AI = require('../src/ai.js');

function runGame(seed, n, levels) {
  const st = E.newGame({ seed, players: Array.from({ length: n }, (_, i) => ({ name: 'B' + i, human: false })) });
  let guardCount = 0;
  while (st.phase !== 'gameOver') {
    if (++guardCount > 5000) throw new Error('بازی تمام نمی‌شود، seed=' + seed);
    if (st.phase === 'ageSummary') { E.startNextAge(st); continue; }
    if (st.pending) { AI.resolvePending(st); continue; }
    if (st.phase !== 'turn') throw new Error('فاز نامعتبر ' + st.phase);
    AI.playTurn(st, st.current, levels[st.current]);
  }
  return st;
}

const N_GAMES = +process.argv[2] || 200;
const stats = { turns: 0, bands: 0, ages: 0 };
const winsBySeat = {};
const scores = [];
const bySize = {};
const tribeBands = {};
for (const n of [2, 3, 4]) {
  const wins = Array(n).fill(0);
  let tot = 0, sc = 0, bandsN = 0, markers = 0;
  for (let g = 0; g < N_GAMES; g++) {
    const st = runGame(1000 + g * 7 + n, n, Array(n).fill(2));
    tot += st.turnNo;
    st.winners.forEach((w) => (wins[w] += 1 / st.winners.length));
    st.players.forEach((p) => (sc += p.score));
    sc = sc;
    markers += st.markers.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0);
  }
  console.log(`${n} بازیکن: میانگین نوبت=${(tot / N_GAMES).toFixed(0)} میانگین امتیاز=${(sc / N_GAMES / n).toFixed(1)} میانگین پرچم=${(markers / N_GAMES).toFixed(1)} برد هر صندلی=${wins.map((w) => (w / N_GAMES * 100).toFixed(0) + '%').join(' ')}`);
}

// سطح سخت در برابر آسان
{
  const wins = [0, 0, 0];
  const G = Math.min(N_GAMES, 150);
  for (let g = 0; g < G; g++) {
    // صندلی‌ها را بچرخانیم تا اثر نوبت حذف شود
    const lv = [[2, 0, 0], [0, 2, 0], [0, 0, 2]][g % 3];
    const st = runGame(5000 + g, 3, lv);
    const hardSeat = lv.indexOf(2);
    st.winners.forEach((w) => { if (w === hardSeat) wins[0] += 1 / st.winners.length; else wins[1] += 1 / st.winners.length; });
  }
  console.log(`سخت در برابر دو آسان (۳ نفره): سهم برد سخت=${(wins[0] / G * 100).toFixed(0)}% (شانس ۳۳٪)`);
}
console.log('بدون خطا.');
