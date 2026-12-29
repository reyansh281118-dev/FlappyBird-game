"""Every Extras screen in Hindi and in the pseudo-language: no horizontal overflow.  PORT=8844"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    if not c: fails.append(m); print('FAIL ' + m)
OV = "(()=>{const b=document.querySelector('.hx-body');return b?b.scrollWidth-b.clientWidth:0})()"
with app() as (page, errors):
    ids = page.evaluate("FB.X.Registry.list().map(f=>f.id)")
    for mode in ('hi', 'pseudo'):
        if mode == 'hi': page.evaluate("FB.I18n.set('hi')")
        else: page.evaluate("FB.I18n.set('en'); FB.X.L10n.setPseudo(true)")
        n = 0
        for fid in ids:
            page.evaluate("(f)=>FB.Hub.openFeature(f)", fid); page.wait_for_timeout(120)
            check(page.evaluate(OV) <= 1, f'{mode}/{fid}: overflow {page.evaluate(OV)}'); n += 1
            for t in page.query_selector_all('.hx-tab'):
                t.click(); page.wait_for_timeout(60); check(page.evaluate(OV) <= 1, f'{mode}/{fid}/{t.inner_text()}: overflow {page.evaluate(OV)}')
            page.evaluate("FB.X.Kit.popAll()")
        print(mode, 'screens checked:', n)
        if mode == 'hi':
            page.evaluate("FB.Hub.open()"); page.wait_for_timeout(300); page.screenshot(path='/home/claude/work/shots/hub_hi.png'); page.evaluate("FB.X.Kit.popAll()")
    page.evaluate("FB.X.L10n.setPseudo(false); FB.I18n.set('en')")
    check(not errors, f'console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails[:10]); sys.exit(1 if fails else 0)
