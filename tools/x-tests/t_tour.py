"""Full 3-player knockout through the real game loop.  PORT=8819 python3 tools/x-tests/t_tour.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, install_driver
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
def click_last(page):
    page.wait_for_timeout(1300); page.evaluate("(()=>{const b=document.querySelectorAll('.hx-modal-btns .hx-btn');if(b.length)b[b.length-1].click()})()"); page.wait_for_timeout(250)
with app() as (page, errors):
    install_driver(page)
    page.evaluate("FB.X.Profiles.create('Bea'); FB.X.Profiles.create('Cy'); FB.X.Tournament.setConfig({players:['p1','p2','p3'], format:'knockout', bestOf:1})")
    check(page.evaluate("!!FB.X.Tournament.start()"), 'tournament created')
    guard = 0
    while not page.evaluate("FB.X.Tournament.current().done") and guard < 6:
        guard += 1
        check(page.evaluate("FB.X.Tournament.playNext()"), f'match {guard} started')
        for turn in range(2):
            r = page.evaluate("XT.round({seconds:20, bot:false, keep:true})"); check(not r['nan'], f'  turn {turn} finite'); click_last(page)
        page.wait_for_timeout(300)
    t = page.evaluate("FB.X.Tournament.current()")
    check(t['done'] and t['champion'], f"champion decided: {t['champion']}")
    check(page.evaluate("FB.X.Tournament.config().history.length") == 1, 'history stored')
    page.evaluate("FB.X.Kit.popAll(); FB.Hub.openFeature('tournament')"); page.wait_for_timeout(300)
    for tab in page.query_selector_all('.hx-tab'):
        tab.click(); page.wait_for_timeout(150)
        ov = page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()"); check(ov <= 1, f'tournament/{tab.inner_text()} overflow {ov}')
    page.screenshot(path='/home/claude/work/shots/tournament.png')
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
