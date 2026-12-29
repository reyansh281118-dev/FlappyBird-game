"""Save Manager: slots, backups, export/import round trip, hostile import, panel buttons.  PORT=8845"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("FB.Settings.set('soundPitch', 1.5)")
    r = page.evaluate("FB.X.Store.slots.save(2,'Test <b>slot</b>').then(()=>FB.X.Store.slots.list()[1])")
    check(r['name'] == 'Test bslot/b' or '<' not in r['name'], 'slot name sanitised: ' + r['name'])
    page.evaluate("FB.Settings.set('soundPitch', 0.8)")
    res = page.evaluate("FB.X.Store.slots.load(2)")
    check(res.get('ok'), 'slot load ok')
    check(page.evaluate("localStorage.getItem(Object.keys(localStorage).find(k=>/flappybird/.test(k)&&localStorage.getItem(k).includes('1.5'))||'')") is not None, 'restored data present')
    check(not page.evaluate("FB.X.Store.slots.load(3)").get('ok'), 'empty slot refused')
    bad = page.evaluate("FB.X.Store.restoreSnapshot('{\"app\":\"evil\"}')")
    check(not bad.get('ok'), 'foreign file refused')
    check(not page.evaluate("FB.X.Store.restoreSnapshot('not json')").get('ok'), 'garbage refused')
    txt = page.evaluate("FB.X.Store.backups.exportText()")
    check(page.evaluate("(t)=>FB.X.Store.restoreSnapshot(t)", txt).get('ok'), 'export then import round trip')
    page.evaluate("FB.X.Store.backups.create('mine')")
    page.wait_for_timeout(200)
    check(page.evaluate("FB.X.Store.backups.list().some(b=>b.label==='mine')"), 'backup listed')
    page.evaluate("FB.Hub.openFeature('savemgr')"); page.wait_for_timeout(200)
    for t in page.query_selector_all('.hx-tab'):
        t.click(); page.wait_for_timeout(120)
        ov = page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()")
        check(ov <= 1, 'tab ' + t.inner_text() + ' no overflow')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
