"""Level Studio: generate, edit by dragging, test play, import/export.  PORT=8833"""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
with app(touch=False) as (page, errors):
    page.evaluate("FB.Hub.openFeature('editor')"); page.wait_for_timeout(300)
    page.click('.hx-tab:has-text("Generate")'); page.click('text=Create level'); page.wait_for_timeout(300)
    check(page.evaluate("FB.Levels.draft().pipes.length") == 24, 'generated level became the draft')
    check(page.inner_text('.hx-tab.on') == 'Editor', 'jumped to the editor tab')
    before = page.evaluate("FB.Levels.draft().pipes.slice()")
    box = page.locator('canvas.hx-lvl').bounding_box()
    page.mouse.move(box['x'] + box['width'] * 0.5, box['y'] + 10); page.mouse.down(); page.mouse.move(box['x'] + box['width'] * 0.55, box['y'] + box['height'] - 10, steps=5); page.mouse.up(); page.wait_for_timeout(200)
    after = page.evaluate("FB.Levels.draft().pipes")
    check(before != after, 'dragging changed the draft')
    check(all(0 <= v <= 35 for v in after), 'values stay in range')
    page.click('text=Undo'); page.wait_for_timeout(150)
    check(page.evaluate("FB.Levels.draft().pipes") == before, 'undo restores the previous draft')
    page.click('text=Test play'); page.wait_for_timeout(500)
    check(page.evaluate("!!FB.Levels.active() && FB.Levels.active().test"), 'test play started')
    page.evaluate("FB.X.goHome(); FB.Hub.openFeature('editor')"); page.wait_for_timeout(300)
    page.wait_for_timeout(300); print('open:', page.evaluate("[FB.X.Kit.depth(), document.querySelectorAll('.hx-tab').length, FB.Levels.active()&&1]")); page.screenshot(path='/home/claude/work/shots/studio_dbg.png')
    page.click('.hx-tab:has-text("Files")'); page.fill('textarea', json.dumps({'type':'fb-level','name':'Imp','pipes':[10,12,14,16,18]})); page.click('text=Import pasted text'); page.wait_for_timeout(400)
    check(page.evaluate("FB.Levels.list().some(l=>l.name==='Imp')"), 'imported level is in My Levels')
    n0 = page.evaluate("FB.Levels.list().length"); page.click('.hx-tab:has-text("Files")'); page.fill('textarea', '{"type":"fb-level","pipes":"x"}'); page.click('text=Import pasted text'); page.wait_for_timeout(200)
    check(page.evaluate("FB.Levels.list().length") == n0, 'bad file imported nothing')
    page.screenshot(path='/home/claude/work/shots/studio.png')
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
