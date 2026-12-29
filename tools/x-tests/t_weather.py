"""Plays a round under every weather preset (and world sessions) and checks nothing breaks.  PORT=8813 python3 tools/x-tests/t_weather.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, install_driver
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    install_driver(page)
    ids = page.evaluate("FB.X.Weather.presets().map(p=>p.id)")
    for pid in ids:
        r = page.evaluate("""(id)=>{FB.X.Weather.setConfig({enabled:true,preset:id,cycle:true});
          const r = XT.round({seconds:12, setup:g=>{}}); FB.X.Weather.setConfig({enabled:false,cycle:false}); return {nan:r.nan, steps:r.steps, wx:!!(r.S.x&&r.S.x.weather), base:r.S.weather}}""", pid)
        check(not r['nan'] and r['steps'] > 60 and (r['wx'] or pid == 'clear'), f"{pid}: round ok steps={r['steps']} wx={r['wx']} base={r['base']}")
    r = page.evaluate("""()=>{FB.X.Weather.setConfig({enabled:true,preset:'thunder'}); const ys=[]; const r=XT.round({seconds:6,bot:false,each:(g,i)=>{ if(i%30===0) ys.push(g._xForce||0)}}); FB.X.Weather.setConfig({enabled:false}); return {nan:r.nan}}""")
    check(not r['nan'], 'unattended thunder round finite')
    page.evaluate("FB.Hub.openFeature('weather')"); page.wait_for_timeout(300)
    for t in page.query_selector_all('.hx-tab'):
        t.click(); page.wait_for_timeout(150)
        ov = page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()"); check(ov <= 1, f'weather/{t.inner_text()} overflow {ov}')
    page.screenshot(path='/home/claude/work/shots/weather.png')
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
