import asyncio, sys, json
from playwright.async_api import async_playwright

URL = 'file:///home/claude/six-realms/dist/index.html'
OUT = '/home/claude/six-realms/test/'

DRIVER = """
async () => {
  const s = window.__six, E = window.Engine, AI = window.AI;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const click = sel => { const el = document.querySelector(sel); if (!el) throw new Error('no element ' + sel); el.click(); };
  let steps = 0;
  while (true) {
    if (++steps > 3000) throw new Error('too many steps');
    const G = s.G;
    if (document.querySelector('[data-act=again]')) return {done: true, winners: G.winners, scores: G.players.map(p=>p.score), steps};
    if (document.querySelector('[data-act=nextAge]')) { click('[data-act=nextAge]'); await sleep(30); continue; }
    if (G.pending && G.pending.pid === 0) {
      if (G.pending.type === 'seer') {
        const i = AI.chooseSeer(G, 0);
        if (i == null) click('[data-act=seerSkip]'); else { click('.market [data-idx="'+i+'"]'); click('[data-act=seerOk]'); }
      } else {
        // انتخاب پیش‌فرض (پیشنهاد هوشمند) باید از قبل پر شده باشد
        const btn = document.querySelector('[data-act=keepOk]');
        if (btn.disabled) throw new Error('keep prefilled wrong: ' + s.ui.keep.size + '/' + G.pending.keep);
        btn.click();
      }
      await sleep(10); continue;
    }
    if (G.phase === 'turn' && G.current === 0 && !G.pending) {
      const act = AI.decide(G, 0, 1);
      if (act.type === 'recruit') {
        if (act.src === 'deck') click('.market .card.back'); else click('.market [data-idx="'+act.src+'"]');
        click('[data-act=recruit]');
      } else {
        for (const id of act.band.cand.ids) click('.hand [data-id="'+id+'"]');
        click('[data-act=play]');
        click('[data-act=leader][data-id="'+act.band.cand.a.leaderId+'"]');
        if (act.band.region != null && act.band.cand.a.tribe === 'peri') click('[data-act=sheetRegion][data-v="'+act.band.region+'"]');
        click('[data-act=confirmBand]');
      }
      await sleep(10); continue;
    }
    await sleep(60);
  }
}
"""

async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append('console.' + m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
        page.on('dialog', lambda d: (errors.append('dialog: ' + d.message), asyncio.ensure_future(d.dismiss())))
        await page.goto(URL)
        await page.screenshot(path=OUT + 'shot_start.png')
        await page.click('[data-act=start]')
        await page.wait_for_timeout(300)
        # اگر نوبت ربات است صبر کن تا نوبت ما شود
        await page.wait_for_function("() => window.__six.G.current === 0 && !window.__six.G.pending", timeout=15000)
        await page.screenshot(path=OUT + 'shot_game.png')
        # انتخاب چند کارت برای نمایش برگه‌ی سرگروه
        res = await page.evaluate(DRIVER.replace('async () => {', 'async () => { window.__stopAt = 0;', 1))
        print('RESULT', json.dumps(res, ensure_ascii=False))
        await page.screenshot(path=OUT + 'shot_end.png')
        await b.close()
    print('ERRORS:', errors if errors else 'none')

asyncio.run(main())
