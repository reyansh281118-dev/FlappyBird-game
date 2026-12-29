"""Skill Trainer: start a drill from the panel, play it to the end, see the result and a stored medal.  PORT=8852"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, install_driver
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    install_driver(page)
    page.evaluate("FB.Hub.openFeature('trainer')"); page.wait_for_timeout(300)
    check(page.evaluate("document.querySelectorAll('.hx-prow').length") == 10, 'ten drills listed')
    for tab in ('Progress', 'Drills'):
        page.click('.hx-tab:has-text("%s")' % tab); page.wait_for_timeout(200)
        check(page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()") <= 1, tab + ' no overflow')
    page.click('.hx-prow >> nth=0 >> button:has-text("Start")'); page.wait_for_timeout(600)
    check(page.evaluate("!!FB.Levels.active() && FB.Levels.active().test"), 'drill started in test mode')
    check(page.evaluate("FB.X.Trainer.current && FB.X.Trainer.current.id") == 'warmup', 'trainer knows the drill')
    check(page.evaluate("FB.Levels.list().length") == 0, 'My Levels untouched')
    # the level rules ignore the autopilot, so end the round the way a crash would, after 9 pipes
    page.evaluate("(()=>{const g=window.game; g.gameState='PLAYING'; g.roundStartClock=g.clock-12; g.score=9; g.gameOver();})()")
    page.wait_for_timeout(1500)
    p = page.evaluate("FB.X.Trainer.progress('warmup')")
    print(p)
    check(p['attempts'] == 1, 'attempt recorded once')
    check(p['best'] == 9, 'pipes passed recorded: %s' % p['best'])
    check(page.query_selector('.hx-modal') is not None, 'result window shown')
    page.click('.hx-modal button:has-text("Done")'); page.wait_for_timeout(400)
    check(page.evaluate("game.gameState") == 'HOME', 'Done returns to the home screen')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
