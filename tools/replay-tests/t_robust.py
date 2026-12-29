from common import *
res=[]
def check(n,c,i=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(i) if i!='' else ''),flush=True)
with app() as (page,errors):
    page.evaluate(DRIVE)
    # long recording: no-clip so the round lasts as long as we like
    page.evaluate("FB.Settings.set('noClip',true); FB.Settings.set('scoreGoal',0)")
    r=page.evaluate('''async()=>{const g=window.game; g.isRunning=false; window.requestAnimationFrame=((raf)=>{window._raf=raf; return ()=>0})(window.requestAnimationFrame);
      FB.Modes.select('classic'); FB.Settings.set('autopilot',true); g.loadSettings(); g.resetGame(); g.gameState='WAITING'; g.isRunning=true; let t=1000; g.lastFrameTime=0; g.frame(t); g.handleGameplayTap();
      const times=[]; for(let i=0;i<60*60*20 && g.gameState==='PLAYING';i++){t+=16.667; const a=performance.now(); g.frame(t); times.push(performance.now()-a)}
      const rec=FB.Replay.Recorder.active(); const n=rec?rec.live.tick:0; times.sort((a,b)=>a-b);
      FB.Settings.set('noClip',false); FB.Settings.set('autopilot',false); g.loadSettings();
      for(let i=0;i<4000&&FB.Replay.Recorder.active();i++){t+=16.667; g.frame(t)}
      for(let k=0;k<200&&FB.Replay.Recorder.status()==='saving';k++) await new Promise(r=>setTimeout(r,20));
      window.requestAnimationFrame=window._raf; const m=FB.Replay.Recorder.lastSaved(); return {n,id:m&&m.id,size:m&&m.size,med:times[times.length>>1],p99:times[Math.floor(times.length*.99)],status:FB.Replay.Recorder.status()}}''')
    check('20 minute recording saved',r['id'] and r['n']>=60*60*19,{'minutes':round(r['n']/60/60,1),'KB':r['size'] and r['size']//1024,'frame_ms_median':round(r['med'],3),'p99':round(r['p99'],3)})
    if r['id']:
        v=page.evaluate("""async id=>{const rec=await FB.Replay.Storage.get(id); let a=performance.now(); const e=new FB.Replay.Engine(rec); const v=e.verify(); const vm=performance.now()-a;
          const seeks=[]; for(const f of [.9,.1,.5,.55,.2,.99,0]){a=performance.now(); e.seek(rec.end.tick*f); seeks.push(performance.now()-a)} e.destroy();
          a=performance.now(); const p=await FB.Replay.Serializer.exportFile(rec,true); return {ok:v.ok,vm:Math.round(vm),maxSeek:Math.round(Math.max(...seeks)),packedKB:Math.round(p.blob.size/1024),packMs:Math.round(performance.now()-a)}}""",r['id'])
        check('long replay verifies and seeks',v['ok'],v)
    # interrupted round: draft survives a reload
    page.evaluate('''()=>{const g=window.game; g.isRunning=false; const raf=window.requestAnimationFrame; window.requestAnimationFrame=()=>0; FB.Settings.set('noClip',true); FB.Settings.set('autopilot',true); g.loadSettings(); g.resetGame(); g.gameState='WAITING'; g.isRunning=true; let t=1000; g.lastFrameTime=0; g.frame(t); g.handleGameplayTap(); for(let i=0;i<450;i++){t+=16.667; g.frame(t)} window.dispatchEvent(new Event('pagehide')); window.requestAnimationFrame=raf}''')
    page.wait_for_timeout(800); page.evaluate("FB.Settings.set('noClip',false); FB.Settings.set('autopilot',false)"); n0=len(page.evaluate('FB.Replay.Storage.list()'))
    page.reload(); page.wait_for_function('window.game && window.game.isReady'); page.wait_for_timeout(2500)
    l=page.evaluate('FB.Replay.Storage.list()'); intr=[m for m in l if m['interrupted']]
    check('interrupted round recovered after reload',len(intr)==1,{'count':len(l)})
    if intr:
        v=page.evaluate("async id=>{const e=new FB.Replay.Engine(await FB.Replay.Storage.get(id)); const v=e.verify(); e.destroy(); return v}",intr[0]['id']); check('recovered replay verifies',v['ok'],v)
    # limits
    page.evaluate(DRIVE)
    ids=[m['id'] for m in l]
    page.evaluate("async id=>FB.Replay.Storage.update(id,{fav:true})",ids[-1])
    out=page.evaluate("async()=>{await FB.Replay.Storage.setLimits(25,20); const base=await FB.Replay.Storage.get((await FB.Replay.Storage.list())[0].id); for(let i=0;i<40;i++){const c=JSON.parse(JSON.stringify(base)); c.id='copy'+i; c.meta.at=Date.now()+i; c.meta.fav=false; await FB.Replay.Storage.save(c)} const l=await FB.Replay.Storage.list(); return {n:l.length,fav:l.filter(m=>m.fav).length,ids:l.map(m=>m.id)}}")
    check('storage limit prunes oldest, keeps favourite',out['n']<=25 and ids[-1] in out['ids'],{'n':out['n'],'fav':out['fav']})
    # recorder failure must not stop the game
    r=page.evaluate('''async()=>{const c=FB.Replay.Snapshots.capture; FB.Replay.Snapshots.capture=()=>{throw new Error('boom')}; const r=await T.round('classic',{seconds:10}); FB.Replay.Snapshots.capture=c; return r}''')
    check('game keeps working if recording fails',r['state']=='PANEL_SLIDING' and r['status']=='error',r)
    page.evaluate("FB.Replay.Recorder.setEnabled(false)"); r=page.evaluate("T.round('classic',{seconds:10})"); check('recording can be switched off',r['state']=='PANEL_SLIDING' and not r['id'],r['status']); page.evaluate("FB.Replay.Recorder.setEnabled(true)")
    print('\n'.join(errors[:10]))
with app() as (page,errors):
    page.add_init_script("Object.defineProperty(window,'indexedDB',{value:undefined})"); page.reload(); page.wait_for_function('window.game && window.game.isReady'); page.wait_for_timeout(1500); page.evaluate(DRIVE)
    r=page.evaluate("T.round('classic',{seconds:10})"); p=page.evaluate('FB.Replay.Storage.persistent()'); check('works without IndexedDB (memory only, warns)',r['id'] and p is False,[r['status'],p])
    print('\n'.join(errors[:10]))
print(sum(res),'/',len(res))
with app() as (page,errors):
    page.evaluate(DRIVE); page.evaluate("FB.Settings.set('noClip',true)")
    o=page.evaluate('''async()=>{const g=window.game; g.isRunning=false; window.requestAnimationFrame=()=>0; FB.Settings.set('autopilot',true); g.loadSettings(); g.resetGame(); g.gameState='WAITING'; g.isRunning=true; let t=1000; g.lastFrameTime=0; g.frame(t); g.handleGameplayTap();
      let worst=0; for(let i=0;i<60*60*10;i++){t+=16.667; const a=performance.now(); g.frame(t); const d=performance.now()-a; if(i>60&&d>worst)worst=d}
      const rec=FB.Replay.Recorder.active(); const a=performance.now(); for(let i=0;i<20;i++) structuredClone(rec); return {worst_frame_ms_10min:+worst.toFixed(2), draft_copy_ms_10min:+((performance.now()-a)/20).toFixed(2)}}''')
    page.evaluate("FB.Settings.set('noClip',false); FB.Settings.set('autopilot',false)")
    print('PERF',o)
