"""EXTRAS dashboard from the real home screen: button, cards, search, filters, favourites, recents, every feature opens and Back works.  PORT=8851"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app() as (page, errors):
    page.evaluate("FB.Menu.close&&FB.Menu.close()")
    chip = page.query_selector('.hx-extras-chip'); check(chip is not None, 'EXTRAS button is on the home screen')
    chip.click(); page.wait_for_timeout(400)
    cards = page.query_selector_all('.hx-fcard'); n = len(cards); check(n >= 19, '%d feature cards' % n)
    check(page.evaluate("[...document.querySelectorAll('.hx-fcard')].every(c=>c.querySelector('svg')&&c.querySelector('.hx-fdesc').textContent.length>10&&c.querySelector('.hx-fmeta').textContent.includes('Ready'))"), 'every card has icon, description, availability')
    check(page.evaluate("(()=>{const b=document.querySelector('.hx-body');const s=getComputedStyle(b).overflowY;return (s==='auto'||s==='scroll')&&b.scrollHeight>b.clientHeight})()"), 'dashboard scrolls on a phone')
    page.fill('.hx-search-in', 'weather'); page.wait_for_timeout(200)
    check(page.evaluate("[...document.querySelectorAll('.hx-fcard strong')].some(e=>e.textContent.includes('Weather'))"), 'search finds Weather Laboratory')
    page.fill('.hx-search-in', 'zzzqq'); page.wait_for_timeout(200)
    check('No feature matches' in page.inner_text('.hx-body'), 'empty search message')
    page.fill('.hx-search-in', ''); page.wait_for_timeout(200)
    cats = [c.inner_text() for c in page.query_selector_all('.hx-chip')]; print(cats)
    check(len(cats) >= 5, 'category chips: %d' % len(cats))
    page.click('.hx-chip:has-text("Play")'); page.wait_for_timeout(200)
    check(page.evaluate("document.querySelectorAll('.hx-fcard').length") < n, 'category filter narrows')
    page.click('.hx-chip:has-text("All")'); page.wait_for_timeout(200)
    page.click('.hx-fcard >> nth=0 >> .hx-star'); page.wait_for_timeout(200)
    check(len(page.evaluate("FB.X.Hub.state().favorites")) == 1, 'favourite saved')
    ids = page.evaluate("FB.X.Registry.list().map(f=>f.id)")
    for fid in ids:
        page.evaluate("(id)=>{const f=FB.X.Registry.get(id);[...document.querySelectorAll('.hx-fcard')].find(c=>c.querySelector('strong').textContent===f.title).querySelector('.hx-fopen').click()}", fid); page.wait_for_timeout(250)
        opened = page.evaluate("!!document.querySelector('.hx-back')") and page.evaluate("document.querySelector('.hx-title,.hx-head')?.textContent||''")
        page.click('.hx-back >> nth=-1'); page.wait_for_timeout(200)
        check(page.query_selector('.hx-search-in') is not None, 'back from %s returns to the dashboard' % fid)
    check(len(page.evaluate("FB.X.Hub.state().recents")) == 6, 'recents capped at 6')
    page.click('.hx-back >> nth=-1'); page.wait_for_timeout(300)
    check(page.query_selector('.hx-search-in') is None, 'back from the dashboard returns to the game')
    check(not errors, 'no console errors %s' % errors)
print('PASSED' if not fails else 'FAILED %s' % fails)
sys.exit(1 if fails else 0)
