"""AI Lab UI: run a tiny benchmark through the panel.  PORT=8821 python3 tools/x-tests/t_ai.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("FB.X.AI.setConfig({level:3, rounds:2, seconds:10}); FB.Hub.openFeature('ai')"); page.wait_for_timeout(300)
    for t in page.query_selector_all('.hx-tab'):
        t.click(); page.wait_for_timeout(150)
        ov = page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()"); check(ov <= 1, f'ai/{t.inner_text()} overflow {ov}')
        if t.inner_text() == 'Benchmark':
            page.click('text=Run benchmark'); page.wait_for_function("document.body.innerText.includes('Average score')", timeout=60000)
            check(True, 'benchmark finished and result shown'); page.screenshot(path='/home/claude/work/shots/ai.png')
    check(page.evaluate("FB.X.AI.config().history.length") == 1, 'result stored')
    check(page.evaluate("FB.Bot.on") == False, 'bot flag restored')
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
