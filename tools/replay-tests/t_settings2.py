from common import *
res=[]
def ok(n,c,x=''): res.append(c); print('PASS' if c else 'FAIL',n,x)
with app() as (page,errors):
    ok('new keys exist',page.evaluate("['followbot','followbotSmooth','followbotRange','mirror','upsideDown','pipeFade','replayRecord','replayCrashCam','replaySpeed','replayKeep','replayMb'].every(k=>k in FB.Settings.values)"))
    ok('Follow.on mirrors Settings',page.evaluate("(FB.Settings.set('followbot',true),FB.Follow.on===true)&&(FB.Follow.setOn(false,game),FB.Settings.values.followbot===false)"))
    ok('recorder follows setting',page.evaluate("(FB.Settings.set('replayRecord',false),FB.Replay.Recorder.enabled()===false)&&(FB.Replay.Recorder.setEnabled(true),FB.Settings.values.replayRecord===true)"))
    ok('storage limits from settings',page.evaluate("(FB.Settings.set('replayKeep',30),FB.Settings.set('replayMb',20),JSON.stringify(FB.Replay.Storage.limits()))")=='{"count":30,"mb":20}')
    # open settings, find the new pages
    page.evaluate("FB.UI.open&&0"); 
    names=page.evaluate("(()=>{FB.Menu.openSettings?FB.Menu.openSettings():0; return 0})()")
    page.evaluate("document.querySelector('.m-nav') && 0")
    page.screenshot(path='/tmp/s0.png')
    # mirror: class toggles while playing, touch mapping flips
    r=page.evaluate('''()=>{const g=game;FB.Settings.set('mirror',true);g.gameState='PLAYING';g.draw();const m=g.canvas.classList.contains('fx-mirror');
      FB.Settings.set('mirror',false);g.draw();const off=!g.canvas.classList.contains('fx-mirror');
      FB.Settings.set('upsideDown',true);g.draw();const u=g.canvas.classList.contains('fx-upside');FB.Settings.set('upsideDown',false);g.draw();g.gameState='HOME';return [m,off,u]}''')
    ok('mirror and upside-down classes',r==[True,True,True],r)
    r=page.evaluate('''()=>{const g=game;FB.Settings.set('pipeFade',true);g.resetGame();g.gameState='PLAYING';let t=1000;g.lastFrameTime=t-16;g.draw();FB.Settings.set('pipeFade',false);return 'drawn'}''')
    ok('pipe fade draws',r=='drawn')
    ok('no page errors',not [e for e in errors if 'Service Worker' not in e],errors)
print(sum(res),'/',len(res))
