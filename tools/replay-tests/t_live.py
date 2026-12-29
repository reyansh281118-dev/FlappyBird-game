# real input path and real frame loop: touches, timing, smoothness at 60/90/120 Hz
from common import *
res=[]
def check(n,c,i=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(i) if i!='' else ''),flush=True)
with app() as (page,errors):
    page.click('#m-play',force=True); page.wait_for_function("window.game.gameState==='WAITING'",timeout=8000)
    for i in range(14):
        page.touchscreen.tap(195,500); page.wait_for_timeout(330)
    page.wait_for_function("window.game.gameState==='PANEL_SLIDING'",timeout=15000); page.wait_for_timeout(900)
    st=page.evaluate("async()=>{const m=FB.Replay.Recorder.lastSaved(); if(!m) return null; const rec=await FB.Replay.Storage.get(m.id); const e=new FB.Replay.Engine(rec); const v=e.verify(); e.destroy(); return {v,flaps:rec.inputs.filter(x=>x[1]===0).length,m:rec.meta}}")
    check('real touch round records and replays exactly',st and st['v']['ok'] and st['flaps']>=5,st and {'ok':st['v']['ok'],'flaps':st['flaps'],'score':st['m']['score'],'assisted':st['m']['assisted']})
    check('existing Save Clip still offered',page.get_by_text('SAVE CLIP').is_visible())
    # frame cost at different screen rates, recording on and off
    cost='''([hz,on])=>{ FB.Replay.Recorder.setEnabled(on); const g=window.game; g.isRunning=false; const raf=window.requestAnimationFrame; window.requestAnimationFrame=()=>0;
      FB.Settings.set('noClip',true); FB.Settings.set('autopilot',true); g.loadSettings(); g.resetGame(); g.gameState='WAITING'; g.isRunning=true; let t=1000,steps=0; g.lastFrameTime=0; g.frame(t); g.handleGameplayTap(); const c0=g.clock;
      const n=hz*60; const a=performance.now(); for(let i=0;i<n;i++){t+=1000/hz; g.frame(t)} const ms=(performance.now()-a)/n; const sim=g.clock-c0;
      FB.Replay.Recorder.discard(); FB.Settings.set('noClip',false); FB.Settings.set('autopilot',false); g.loadSettings(); g.resetGame(); window.requestAnimationFrame=raf; FB.Replay.Recorder.setEnabled(true); return {ms:+ms.toFixed(3),sim:+sim.toFixed(2)} }'''
    for hz in [30,60,90,120]:
        on=page.evaluate(cost,[hz,True]); off=page.evaluate(cost,[hz,False])
        check(f'{hz} Hz screen keeps real time',abs(on['sim']-60)<0.1,{'ms_per_frame_recording':on['ms'],'ms_per_frame_off':off['ms'],'sim_s_in_60s':on['sim']})
    print('\n'.join(e for e in errors if 'Service Worker' not in e))
print(sum(res),'/',len(res))
