"""Settings > Labs page: appears, mounts the Settings homes, buttons work, Extras opens above Settings.  PORT=8847"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("game.onOpenSettings()"); page.wait_for_timeout(500)
    check(page.query_selector('.st-tab:has-text("Labs")') is not None, 'Labs tab exists')
    page.click('.st-tab:has-text("Labs")'); page.wait_for_timeout(300)
    heads = page.evaluate("[...document.querySelectorAll('.st-page[data-page=labs] .hx-home-h h3')].map(e=>e.textContent)")
    print(heads)
    check(len(heads) >= 5, 'labs mounts %d features' % len(heads))
    check(page.evaluate("getComputedStyle(document.querySelector('.st-page[data-page=labs]')).display") != 'none', 'labs page visible')
    page.click('.st-tab:has-text("All")'); page.wait_for_timeout(200)
    check(page.evaluate("getComputedStyle(document.querySelector('.st-page[data-page=labs]')).display") == 'none', 'labs hidden in All view')
    page.click('.st-tab:has-text("Labs")'); page.wait_for_timeout(200)
    page.click('.st-page[data-page=labs] .hx-home-h button >> nth=0'); page.wait_for_timeout(400)
    vis = page.evaluate("(()=>{const e=document.querySelector('.hx-panel,.hx-body');if(!e)return false;const r=e.getBoundingClientRect();const t=document.elementFromPoint(r.left+r.width/2,r.top+40);return !!t&&!!t.closest('#hx-root')})()")
    check(vis, 'Extras opens above Settings')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
