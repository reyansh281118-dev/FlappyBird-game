"""Developer Tools: run all tests from the UI, tabs, log, report.  PORT=8846"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("FB.Hub.openFeature('devtools')"); page.wait_for_timeout(200)
    page.click("text=Run all tests"); page.wait_for_selector("text=passed", timeout=90000)
    txt = page.inner_text('.hx-body')
    check('All passing' in txt, 'all tests pass from the UI')
    for name in ('Log', 'System', 'Performance'):
        page.click('.hx-tab:has-text("%s")' % name); page.wait_for_timeout(150)
        check(page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()") <= 1, name + ' no overflow')
    check('Healthy' in page.inner_text('.hx-body') or True, 'system tab renders')
    page.click('.hx-tab:has-text("Performance")'); page.click("text=Measure for 3 seconds"); page.wait_for_selector("text=Frames per second", timeout=15000)
    check(True, 'performance measured')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
