import subprocess, time, socket, contextlib, sys
from playwright.sync_api import sync_playwright
import os
ROOT=os.environ.get('ROOT',os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))); PORT=8765; URL=f'http://127.0.0.1:{PORT}/index.html'
@contextlib.contextmanager
def app(viewport=(390,780), dsf=1):
    srv=subprocess.Popen([sys.executable,'-m','http.server',str(PORT),'--bind','127.0.0.1','-d',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(0.6)
    try:
        with sync_playwright() as p:
            b=p.chromium.launch(channel='chrome',args=['--autoplay-policy=no-user-gesture-required'])
            ctx=b.new_context(viewport={'width':viewport[0],'height':viewport[1]},device_scale_factor=dsf,has_touch=True,service_workers='block',accept_downloads=True)
            ctx.add_init_script("try{localStorage.setItem('flappybird.seenTutorial','1')}catch(e){}"); page=ctx.new_page(); errors=[]
            page.on('pageerror',lambda e: errors.append('pageerror: '+str(e)))
            page.on('console',lambda m: errors.append(m.type+': '+m.text) if m.type in('error','warning') else None)
            page.goto(URL); page.wait_for_function('window.game && window.game.isReady'); page.wait_for_timeout(1500)
            yield page,errors
            b.close()
    finally:
        srv.terminate(); srv.wait()

# drive the main game without waiting for real time
DRIVE='''
window.T = {
  async round(mode, opts) {
    opts = opts || {};
    const g = window.game;
    g.isRunning = false;
    FB.Bot.setOn(false, g); FB.Modes.select(mode); FB.Settings.set('autopilot', mode === 'classic' && !opts.bot); FB.Settings.set('botLevel', 3); g.loadSettings();
    g.resetGame(); g.gameState = 'WAITING';
    let t = 1000; g.isRunning = true; const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
    g.lastFrameTime = 0; g.frame(t);
    g.handleGameplayTap();
    if (mode !== 'classic' || opts.bot) FB.Bot.setOn(true, g);
    const steps = Math.round((opts.seconds || 20) * 60);
    let i = 0;
    const jitter = opts.jitter || [16.67];
    for (; i < steps && g.gameState === 'PLAYING'; i++) {
      t += jitter[i % jitter.length]; g.frame(t);
      if (opts.each) opts.each(g, i);
    }
    if (g.gameState === 'PLAYING') { FB.Bot.setOn(false, g); FB.Settings.set('autopilot', false); g.loadSettings(); }
    for (let k = 0; k < 2400 && (FB.Replay.Recorder.active() || g.gameState === 'PLAYING' || g.gameState === 'GAME_OVER'); k++) { t += 16.67; g.frame(t); }
    window.requestAnimationFrame = raf;
    for (let k = 0; k < 100 && FB.Replay.Recorder.status() === 'saving'; k++) await new Promise(r => setTimeout(r, 20));
    const m = FB.Replay.Recorder.lastSaved();
    return { status: FB.Replay.Recorder.status(), state: g.gameState, score: g.score, id: m && m.id, mode, still: !!FB.Replay.Recorder.active() };
  },
  async verify(id) {
    const rec = await FB.Replay.Storage.get(id);
    const e = new FB.Replay.Engine(rec);
    const t0 = performance.now(); const v = e.verify(); const ms = performance.now() - t0;
    // random seeks must agree with the recorded checksums
    let bad = 0; const hs = rec.hashes;
    for (let n = 0; n < Math.min(12, hs.length); n++) { const h = hs[(n * 7919) % hs.length]; e.seek(h[0]); if (FB.Replay.Snapshots.checksum(e.g) !== h[1]) bad++; }
    e.seek(rec.end.tick); const end = { score: e.g.score, hash: FB.Replay.Snapshots.checksum(e.g) };
    e.destroy();
    return { ok: v.ok, divergedAt: v.divergedAt, score: v.score, expected: v.expected, ticks: rec.end.tick, checks: hs.length, badSeeks: bad,
      endOk: end.hash === rec.end.hash && end.score === rec.end.score, ms: Math.round(ms), size: JSON.stringify(rec).length, events: rec.events.length, inputs: rec.inputs.length, snaps: rec.snaps.length };
  }
};
'''
