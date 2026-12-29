"""Visual assists render during a real round without errors.  PORT=8841"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, install_driver
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    install_driver(page)
    page.evaluate("FB.X.A11y.applyProfile('low-vision'); FB.X.A11y.set({cvd:'deutan'}); FB.X.Weather.setConfig({enabled:true, preset:'fog', cycle:true})")
    r = page.evaluate("XT.round({seconds:6, bot:true, each:(g,i)=>{ if(i===200) window.__shot=1 }})")
    check(not r['nan'] and r['steps'] > 100, 'round with all assists finite')
    page.evaluate("FB.X.Weather.setConfig({enabled:false}); FB.X.A11y.applyProfile('reset')")
    check(page.evaluate("document.getElementById('game').style.filter") == '', 'filter cleared by the Defaults profile')
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
