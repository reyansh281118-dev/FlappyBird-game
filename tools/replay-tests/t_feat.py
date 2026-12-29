from common import *
res=[]
def check(name,cond,info=''):
    res.append(cond); print(('PASS ' if cond else 'FAIL ')+name+(' '+str(info) if info else ''))
def okv(v): return v['ok'] and v['badSeeks']==0 and v['endOk']
with app() as (page,errors):
    page.evaluate(DRIVE)
    def run(name,opts,pre=None,mode='classic'):
        if pre: page.evaluate(pre)
        r=page.evaluate('([m,o])=>{ if(o.each) o.each=eval(o.each); return T.round(m,o)}',[mode,opts])
        v=page.evaluate('id=>T.verify(id)',r['id']) if r['id'] else None
        check(name,bool(v) and okv(v),{'score':r['score'],'ticks':v and v['ticks'],'bytes':v and v['size'],'div':v and v['divergedAt']})
        return r
    run('autopilot (inside-step flaps)',{'seconds':30})
    run('manual flaps between frames',{'seconds':15,'autopilot':False,'each':'(g,i)=>{ if(g.birdY>g.screenHeight*0.45 && g.birdVelocityY>0) g.flap(); }'})
    run('ability: shrink',{'seconds':20,'each':'(g,i)=>{ if(i%200==190) FB.Ability.use(g); }'},"FB.Settings.set('skin',0);FB.Settings.set('abilityButton',true)")
    run('ability: hover',{'seconds':20,'each':'(g,i)=>{ if(i%200==190) FB.Ability.use(g); }'},"FB.Settings.set('skin',1)")
    run('ability: slow time',{'seconds':20,'each':'(g,i)=>{ if(i%200==190) FB.Ability.use(g); }'},"FB.Settings.set('skin',2)")
    n=page.evaluate("async()=>(await FB.Replay.Storage.get(FB.Replay.Recorder.lastSaved().id)).events.filter(e=>e.k==='power').length")
    check('ability events recorded',n>0,n)
    page.evaluate("FB.Settings.set('skin',0)")
    run('resize mid-round',{'seconds':20,'bot':True,'each':'(g,i)=>{ if(i==300) g.resize(780,390,0,0); if(i==600) g.resize(390,780,0,0); }'})
    run('setting changed mid-round',{'seconds':15,'each':"(g,i)=>{ if(i==300){FB.Settings.set('pipeGap',1.2); g.loadSettings();} }"})
    page.evaluate("FB.Settings.set('pipeGap',1)")
    run('pause and resume mid-round',{'seconds':15,'each':'(g,i)=>{ if(i==200) g.isPaused=true; if(i==320) g.isPaused=false; }'})
    run('wind+tempo+extra lives+bonus',{'seconds':30,'bot':True},"FB.Settings.set('wind',0.6);FB.Settings.set('tempoWobble',0.2);FB.Settings.set('extraLives',2);FB.Settings.set('bonusEvery',3)")
    page.evaluate("['wind','tempoWobble','extraLives','bonusEvery'].forEach(k=>FB.Settings.set(k,FB.DEFAULTS[k]))")
    run('hold to flap',{'seconds':6,'autopilot':False,'each':'(g,i)=>{ g.holdingKey=(i%90)<45; }'},"FB.Settings.set('holdFlap',true)")
    page.evaluate("FB.Settings.set('holdFlap',false)")
    lv=page.evaluate("()=>{const l=FB.Levels.save(FB.Levels.examples()[0],true); return {id:l.id,name:l.name,n:l.pipes.length}}")
    ok=page.evaluate("id=>{ FB.Levels.begin(FB.Levels.get(id),{}); return !!FB.Levels.active() }",lv['id'])
    r=page.evaluate("T.round('classic',{seconds:60,bot:true})") if ok is True else None
    if r:
        v=page.evaluate('id=>T.verify(id)',r['id']) if r['id'] else None
        m=page.evaluate("async id=>(await FB.Replay.Storage.get(id)).meta",r['id'])
        check('custom level',bool(v) and okv(v) and m['level']==lv['name'],{'level':m['level'],'score':r['score'],'v':v and v['ticks']})
    print('\n'.join(errors[:20]))
    print(sum(res),'/',len(res))
