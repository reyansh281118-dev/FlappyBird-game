"""Bird Collection: grid, equip, favourite, compare, same skin setting as the base game.  PORT=8849"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("FB.Hub.openFeature('birds')"); page.wait_for_timeout(300)
    n = page.evaluate("document.querySelectorAll('.hx-bcard').length"); check(n == 27, 'grid shows all %d birds' % n)
    check(page.evaluate("document.querySelectorAll('.hx-bcard canvas').length") == 27, 'every bird has a picture')
    page.click('.hx-bcard >> nth=1 >> .hx-star'); page.wait_for_timeout(100)
    check(page.evaluate("FB.X.Birds.favourites().join()") == '1', 'favourite saved')
    page.click('.hx-bcard >> nth=1 >> .hx-bopen'); page.wait_for_timeout(200)
    page.click('.hx-modal button:has-text("Equip")'); page.wait_for_timeout(200)
    check(page.evaluate("FB.Settings.values.skin") == 1, 'equip writes the base skin setting')
    page.fill('.hx-input', 'owl'); page.wait_for_timeout(100)
    check(page.evaluate("document.querySelectorAll('.hx-bcard').length") == 1, 'search narrows to one')
    page.fill('.hx-input', 'zzzz'); page.wait_for_timeout(100)
    check('No birds match' in page.inner_text('.hx-body'), 'empty search message')
    for tab in ('Compare', 'Today'):
        page.click('.hx-tab:has-text("%s")' % tab); page.wait_for_timeout(200)
        check(page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()") <= 1, tab + ' no overflow')
    page.evaluate("FB.Menu.close&&0"); 
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
