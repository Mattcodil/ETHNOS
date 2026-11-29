import asyncio
from playwright.async_api import async_playwright
URL='file:///home/claude/six-realms/dist/index.html'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for name,(w,h) in {'small':(360,640),'desk':(1280,800)}.items():
            ctx=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=1.5)
            pg=await ctx.new_page(); errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto(URL); await pg.click('[data-act=start]')
            await pg.wait_for_function("()=>window.__six.G.current===0&&!window.__six.G.pending",timeout=15000)
            # چند نوبت کارت‌برداری برای پر شدن دست
            for _ in range(5):
                await pg.click('.market [data-idx="0"]'); await pg.click('[data-act=recruit]')
                await pg.wait_for_function("()=>window.__six.G.current===0&&!window.__six.G.pending",timeout=20000)
            await pg.screenshot(path=f'/home/claude/six-realms/test/shot_{name}.png')
            ov=await pg.evaluate("()=>{const g=document.querySelector('.game').getBoundingClientRect();return [g.height,innerHeight,document.querySelector('.bar').getBoundingClientRect().bottom]}")
            print(name,ov,errs)
            await ctx.close()
        await b.close()
asyncio.run(main())
