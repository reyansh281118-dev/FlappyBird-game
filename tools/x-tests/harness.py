"""Shared headless-Chrome harness for the FB.X tests.
usage:  PORT=8811 python3 tools/x-tests/t_something.py      (every agent/test must use its own PORT)
Provides app(viewport) -> (page, errors); errors are console errors/warnings and page errors (service-worker warning ignored)."""
import subprocess, time, contextlib, sys, os
from playwright.sync_api import sync_playwright
ROOT = os.environ.get('ROOT', os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
PORT = int(os.environ.get('PORT', '8790'))
URL = f'http://127.0.0.1:{PORT}/index.html'
IGNORE = ('Service Worker', 'agent-proxy')

@contextlib.contextmanager
def app(viewport=(390, 780), dsf=1, touch=True, clear=True):
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '-d', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.6)
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(channel='chrome', args=['--autoplay-policy=no-user-gesture-required'])
            ctx = b.new_context(viewport={'width': viewport[0], 'height': viewport[1]}, device_scale_factor=dsf, has_touch=touch, service_workers='block', accept_downloads=True)
            ctx.add_init_script("try{localStorage.setItem('flappybird.seenTutorial','1')}catch(e){}")
            page = ctx.new_page(); errors = []
            page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
            page.on('console', lambda m: errors.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') and not any(i in m.text for i in IGNORE) else None)
            page.goto(URL); page.wait_for_function('window.game && window.game.isReady && window.FB.X && window.FB.X.booted'); page.wait_for_timeout(800)
            yield page, errors
            b.close()
    finally:
        srv.terminate(); srv.wait()

def run_unit_suites(page, prefix=None):
    """Runs the in-browser FB.X.Test suites (optionally only those starting with prefix) and prints a summary; returns failures."""
    res = page.evaluate("(p) => FB.X.Test.run(p)", prefix)
    bad = [r for r in res['results'] if not r['ok']]
    print(f"unit tests: {res['passed']}/{res['total']} passed")
    for r in bad: print('  FAIL', r['suite'], '-', r['name'], '-', r['error'])
    return bad

# In-page driver: XT.round({seconds, bot=true, setup(g)}) plays a main-game round without real time using the base bot (autopilot).
XDRIVE = '''
window.XT = {
  round(opts) {
    opts = opts || {}; const g = window.game; g.isRunning = false;
    FB.Settings.set('autopilot', opts.bot !== false); FB.Settings.set('botLevel', opts.level || 3);
    if (opts.setup) opts.setup(g);
    g.loadSettings(); g.resetGame(); g.gameState = 'WAITING';
    let t = 1000; g.isRunning = true; const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
    g.lastFrameTime = 0; g.frame(t); g.handleGameplayTap();
    const steps = Math.round((opts.seconds || 10) * 60); let i = 0, nan = false, maxY = 0;
    for (; i < steps && g.gameState === 'PLAYING'; i++) { t += 16.67; g.frame(t); if (!isFinite(g.birdY) || !isFinite(g.birdVelocityY)) { nan = true; break; } if (opts.each) opts.each(g, i); }
    const res = { state: g.gameState, score: g.score, steps: i, nan, y: g.birdY, S: g.S };
    FB.Settings.set('autopilot', false); window.requestAnimationFrame = raf; g.isRunning = false;
    for (let k = 0; k < 600 && (g.gameState === 'PLAYING' || g.gameState === 'GAME_OVER'); k++) { t += 16.67; g.frame(t); if (g.gameState === 'GAME_OVER' && k > 30) break; }
    g.loadSettings(); g.resetGame(); g.gameState = opts.keep ? 'WAITING' : 'HOME'; g.transitionAlpha = 0; g.isRestarting = false; g.isRunning = true;
    return res;
  }
};
'''
def install_driver(page): page.evaluate(XDRIVE)
