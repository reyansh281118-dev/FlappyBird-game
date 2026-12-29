from common import *
import os; os.makedirs('shots',exist_ok=True)
import json,gzip,os
res=[]
def check(name,cond,info=''):
    res.append(cond); print(('PASS ' if cond else 'FAIL ')+name+(' '+str(info) if info!='' else ''),flush=True)
with app(dsf=2) as (page,errors):
    page.evaluate(DRIVE)
    # no autopilot-assisted flags: play by hand so records/milestones work
    for i,mode in enumerate(['classic','classic','hard','zen']):
        page.evaluate("m=>T.round(m,{seconds:25+%d*5})"%i,mode)
    page.reload(); page.wait_for_function('window.game && window.game.isReady'); page.wait_for_timeout(2500)
    lst=page.evaluate('FB.Replay.Storage.list()')
    check('replays persist after reload',len(lst)==4,len(lst))
    page.screenshot(path='shots/home.png')
    page.click('button[aria-label="Replays"], [alt="Replays"]'); page.wait_for_timeout(700)
    check('library opens from main menu',page.locator('.rp-list .rp-item').count()==4)
    page.screenshot(path='shots/library.png')
    page.select_option('select[aria-label="Filter by game mode"]','zen'); check('filter by mode',page.locator('.rp-list .rp-item').count()==1)
    page.select_option('select[aria-label="Filter by game mode"]','')
    page.select_option('select[aria-label="Sort"]','high'); sc=[int(x) for x in page.locator('.rp-list .rp-score').all_inner_texts()]; check('sort by score',sc==sorted(sc,reverse=True),sc)
    page.locator('.rp-list .rp-item').first.get_by_role('button',name='Add to favourites').click(); page.wait_for_timeout(300)
    page.locator('.rp-list .rp-item').first.get_by_role('button',name='Rename').click(); page.fill('.m-dialog input','My best run'); page.locator('.m-dialog').get_by_text('Save').click(); page.wait_for_timeout(400)
    page.fill('input[type=search]','best run'); check('rename + search',page.locator('.rp-list .rp-item').count()==1)
    page.fill('input[type=search]','')
    page.get_by_role('button',name='Favourites',exact=True).click(); check('favourites tab',page.locator('.rp-list .rp-item').count()==1)
    page.get_by_role('button',name='All',exact=True).click()
    page.locator('.rp-list .rp-main').first.click(); page.wait_for_timeout(2500)
    page.screenshot(path='shots/viewer.png')
    P="(()=>{const v=document.querySelector('.rp-viewer'); return v})()"
    def tl(): return page.locator('.rp-time').inner_text()
    a=tl(); page.wait_for_timeout(1000); b=tl(); check('plays',a!=b,[a,b])
    page.get_by_role('button',name='Play or pause').click(); a=tl(); page.wait_for_timeout(600); check('pause',tl()==a,a)
    page.get_by_role('button',name='Play or pause').click(); page.wait_for_timeout(600); check('resume',tl()!=a)
    for _ in range(12): page.get_by_role('button',name='Play or pause').click(); page.wait_for_timeout(40)
    for s in ['0.25','0.5','0.75','1.5','2','4','1']: page.select_option('select[aria-label="Playback speed"]',s); page.wait_for_timeout(350)
    page.get_by_role('button',name='Jump to ending').click(); page.wait_for_timeout(400); e=tl(); check('jump to end',e.split('/')[0].strip()==e.split('/')[1].split('·')[0].strip(),e)
    check('no divergence after speeds and pausing',page.locator('.rp-viewer .rp-warn:visible').count()==0)
    page.get_by_role('button',name='Jump to beginning').click(); page.wait_for_timeout(300); check('jump to start',tl().startswith('0:00.0'),tl())
    page.get_by_role('button',name='Next pipe').click(); page.wait_for_timeout(300); n1=tl(); page.get_by_role('button',name='Next pipe').click(); page.wait_for_timeout(300); n2=tl(); page.get_by_role('button',name='Previous pipe').click(); page.wait_for_timeout(300)
    check('pipe navigation',n1!=n2 and tl()==n1,[n1,n2,tl()])
    page.get_by_role('button',name='Stop').click(); page.wait_for_timeout(300); check('stop',tl().startswith('0:00.0'))
    page.get_by_role('button',name='Restart').click(); page.wait_for_timeout(500); check('restart plays',not tl().startswith('0:00.0'))
    # touch drag on the timeline
    box=page.locator('.rp-line').bounding_box(); cdp=page.context.new_cdp_session(page); y=box['y']+box['height']/2
    def touch(t,x): cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[] if t=='touchEnd' else [{'x':x,'y':y}]})
    page.get_by_role('button',name='Play or pause').click()
    touch('touchStart',box['x']+box['width']*0.2)
    for f in [0.35,0.5,0.65,0.8,0.6]: touch('touchMove',box['x']+box['width']*f); page.wait_for_timeout(50)
    touch('touchEnd',0); page.wait_for_timeout(500)
    cur,tot=[x.strip() for x in tl().split('·')[0].split('/')]
    sec=lambda s:int(s.split(':')[0])*60+float(s.split(':')[1])
    check('touch drag seeks',abs(sec(cur)/sec(tot)-0.6)<0.04,[cur,tot])
    for cam in ['follow','cinematic','zoom','free','standard']:
        page.select_option('select[aria-label="Camera"]',cam); page.wait_for_timeout(700); page.screenshot(path=f'shots/cam_{cam}.png')
    page.get_by_role('button',name='Bookmark').click(); page.fill('.m-dialog input','Nice bit'); page.locator('.m-dialog').get_by_text('Save').click(); page.wait_for_timeout(500)
    page.get_by_role('button',name='Highlights').click(); page.wait_for_timeout(400); txt=page.locator('.m-dialog').inner_text(); check('highlights + bookmark','Nice bit' in txt,txt.replace('\n',' | ')[:300]); page.screenshot(path='shots/highlights.png')
    page.locator('.m-dialog').get_by_text('Close').click()
    page.get_by_role('button',name='Info').click(); page.locator('.m-dialog').get_by_text('Verify accuracy').click(); page.wait_for_timeout(600)
    check('verify button',page.get_by_text('Verified: identical').count()>0); page.locator('.m-dialog').get_by_text('Close').click()
    page.get_by_role('button',name='Analysis').click(); page.wait_for_timeout(800); page.screenshot(path='shots/analysis.png')
    page.evaluate("document.querySelectorAll('.rp-body')[2] && 0"); page.mouse.move(200,600); page.mouse.wheel(0,700); page.wait_for_timeout(300); page.screenshot(path='shots/analysis2.png'); page.mouse.wheel(0,3000); page.wait_for_timeout(300); page.screenshot(path='shots/analysis3.png')
    page.get_by_role('button',name='Back',exact=True).last.click(); page.wait_for_timeout(300)
    page.get_by_role('button',name='Export',exact=True).click(); page.wait_for_timeout(500); page.screenshot(path='shots/export.png')
    files={}
    for label in ['Save JSON','Save compact']:
        with page.expect_download() as d: page.get_by_role('button',name=label).click()
        dl=d.value; p='shots/'+dl.suggested_filename; dl.save_as(p); files[label]=p
    check('export files',all(os.path.getsize(p)>100 for p in files.values()),{k:os.path.getsize(v) for k,v in files.items()})
    # video export of a 3 s segment
    page.evaluate("""()=>{const r=document.querySelectorAll('.rp-range'); r[1].value=180; r[1].dispatchEvent(new Event('input'))}""")
    types=page.evaluate('FB.Replay.Exporter.types()'); print('types',types)
    page.get_by_role('button',name='Export video').click(); page.wait_for_timeout(6500)
    chip=page.locator('.rp-chip').inner_text(); check('video export',"ready" in chip,chip.replace('\n',' '))
    page.screenshot(path='shots/export_done.png')
    if 'ready' in chip:
        with page.expect_download() as d: page.locator('.rp-chip').get_by_text('Save / share').click()
        dl=d.value; dl.save_as('shots/clip_'+dl.suggested_filename); print('clip',dl.suggested_filename,os.path.getsize('shots/clip_'+dl.suggested_filename))
    page.locator('.rp-chip').get_by_text('✕').click()
    # back button walks up the screens
    page.evaluate('FB.Nav && history.length')
    page.get_by_role('button',name='Back',exact=True).last.click(); page.wait_for_timeout(300); page.get_by_role('button',name='Back',exact=True).last.click(); page.wait_for_timeout(300)
    check('back to library',page.locator('.rp-list .rp-item:visible').count()==4)
    # imports
    def imp(path,expect):
        n=len(page.evaluate('FB.Replay.Storage.list()')); page.set_input_files('.rp-tools input[type=file]',path); page.wait_for_timeout(700)
        m=len(page.evaluate('FB.Replay.Storage.list()')); check('import '+os.path.basename(path)+(' accepted' if expect else ' rejected'),(m==n+1)==expect,[n,m])
    imp(files['Save JSON'],True); imp(files['Save compact'],True)
    raw=json.load(open(files['Save JSON']))
    def mk(name,fn):
        d=json.loads(json.dumps(raw)); fn(d); p='shots/'+name; open(p,'w').write(json.dumps(d)); return p
    open('shots/bad_garbage.fbreplay','wb').write(os.urandom(5000)); imp('shots/bad_garbage.fbreplay',False)
    open('shots/bad_cut.fbreplay','wb').write(open(files['Save compact'],'rb').read()[:200]); imp('shots/bad_cut.fbreplay',False)
    imp(mk('bad_tampered.json',lambda d:d['meta'].__setitem__('score',9999)),False)
    def newer(d): d['format']=99; d.pop('crc',None)
    imp(mk('bad_newer.json',newer),False)
    check('library intact after bad imports',len(page.evaluate('FB.Replay.Storage.list()'))==6)
    n0=page.locator('.rp-list .rp-item').count()
    page.locator('.rp-list .rp-item').last.get_by_text('Delete').click(); page.locator('.m-dialog').get_by_text('Delete').last.click(); page.wait_for_timeout(500)
    check('delete',page.locator('.rp-list .rp-item').count()==n0-1)
    page.screenshot(path='shots/library2.png')
    # landscape
    page.locator('.rp-list .rp-main').first.click(); page.set_viewport_size({'width':780,'height':390}); page.wait_for_timeout(1500); page.screenshot(path='shots/landscape.png')
    page.set_viewport_size({'width':360,'height':640}); page.wait_for_timeout(1200); page.screenshot(path='shots/small.png')
    page.get_by_role('button',name='Back',exact=True).last.click(); page.wait_for_timeout(300); page.get_by_role('button',name='Back',exact=True).last.click(); page.wait_for_timeout(800)
    check('leaving replays resumes game',page.evaluate("!window.game.replayHidden && !FB.Menu.isBlocked()"))
    print('\n'.join(e for e in errors[:20]))
    print(sum(res),'/',len(res))
