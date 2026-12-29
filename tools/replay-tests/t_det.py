from common import *
with app() as (page,errors):
    page.evaluate(DRIVE)
    modes=page.evaluate('FB.Modes.list.filter(m=>!m.hidden).map(m=>m.id)')
    for m in modes:
        r=page.evaluate('m=>T.round(m,{seconds:40,jitter:[16.67,16.4,17.1,33.3,8.3]})',m)
        v=page.evaluate('id=>T.verify(id)',r['id']) if r['id'] else None
        print(m,r['score'],r['status'],r['state'],v)
    print('\n'.join(errors[:30]))
