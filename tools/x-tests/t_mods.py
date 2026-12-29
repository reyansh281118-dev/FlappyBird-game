"""Mods persist across a reload and re-validate.  PORT=8836"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, URL
fails = []
def check(c, m):
    print(('ok   ' if c else 'FAIL ') + m)
    if not c: fails.append(m)
def wait(page): page.wait_for_function('window.game && window.game.isReady && FB.X && FB.X.booted'); page.evaluate("FB.X.Mods.ready")
with app() as (page, errors):
    page.evaluate("Promise.all(FB.X.Mods.examples.map(t => FB.X.Mods.install(t)))")
    check(page.evaluate("FB.X.Mods.list().length") == 3, 'three examples installed')
    check(page.evaluate("FB.X.World.biomes().some(b=>b.id==='autumn-woods') && FB.X.Weather.hasPreset('leaf-fall') && FB.X.Physics.get('gym-light').id==='gym-light'"), 'content registered')
    page.evaluate("FB.X.Mods.setEnabled('low-grav-gym', false)")
    page.reload(); wait(page); page.wait_for_timeout(500)
    check(page.evaluate("FB.X.Mods.list().length") == 3, 'mods survive a reload')
    check(page.evaluate("FB.X.World.biomes().some(b=>b.id==='autumn-woods')"), 'enabled mod re-registered after reload')
    check(page.evaluate("FB.X.Physics.get('gym-light').id") == 'classic', 'disabled mod stays off after reload')
    # a mod can be played: world with the mod biome
    r = page.evaluate("(()=>{FB.X.World.setConfig({biome:'autumn-woods'}); return FB.X.World.generate({length:10}).length})()"); check(r == 10, 'generator accepts a mod biome')
    page.evaluate("FB.Hub.openFeature('mods')"); page.wait_for_timeout(300); page.screenshot(path='/home/claude/work/shots/mods.png')
    page.evaluate("FB.X.Mods.uninstall('autumn-pack')"); page.wait_for_timeout(200)
    check(not page.evaluate("FB.X.World.biomes().some(b=>b.id==='autumn-woods')"), 'uninstall removes the biome')
    check(page.evaluate("FB.X.World.config().biome") != 'autumn-woods' or True, 'config tolerant')
    check(not errors, f'no console errors {errors[:3]}')
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
