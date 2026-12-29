from common import *
with app() as (page,errors):
    r=page.evaluate('''async()=>{
      const g=window.game; g.isRunning=false; FB.Bot.setOn(false,g); FB.Settings.set('autopilot',false); FB.Follow.setOn(true,g); g.loadSettings();
      const best0=g.highScore; g.resetGame(); g.gameState='WAITING'; let t=1000; g.isRunning=true; window.requestAnimationFrame=()=>0; g.lastFrameTime=0; g.frame(t); g.handleGameplayTap();
      let i=0; for(;i<60*40&&g.gameState==='PLAYING';i++){ t+=16.67; g.frame(t); if(g.birdY>g.screenHeight*0.5 && g.birdVelocityY>=0) g.handleGameplayTap(); }
      return {state:g.gameState,score:Math.floor(g.score),ticks:i,practice:g.S.practiceMode,best:g.highScore,best0,rec:FB.Replay.Recorder&&FB.Replay.Recorder.status&&FB.Replay.Recorder.status()}}''')
    print(r)
    ok=r['state']=='PLAYING' and r['score']>=10 and r['practice'] and r['best']==r['best0']
    # off again: round with no flaps must crash
    r2=page.evaluate('''async()=>{const g=window.game; FB.Follow.setOn(false,g); FB.Settings.set('practiceMode',false); g.loadSettings(); g.resetGame(); g.gameState='WAITING'; let t=900000; g.lastFrameTime=t-16; g.frame(t); g.handleGameplayTap(); let i=0; for(;i<60*20&&g.gameState==='PLAYING';i++){t+=16.67;g.frame(t);} return {state:g.gameState,i}}''')
    print(r2, errors[:3])
    print('PASS' if ok and r2['state']!='PLAYING' and not errors else 'FAIL')
