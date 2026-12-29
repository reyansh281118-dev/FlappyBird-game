"""Profile Center: add, switch, rename, compare, remove.  PORT=8853"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("FB.Hub.openFeature('profiles')"); page.wait_for_timeout(300)
    check(page.evaluate("document.querySelectorAll('.hx-prow').length") == 1, 'one default player')
    page.click('button:has-text("Add a player")'); page.wait_for_timeout(200)
    page.fill('.hx-modal input', 'Asha'); page.click('.hx-modal button:has-text("OK")'); page.wait_for_timeout(300)
    check(page.evaluate("FB.X.Profiles.list().map(p=>p.name)") == ['Player 1', 'Asha'], 'player added')
    page.click('.hx-prow >> nth=1 >> button:has-text("Use")'); page.wait_for_timeout(200)
    check(page.evaluate("FB.X.Profiles.active().name") == 'Asha', 'switched active player')
    page.evaluate("FB.X.Profiles.record('p2', 12, 30, false); FB.X.Profiles.record('p1', 5, 10, false)")
    page.click('.hx-tab:has-text("Compare")'); page.wait_for_timeout(250)
    check('Asha' in page.inner_text('.hx-body') and 'Ranking' in page.inner_text('.hx-body'), 'compare tab ranks players')
    check(page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()") <= 1, 'compare no overflow')
    page.click('.hx-tab:has-text("Players")'); page.wait_for_timeout(200)
    page.click('.hx-prow >> nth=1 >> button:has-text("Details")'); page.wait_for_timeout(250)
    page.click('.hx-modal button:has-text("Rename")'); page.wait_for_timeout(250)
    page.fill('.hx-modal input', 'Asha K'); page.click('.hx-modal button:has-text("OK")'); page.wait_for_timeout(300)
    check(page.evaluate("FB.X.Profiles.get('p2').name") == 'Asha K', 'renamed')
    page.click('.hx-prow >> nth=1 >> button:has-text("Details")'); page.wait_for_timeout(250)
    page.click('.hx-modal button:has-text("Remove")'); page.wait_for_timeout(250)
    page.click('.hx-modal button:has-text("Remove")'); page.wait_for_timeout(300)
    check(page.evaluate("FB.X.Profiles.list().length") == 1, 'removed')
    check(page.evaluate("FB.X.Profiles.active().id") == 'p1', 'active falls back to the remaining player')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
