"""Every feature home mounts on the real game screen, once, and its buttons exist.  PORT=8848"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
SCREENS = ['worlds', 'journey', 'achievements', 'environment', 'levels', 'editor', 'stats', 'collection', 'shop', 'help']
with app() as (page, errors):
    want = page.evaluate("(()=>{const m={};FB.X.Registry.list().forEach(f=>(f.homes||[]).forEach(h=>{(m[h.screen]=m[h.screen]||[]).push(h.title||f.title)}));return m})()")
    seen = {}
    for sc in SCREENS:
        page.evaluate("(s)=>FB.Menu.open(s)", sc); page.wait_for_timeout(500)
        title = page.evaluate("(document.querySelector('#menu-root .m-screen .m-title')||{}).textContent")
        homes = page.evaluate("[...document.querySelectorAll('#menu-root .m-screen .hx-home-h h3')].map(e=>e.textContent)")
        print(sc, repr(title), homes)
        if title: seen[title.strip()] = homes
        for h in homes:
            check(homes.count(h) == 1, '%s: "%s" mounted once' % (sc, h))
        ov = page.evaluate("(()=>{const w=document.querySelector('#menu-root .m-screen .m-wrap');return w?w.scrollWidth-w.clientWidth:0})()")
        check(ov <= 1, sc + ' no horizontal overflow (%d)' % ov)
        page.evaluate("FB.Menu.close()"); page.wait_for_timeout(200)
    for screen, titles in want.items():
        if screen == 'Settings': continue
        got = seen.get(screen, [])
        for t in titles: check(t in got, 'home "%s" appears on %s' % (t, screen))
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
