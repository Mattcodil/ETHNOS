import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/six-realms/dist/index.html'
OUT = '/home/claude/six-realms/test/'

STEP = """
async (mode) => {
  const s = window.__six, AI = window.AI;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const click = sel => { const el = document.querySelector(sel); if (!el) throw new Error('no ' + sel); el.click(); };
  for (let n = 0; n < 4000; n++) {
    const G = s.G;
    if (mode === 'summary' && document.querySelector('[data-act=nextAge]')) return 'summary';
    if (mode === 'sheet' && G.age === 1 && G.turnNo > 25 && G.current === 0 && !G.pending && G.players[0].hand.length >= 3) {
      const cands = window.Engine.legalBands(G, 0).filter(c => c.ids.length >= 2);
      if (cands.length) {
        const c = cands[0];
        for (const id of c.ids) click('.hand [data-id="'+id+'"]');
        return 'selected';
      }
    }
    if (G.pending && G.pending.pid === 0) {
      if (G.pending.type === 'seer') { const i = AI.chooseSeer(G,0); if (i==null) click('[data-act=seerSkip]'); else { click('.market [data-idx="'+i+'"]'); click('[data-act=seerOk]'); } }
      else click('[data-act=keepOk]');
      await sleep(5); continue;
    }
    if (G.phase === 'turn' && G.current === 0 && !G.pending) {
      const act = AI.decide(G, 0, 1);
      if (act.type === 'recruit') { if (act.src === 'deck') click('.market .card.back'); else click('.market [data-idx="'+act.src+'"]'); click('[data-act=recruit]'); }
      else { for (const id of act.band.cand.ids) click('.hand [data-id="'+id+'"]'); click('[data-act=play]'); click('[data-act=leader][data-id="'+act.band.cand.a.leaderId+'"]'); click('[data-act=confirmBand]'); }
      await sleep(5); continue;
    }
    await sleep(40);
  }
}
"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(URL)
        await page.click('[data-act=start]')
        await page.wait_for_function("() => window.__six.G.current === 0 && !window.__six.G.pending", timeout=15000)
        r = await page.evaluate(STEP, 'sheet')
        print(r)
        await page.screenshot(path=OUT + 'shot_selected.png')
        await page.click('[data-act=play]')
        await page.wait_for_timeout(200)
        await page.screenshot(path=OUT + 'shot_sheet.png')
        await page.click('[data-act=cancelSheet] >> nth=1')
        await page.click('[data-act=clear]')
        r = await page.evaluate(STEP, 'summary')
        print(r)
        await page.wait_for_timeout(200)
        await page.screenshot(path=OUT + 'shot_summary.png')
        print('errors', errs)
        await b.close()
asyncio.run(main())
