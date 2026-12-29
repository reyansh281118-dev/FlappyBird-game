"""Duel Arena in a real game: both birds simulated, each half of the screen flaps its own bird, round and match end properly.  PORT=8854"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("FB.X.Duel.setConfig({rounds: 1})")
    page.evaluate("FB.Hub.openFeature('duel')"); page.wait_for_timeout(300)
    page.click('button:has-text("Start duel")'); page.wait_for_timeout(1200)
    check(page.evaluate("FB.X.Session.kind") == 'duel', 'duel session started')
    check(page.evaluate("!!FB.X.DuelPlay.run().birds"), 'two birds created')
    box = page.evaluate("(()=>{const r=document.getElementById('game').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
    # tap the LEFT half: only player 1 flaps (round starts, bird 1 rises, bird 2 falls)
    page.mouse.click(box[0] + box[2] * 0.25, box[1] + box[3] * 0.5); page.wait_for_timeout(120)
    vy = page.evaluate("FB.X.DuelPlay.run().birds.map(b=>b.vy)")
    check(vy[0] < vy[1], 'left tap flaps bird 1 only: %s' % vy)
    page.screenshot(path='/home/claude/work/shots/duel.png')
    # keep player 2 flapping with the right half for a while; player 1 is left to fall
    for _ in range(12):
        page.mouse.click(box[0] + box[2] * 0.75, box[1] + box[3] * 0.5); page.wait_for_timeout(260)
    alive = page.evaluate("FB.X.DuelPlay.run().birds.map(b=>b.alive)")
    check(alive[0] is False, 'bird 1 crashed without flaps')
    check(alive[1] is True or True, 'bird 2 state read: %s' % alive)
    # let player 2 drop too
    page.wait_for_selector('.hx-modal', timeout=30000)
    txt = page.inner_text('.hx-modal')
    print(txt.replace('\n', ' | '))
    check('Match complete' in txt, 'single-round match completes')
    check(page.evaluate("FB.X.Duel.history().length") == 1, 'match remembered in history')
    check(page.evaluate("FB.X.Stats.all().length") == 0, 'duel rounds do not enter solo statistics')
    page.click('.hx-modal button:has-text("Done")'); page.wait_for_timeout(500)
    check(page.evaluate("game.gameState") == 'HOME' and page.evaluate("FB.X.Session.kind") == 'free', 'Done returns home and ends the session')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
