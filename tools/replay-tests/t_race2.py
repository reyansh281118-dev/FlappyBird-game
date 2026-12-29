from common import *
with app() as (page,errors):
    page.evaluate(DRIVE)
    r=page.evaluate("T.round('classic',{seconds:20})"); print('score',r['score'])
    js="""async(size)=>{ const g=window.game; if(size) {g.resize(size[0],size[1],0,0);} const rec=await FB.Replay.Storage.get(FB.Replay.Recorder.lastSaved().id);
      const why=FB.Replay.Race.problem(rec); if(why) return {why};
      FB.Replay.Race.start(rec); const H=g.getPlayableHeight()-g.groundHeight;
      return {w:g.screenWidth,h:g.screenHeight,state:g.gameState,n:g.pipes.length,seed:rec.setup.seed,gapCentre:g.pipes.slice(0,5).map(p=>+((p.topPipeY+g.pipeGap/2-g.systemBarTop)/H).toFixed(3)),gap:+(g.pipeGap/H).toFixed(3)} }"""
    a=page.evaluate(js,None); ok=True
    for sz in [[360,640],[412,915],[800,360]]:
        b=page.evaluate(js,sz); same=all(abs(x-y)<0.02 for x,y in zip(a['gapCentre'],b['gapCentre'])) and b['seed']==a['seed']
        print('PASS' if same else 'FAIL','race course matches on',sz,b['gapCentre'])
    print([e for e in errors if 'Service Worker' not in e])
