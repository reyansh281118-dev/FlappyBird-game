from common import *
import subprocess,os
with app() as (page,errors):
    page.evaluate(DRIVE)
    page.evaluate("T.round('classic',{seconds:20})")
    print('audio available',page.evaluate("[FB.Audio.available,FB.Audio.ctx&&FB.Audio.ctx.state,Object.keys(FB.Audio.buffers).length]"))
    page.evaluate("FB.Audio.unlock()")
    r=page.evaluate("""async()=>{const rec=await FB.Replay.Storage.get(FB.Replay.Recorder.lastSaved().id); await FB.Audio.ctx.resume();
      const before=FB.Audio.playCount||0; const job=FB.Replay.Exporter.start(rec,{from:0,to:360,height:360,sound:true}); const c=await job.promise;
      const buf=await c.blob.arrayBuffer(); return {sound:c.sound,type:c.type,size:c.blob.size,played:(FB.Audio.playCount||0)-before,b64:(()=>{let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)})()}}""")
    open('shots/snd.webm','wb').write(__import__('base64').b64decode(r['b64']))
    print({k:v for k,v in r.items() if k!='b64'})
    out=subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name','-of','csv=p=0','shots/snd.webm'],capture_output=True,text=True); print('PASS' if 'opus' in out.stdout and r['sound'] else 'FAIL','exported video has an audio track',out.stdout.strip().replace('\n',' '))
    print([e for e in errors if 'Service Worker' not in e])
