from common import *
with app() as (page,errors):
    page.evaluate(DRIVE)
    r=page.evaluate("T.round('classic',{seconds:30})"); print('replay score',r['score'])
    page.evaluate("FB.Menu.open('replays')"); page.wait_for_timeout(600)
    page.locator('.rp-main').first.click(); page.wait_for_timeout(1200)
    page.get_by_role('button',name='Race this replay').click(); page.wait_for_timeout(900)
    print(page.evaluate("({s:game.gameState,practice:game.S.practiceMode,race:FB.Replay.Race.active(),blocked:FB.Menu.isBlocked(),pipes:game.pipes.length})"))
    # same course as the replay's start
    print('course matches',page.evaluate("async()=>{const rec=await FB.Replay.Storage.get(FB.Replay.Recorder.lastSaved().id); return JSON.stringify(rec.setup.start.p)===JSON.stringify(FB.Replay.Snapshots.capture(game,rec.setup.S).p)}"))
    page.evaluate("()=>{}")
    page.evaluate("game.handleGameplayTap(); FB.Settings.set('autopilot',true); game.S.autopilot=true")
    page.wait_for_timeout(3500); page.screenshot(path='shots/race.png')
    print(page.evaluate("({s:game.gameState,score:game.score})"))
    page.evaluate("game.S.autopilot=false"); page.wait_for_function("window.game.gameState!=='PLAYING'",timeout=25000); page.wait_for_timeout(800); page.screenshot(path='shots/race_over.png')
    print(page.evaluate("({s:game.gameState,score:game.score,best:game.highScore})"), 'replays',page.evaluate("FB.Replay.Storage.list().then(l=>l.length)"))
    page.evaluate("game.resetGame(); game.gameState='HOME'"); page.wait_for_timeout(500); print('race ended at home',not page.evaluate("FB.Replay.Race.active()"))
    print([e for e in errors if 'Service Worker' not in e])
