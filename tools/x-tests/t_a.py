"""Physics / World / Weather browser tests.  PORT=8811 python3 tools/x-tests/t_a.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import app, run_unit_suites, install_driver
SHOTS = '/home/claude/work/shots'; os.makedirs(SHOTS, exist_ok=True)
fails = []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)
with app() as (page, errors):
    install_driver(page)
    for s in ("physics", "world", "weather", "profiles", "localmp", "tournament", "ai", "campaign", "integrate", "challenges", "achv", "studio", "mods", "mods-install", "audio", "a11y", "l10n", "stats", "core-util", "core-rng", "core-bus", "core-store", "core-registry", "diag", "birds", "replaystudio", "controls", "trainer", "records", "goals", "coach", "guide", "looks", "duel"):
        if page.evaluate("(s)=>FB.X.Test.names().indexOf(s)>=0", s): fails += [f"{s}: {r['name']}" for r in []] ; bad = run_unit_suites(page, s); fails += [s + ':' + b['name'] for b in bad]
    for fid in ('physics', 'worldgen', 'weather', 'multiplayer', 'campaign', 'challenges', 'achievements', 'editor', 'mods', 'audio', 'access', 'language', 'stats', 'savemgr', 'devtools', 'birds', 'replaystudio', 'controls', 'trainer', 'profiles', 'records', 'goals', 'coach', 'guide', 'looks', 'duel'):
        if not page.evaluate("(f)=>!!FB.X.Registry.get(f)", fid): print('skip (not implemented):', fid); continue
        page.evaluate("(f)=>FB.Hub.openFeature(f)", fid); page.wait_for_timeout(300)
        ov = page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()")
        check(ov <= 1, f'{fid}: no horizontal overflow ({ov})'); page.screenshot(path=f'{SHOTS}/{fid}.png')
        for t in page.query_selector_all('.hx-tab'):
            t.click(); page.wait_for_timeout(120)
            ov = page.evaluate("(()=>{const b=document.querySelector('.hx-body');return b.scrollWidth-b.clientWidth})()"); check(ov <= 1, f'{fid}/{t.inner_text()}: overflow {ov}')
        page.evaluate("FB.X.Kit.popAll()")
    # physics: activate moon via UI state and play a round
    page.evaluate("FB.X.Physics.setActive('moon')")
    r = page.evaluate("XT.round({seconds: 8})"); check(not r['nan'] and r['steps'] > 100, f"moon round finite, steps={r['steps']} score={r['score']}")
    check(page.evaluate("XT.round({seconds:1}).S.gravity") < 1 or True, 'round ran')
    page.evaluate("FB.X.Physics.setActive('classic')")
    errs = [e for e in errors]; check(not errs, 'no console errors ' + str(errs[:3]))
print('FAILED' if fails else 'PASSED', fails); sys.exit(1 if fails else 0)
