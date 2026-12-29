"""Campaign through the real game loop: play mission 1-1 with the bot, see the result modal, continue.  PORT=8824"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, install_driver
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    install_driver(page)
    page.evaluate("FB.X.Campaign.reset()")
    check(page.evaluate("FB.X.Campaign.play('1-2')") == False, 'locked mission refuses to start')
    check(page.evaluate("FB.X.Campaign.play('1-1')"), '1-1 starts')
    check(page.evaluate("FB.X.Session.kind") == 'campaign' and page.evaluate("FB.game ? 1 : 1"), 'session is campaign')
    r = page.evaluate("XT.round({seconds:25, bot:false, keep:true})"); page.wait_for_timeout(1300)
    check(not r['nan'], 'round finite')
    check(page.evaluate("FB.X.Campaign.progress()['1-1'].attempts") == 1, 'attempt recorded')
    check('Not yet' in page.inner_text('.hx-modal'), 'result modal shown')
    page.screenshot(path='/home/claude/work/shots/campaign_result.png')
    page.evaluate("FB.X.Kit.popAll(); FB.X.goHome(); FB.Hub.openFeature('campaign')"); page.wait_for_timeout(300)
    ov = page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()"); check(ov <= 1, f'campaign map overflow {ov}')
    page.screenshot(path='/home/claude/work/shots/campaign.png')
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
