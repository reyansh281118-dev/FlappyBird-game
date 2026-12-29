"""Feasibility: the Perfect bot must reach the first star of every mission under the mission's own rules, and the last star should be hard.
PORT=8823 python3 tools/x-tests/t_campaign_feas.py [mission-id ...]"""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from harness import app
JS = """async ([id, level, limit]) => {
  const X = FB.X, m = X.Campaign.mission(id), t0 = performance.now(); let value = 0, steps = 0, crashed = false;
  const run = X.AI.newRun({ level, seconds: limit, seed: 'feas', difficulty: m.mod.d, physics: 'classic', apply: X.Campaign.simApply(m) }, 0), g = run.g;
  const goal = m.stars[0], gl = m.stars[2];
  while (!run.done) { X.AI.slice(run, level, 25); await new Promise(r => setTimeout(r, 0)); const v = X.Campaign.metric(m, Object.assign(g, { roundSeconds: run.steps / 60 })); if (v >= gl) break; }
  value = X.Campaign.metric(m, Object.assign(g, { roundSeconds: run.steps / 60 })); return { id, value, stars: X.Campaign.starsFor(m, value), crashed: run.crashed, ms: Math.round(performance.now() - t0) };
}"""
fails = []
with app() as (page, errors):
    ids = sys.argv[1:] or page.evaluate("FB.X.Campaign.missions.map(m=>m.id)")
    for i in ids:
        m = page.evaluate("(id)=>{const m=FB.X.Campaign.mission(id);return {obj:m.obj, s:m.stars, boss:m.boss}}", i)
        limit = max(m['s'][2] + 15, 40) if m['obj'] == 'survive' else 120
        r = page.evaluate(JS, [i, 3, limit])
        ok = r['stars'] >= 1
        print(('ok   ' if ok else 'FAIL ') + f"{i} obj={m['obj']} stars={r['stars']} value={r['value']} (needs {m['s']}) {r['ms']}ms")
        if not ok: fails.append(i)
    print('errors', errors[:3])
print('PASSED' if not fails else 'FAILED', fails); sys.exit(1 if fails else 0)
