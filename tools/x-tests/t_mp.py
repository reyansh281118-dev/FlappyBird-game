"""Hot-seat match end to end with a bot flying each turn.  PORT=8816 python3 tools/x-tests/t_mp.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, install_driver, run_unit_suites
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    install_driver(page)
    page.evaluate("FB.X.Profiles.create('Bea'); FB.X.LocalMP.setConfig({players:['p1','p2'], rounds:2})")
    page.evaluate("FB.X.LocalMP.start()")
    check(page.evaluate("FB.X.Session.kind") == 'mp', 'session is mp')
    seeds = []
    for turn in range(4):
        seeds.append(page.evaluate("FB.X.Session.cfg.seed"))
        r = page.evaluate("XT.round({seconds:20, bot:false, keep:true})")
        page.wait_for_timeout(1300)
        page.evaluate("document.querySelectorAll('.hx-modal-btns .hx-btn').length && document.querySelector('.hx-modal-btns .hx-btn:last-child').click()")
        page.wait_for_timeout(200)
        check(not r['nan'], f'turn {turn} finite')
    done = page.evaluate("FB.X.LocalMP.match && FB.X.LocalMP.match.done")
    print('seeds', seeds, 'done', done)
    check(done and page.evaluate("FB.X.LocalMP.config().history.length") >= 1, "match finished and history stored")
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
