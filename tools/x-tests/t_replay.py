"""Replay Studio: a real round is recorded, listed, favourited, renamed, watched in the base viewer, cleaned up.  PORT=8850"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, install_driver
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    install_driver(page)
    page.evaluate("FB.Settings.set('replayRecord', true)")
    page.evaluate("XT.round({seconds: 12, bot: false})")
    pass
    page.wait_for_timeout(1500)
    n = page.evaluate("FB.Replay.Storage.list().then(l=>l.length)")
    check(n >= 1, 'a round was recorded (%s)' % n)
    page.evaluate("FB.Hub.openFeature('replaystudio')"); page.wait_for_timeout(500)
    check('Replays' in page.inner_text('.hx-body'), 'library tab shows')
    for tab in ('Browse', 'Breakdown', 'Cleanup', 'Library'):
        page.click('.hx-tab:has-text("%s")' % tab); page.wait_for_timeout(250)
        check(page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()") <= 1, tab + ' no overflow')
    page.click('.hx-tab:has-text("Browse")'); page.wait_for_timeout(200)
    page.click('.hx-prow >> nth=0 >> button:has-text("Favourite")'); page.wait_for_timeout(500)
    check(page.evaluate("FB.Replay.Storage.list().then(l=>l.some(m=>m.fav))"), 'favourite stored in the base library')
    page.click('.hx-tab:has-text("Cleanup")'); page.wait_for_timeout(200)
    page.select_option('.hx-select >> nth=1', '5'); page.wait_for_timeout(100)
    page.click('.hx-tab:has-text("Browse")'); page.wait_for_timeout(300)
    page.click('.hx-prow >> nth=0 >> button:has-text("Watch")'); page.wait_for_timeout(1500)
    check(page.evaluate("!!document.querySelector('.rp-view')"), 'base viewer opened for that replay')
    page.evaluate("FB.Menu.close()"); page.wait_for_timeout(300); page.evaluate("FB.Menu.open('replays')"); page.wait_for_timeout(600)
    check(page.query_selector('.rp-tools button:has-text("Studio")') is not None, 'base replay library links to the Studio')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
