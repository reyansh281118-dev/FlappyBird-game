from common import *
import json
with app() as (page,errors):
    page.evaluate(DRIVE)
    for m in ['classic','zen']: page.evaluate("m=>T.round(m,{seconds:15})",m)
    page.evaluate("async()=>{const l=await FB.Replay.Storage.list(); await FB.Replay.Storage.update(l[0].id,{fav:true,title:'Keep me'})}")
    with page.expect_download() as d: page.evaluate("FB.Backup.export()")
    d.value.save_as('shots/backup.json'); b=json.load(open('shots/backup.json')); print('PASS' if len(b.get('replays',[]))==2 else 'FAIL','backup file carries replays','items',len(b['items']),'KB',len(json.dumps(b))//1024)
    # wipe everything, then restore
    page.evaluate("async()=>{for(const m of await FB.Replay.Storage.list()) await FB.Replay.Storage.remove(m.id)}")
    
    page.on('dialog',lambda dlg: (print('dialog:',dlg.message),dlg.accept()))
    page.evaluate("FB.Backup.import(new File([JSON.stringify(arguments[0]||{})],'b.json'))") if False else None
    page.set_input_files('input[type=file]:not(.rp-file)','shots/backup.json') if page.locator('input[type=file]:not([accept*=fbreplay])').count() else print('no input; using api')
    page.wait_for_timeout(100)
    page.evaluate("""async()=>{const t=await fetch('/shots/backup.json').catch(()=>null)}""")
    data=open('shots/backup.json').read()
    with page.expect_navigation(timeout=15000):
        page.evaluate("t=>FB.Backup.import(new File([t],'b.json'))",data)
    page.wait_for_function('window.game && window.game.isReady'); page.wait_for_timeout(1500)
    l=page.evaluate("FB.Replay.Storage.list()"); print(('PASS' if len(l)==2 and l[0]['fav'] else 'FAIL'),'backup restores replays, favourite and title',[(m['title'],m['fav']) for m in l])
    ok=page.evaluate("async()=>{const m=(await FB.Replay.Storage.list())[0]; const e=new FB.Replay.Engine(await FB.Replay.Storage.get(m.id)); const v=e.verify(); e.destroy(); return v.ok}"); print('PASS' if ok else 'FAIL','restored replay still verifies')
    print([e for e in errors if 'Service Worker' not in e])
