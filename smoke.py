"""Run only against a new loopback Worker. Never accept a target URL."""
import csv
import json
import os
import subprocess
import sys
import time
import zipfile
from playwright.sync_api import sync_playwright, expect

if len(sys.argv) != 1:
    raise SystemExit('Disposable loopback fixtures only')


def click(p, text):
    p.get_by_text(text, exact=True).first.click()


def submit(p, text):
    with p.expect_response(lambda r: r.url.endswith('/api/desk') and r.request.method == 'POST') as response:
        click(p, text)
    assert response.value.ok, (text, response.value.text())
    expect(p.locator('main')).not_to_have_attribute('inert', '')


def fill(p, **values):
    for k, v in values.items():
        x = p.locator(f'[name="{k}"]').first
        if isinstance(v, bool):
            x.set_checked(v)
        elif x.evaluate('e=>e.tagName') == 'SELECT':
            x.select_option(label=v)
        else:
            x.fill(v)


def intake(p):
    click(p, 'Check-in')
    fill(p, tag='07002', person='101', fullname='Pat Sample', address='Only office',
         group='Sewing', section='Class 4 - Quilts', sub='D. Paper Pieced', lot='2 · Lap',
         entry='Lap quilt', description='Private note')


def rehearsal(browser, url):
    errors = []

    def profile(name, width=1280, path='/api/login', isolated=False):
        headers = {'x-profile': name}
        if isolated:
            headers['x-isolated'] = 'yes'
        p = browser.new_page(viewport={'width':width,'height':800}, extra_http_headers=headers,
                             timezone_id='America/New_York')
        p.set_default_timeout(4500)
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('dialog', lambda d: d.accept('Check ribbon'))
        p.goto(url+path)
        p.wait_for_selector('h1')
        return p

    for width in (360,1280):
        p = profile('office', width, '/')
        assert p.evaluate(r"""[...document.querySelectorAll('.cards button')].every(t=>{
            const luminance=color=>color.match(/\d+/g).slice(0,3).reduce((l,n,i)=>{
                const c=n/255
                return l+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
            },.05)
            const style=getComputedStyle(t),ratio=luminance(style.color)/luminance(style.backgroundColor)
            return Math.max(ratio,1/ratio)>=4.5
        })""")
        p.keyboard.press('Tab')
        assert p.evaluate('document.activeElement.tagName==="BUTTON"')
        click(p,'Help')
        click(p,'Walkthrough')
        click(p,'Skip')
        click(p,'Walkthrough')
        for _ in range(5):
            click(p,'Next')
        click(p,'Finish')
        click(p,'Close')
        intake(p)
        click(p,'Help')
        click(p,'Close')
        assert p.input_value('[name=tag]')=='07002'
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.fill('[name=tag]','')
        p.evaluate("""() => {
          navigator.mediaDevices.getUserMedia=async()=>{
            const c=document.createElement('canvas')
            c.width=640;c.height=480
            const ctx=c.getContext('2d')
            ctx.fillStyle='#fff3bc';ctx.fillRect(0,0,640,480)
            ctx.font='76px monospace';ctx.fillStyle='black'
            ctx.fillText('07002',200,265)
            return c.captureStream(10)
          }
        }""")
        click(p,'Scan tag')
        p.wait_for_function("document.querySelector('video').readyState>=2")
        click(p,'Read digits')
        expect(p.locator('[name=tag]')).to_have_value('07002')
        click(p,'Save & add another')
        expect(p.locator('[name=tag]')).to_be_focused()
        expect(p.locator('[name=tag]')).to_have_value('')
        p.goto(url+'/?desk=1')
        click(p,'Exhibits')
        assert '07002' in p.inner_text('main')
        click(p,'Correct 07002')
        fill(p,entry='Corrected quilt')
        click(p,'Review correction')
        expect(p.locator('main')).to_contain_text('Saved 07002')
        expect(p.locator('main')).to_contain_text('Corrected quilt')
        # Exceptions must not be reported as outstanding judging work.
        for state in ('Missing','Withdrawn'):
            fill(p,status=state,reason='Office drill')
            click(p,'Change status')
            expect(p.locator('[role=status]')).to_contain_text('Saved')
            click(p,'Books')
            expect(p.locator('main')).to_contain_text('07002 · '+state)
            expect(p.locator('main')).to_contain_text('0 unjudged')
            fill(p,result='Unjudged')
            expect(p.locator('main')).to_contain_text('0 exhibits')
            expect(p.get_by_text('Classes CSV',exact=True)).to_be_disabled()
            fill(p,result=state)
            for report in ('Classes CSV','Exhibitors CSV'):
                with p.expect_download() as download:
                    click(p,report)
                with download.value.path().open(encoding='utf-8-sig') as data:
                    totals=list(csv.DictReader(data))
                    assert len(totals)==1 and totals[0][state.lower()]=='1'
                    assert totals[0]['unjudged']=='0' and totals[0]['potentialUSD']=='0'
            click(p,'Exhibits')
        click(p,'Backups')
        with p.expect_download() as z:
            click(p,'Legacy ZIP')
        with zipfile.ZipFile(z.value.path()) as archive:
            assert b'Corrected quilt' in archive.read('show-day-v03.csv')
        q=profile('office',width,'/?workspace=local')
        click(q,'Backups')
        q.set_input_files('input[type=file]',str(z.value.path()) if z.value.path().suffix=='.zip' else
                          {'name':'test.zip','mimeType':'application/zip','buffer':z.value.path().read_bytes()})
        click(q,'Restore backup')
        expect(q.locator('[role=status]')).to_contain_text('Restored')
        expect(q.locator('main')).to_contain_text('Restored')
        p.context.close()
        q.context.close()
        print('Unified local UI',width,'passed',flush=True)

    # At the entry cap, normal history can exceed the shared restore limit.
    fixture=subprocess.check_output(['node','tools/rehearsal.js','--browser-fixture'])
    assert 6*1024**2 < len(fixture) < 12*1024**2
    large=profile('office',1280,'/')
    large.set_default_timeout(25000)
    click(large,'Backups')
    large.set_input_files('input[type=file]',{'name':'capacity.json','mimeType':'application/json','buffer':fixture})
    click(large,'Restore backup')
    expect(large.locator('[role=status]')).to_contain_text('Restored',timeout=25000)
    expect(large.locator('main')).to_contain_text('Local recovery only')
    with large.expect_download() as download:
        click(large,'Full backup')
    restored=json.loads(download.value.path().read_bytes())['data']
    assert restored['history'].pop()['action']=='recover'
    assert restored==json.loads(fixture)['data']
    large.reload()
    click(large,'Books')
    expect(large.locator('main')).to_contain_text('2500 exhibits · 150 exhibitors · $36 estimated',timeout=25000)
    with large.expect_download() as totals:
        click(large,'Classes CSV')
    with totals.value.path().open(encoding='utf-8-sig') as stream:
        classes=list(csv.DictReader(stream))
        assert len(classes)==6
        assert sum(int(c['entries']) for c in classes)==2500
        assert sum(int(c['noAward']) for c in classes)==2482
        assert sum(int(c['potentialUSD']) for c in classes)==36
    large.context.close()
    print('2,500 exhibits, complete local JSON recovery, reload and report passed',flush=True)

    # Upgrade the real v1 object-store layout in a fresh browser profile.
    old=browser.new_page()
    old.goto(url+'/workspace.css')
    old.evaluate('''() => new Promise((resolve,reject)=>{
        const q=indexedDB.open('showday-practice',1)
        q.onupgradeneeded=()=>{
          const s=q.result.createObjectStore('fair')
          s.put([{tag:'00123',person:'0001',fullname:'Legacy',address:'Here',division:'Open',
            group:'01 · Horticulture',section:'Vegetables',lot:'01 · Carrots',entry:'Carrot',description:'Sample',award:'First'}],'benewah')
          s.put(9,'revision')
        }
        q.onsuccess=()=>{q.result.close();resolve()}
        q.onerror=reject
    })''')
    old.goto(url+'/')
    click(old,'Books')
    expect(old.locator('main')).to_contain_text('00123 · First')
    expect(old.locator('header')).to_contain_text('r9')
    old.context.close()

    # Same identity and revision, different empty replacement database.
    switched=profile('pat')
    click(switched,'Check-in')
    fill(switched,tag='00075')
    switched.set_extra_http_headers({'x-profile':'pat','x-isolated':'yes'})
    click(switched,'Refresh')
    expect(switched.locator('[role=status]')).to_contain_text('Database replaced')
    expect(switched.locator('[name=tag]')).to_have_value('')
    switched.context.close()

    o=profile('office')
    click(o,'Maps')
    for kind,name in [('Building','Hall A'),('Table','Table 4'),('Table','Table 5'),('Booth','B2'),('Booth','B3')]:
        fill(o,kind=kind,name=name,directions='North door')
        if kind!='Building':
            fill(o,parent='Hall A')
        submit(o,'Add location')
    click(o,'Volunteers')
    times=dict(start='2099-08-01T10:00',end='2099-08-01T11:00')
    for who in ('dana','sam','lee'):
        fill(o,name=who,account=who,active=True,trained=True,group='Sewing',**times)
        if who=='sam':
            fill(o,start='2099-08-01T10:30')
        submit(o,'Add staff')
    click(o,'Judges')
    fill(o,name='Jo Reed',group='Sewing',**times)
    submit(o,'Add judge')
    click(o,'Schedule')
    fill(o,group='Sewing',section='Class 4 - Quilts',station='Table 4',
         response='Confirmed',published=True,claimable=True,**times)
    submit(o,'Create session')
    click(o,'Today')
    assert o.locator('.cards button').first.locator('strong').inner_text()=='1'
    print('A passed',flush=True)
    pat=profile('pat',360)
    rival=profile('alex',360)
    intake(rival)
    intake(pat)
    fill(pat,station='Table 4')
    expect(pat.locator('header')).to_contain_text('Draft')
    committed=[]
    def drop(route):
        response=route.fetch()
        assert response.ok
        assert 'decisions' not in response.json()
        assert len(response.json()['rows'])==1
        committed.append(response.json()['ack'])
        route.abort()
    pat.route('**/api/desk',drop,times=1)
    click(pat,'Review & save')
    expect(pat.locator('header')).to_contain_text('Checking save')
    assert 'Saved' not in pat.inner_text('header')
    assert pat.input_value('[name=tag]')=='07002'
    stored=pat.evaluate('JSON.stringify(localStorage)')
    assert committed[0]['operationId'] in stored
    assert all(x not in stored for x in ('Pat Sample','Only office','Private note','07002'))
    click(rival,'Review & save')
    expect(rival.locator('header')).to_contain_text('Needs review')
    assert rival.input_value('[name=tag]')=='07002'
    other=profile('office')
    before=other.evaluate("fetch('/api/desk').then(r=>r.json())")
    assert len(before['rows'])==1 and before['rows'][0]['tag']=='07002'
    assert len([x for x in before['history'] if x['action']=='save'])==1
    assert 'receipts' not in before
    click(other,'Maps')
    fill(other,kind='Building',name='Hall B',directions='South')
    submit(other,'Add location')
    # Same browser storage, different signed subject, then reopen as Pat.
    pat.set_extra_http_headers({'x-profile':'alex'})
    pat.reload()
    pat.wait_for_selector('h1')
    assert 'Saved' not in pat.inner_text('header')
    pat.set_extra_http_headers({'x-profile':'pat'})
    with pat.expect_response('**/api/receipt') as found:
        pat.reload()
    assert found.value.json()['ack']==committed[0]
    assert 'decisions' not in found.value.json()
    assert found.value.json()['revision']>committed[0]['revision']
    assert found.value.headers['cache-control']=='private, no-store'
    stamp=pat.evaluate('''a=>new Date(a.time).toLocaleString('en-US',
        {timeZone:'America/Los_Angeles',timeZoneName:'short'})''',committed[0])
    expect(pat.locator('header')).to_contain_text('Saved · '+stamp)
    assert pat.evaluate('localStorage.length')==0
    print('Lost response confirmed after account switch, restart and later write',flush=True)
    click(pat,'Exhibits')
    click(pat,'Correct 07002')
    fill(pat,description='Updated private note')
    submit(pat,'Review correction')
    expect(pat.locator('main')).to_contain_text('Updated private note')
    click(pat,'Check-in')
    fill(pat,tag='07002',person='101',entry='Duplicate',description='Test')
    click(pat,'Review & save')
    expect(pat.locator('main')).to_contain_text('Duplicate tag')
    assert pat.input_value('[name=tag]')=='07002'
    start=time.monotonic()
    click(o,'Refresh')
    expect(o.locator('.cards button').filter(has_text='Exhibits').locator('strong')).to_have_text('1')
    print('B passed, refresh ms',round((time.monotonic()-start)*1000),flush=True)
    sam,dana,lee=[profile(n,360) for n in ('sam','dana','lee')]
    for p in (sam,dana,lee):
        click(p,'Schedule')
        assert '10:00' in p.inner_text('main')
    click(sam,'Claim shift')
    expect(sam.locator('main')).to_contain_text('availability')
    submit(dana,'Claim shift')
    click(lee,'Claim shift')
    expect(lee.locator('main')).to_contain_text('Another desk')
    click(lee,'Refresh')
    expect(lee.locator('main')).to_contain_text('1 / 1')
    click(dana,'Judging')
    assert 'private note' not in dana.inner_text('body').lower()
    submit(dana,'Draft First')
    submit(dana,'Read back & submit')
    click(o,'Refresh')
    click(o,'Books')
    assert '07002 · Unjudged' in o.inner_text('main')
    click(o,'Review')
    click(o,'Decision history')
    expect(o.locator('main details')).to_contain_text('Draft · First')
    expect(o.locator('main details')).to_contain_text('Submitted · First')
    submit(o,'Return')
    click(dana,'Refresh')
    submit(dana,'Draft Second')
    submit(dana,'Read back & submit')
    click(o,'Refresh')
    submit(o,'Mark reviewed')
    submit(o,'Release class')
    click(o,'Books')
    with o.expect_download() as report:
        click(o,'Awards CSV')
    with report.value.path().open(encoding='utf-8-sig') as stream:
        rows=list(csv.DictReader(stream))
        assert len(rows)==1 and rows[0]['award']=='Second'
        assert 'fullname' not in rows[0] and 'address' not in rows[0]
    print('C–E passed',flush=True)
    click(o,'Maps')
    fill(o,station='Table 5')
    submit(o,'Preview move')
    click(dana,'Refresh')
    expect(dana.locator('main')).to_contain_text('Table 5')
    click(o,'Vendors')
    for name,response,booth,state in [('Prairie Thread','Confirmed','B2','Assigned'),('Guest','Invited','B3','Held')]:
        fill(o,name=name,response=response,arrived=state=='Assigned')
        submit(o,'Add vendor')
        card=o.locator('article').filter(has_text=name)
        fill(card,booth=booth,state=state)
        submit_card=card.get_by_text('Save reservation',exact=True)
        submit_card.click()
        expect(card).to_contain_text(booth+' · '+state)
    click(o,'Backups')
    expect(o.locator('main')).to_contain_text('Shared restore is disabled here')
    assert o.locator('input[type=file]').count()==0
    with o.expect_download() as backup:
        click(o,'Full backup')
    data=backup.value.path().read_bytes()
    exported=json.loads(data)['data']
    assert len(exported['decisions'])==7
    assert exported['history'][-1]['action']=='reserve'
    target=profile('office',isolated=True)
    click(target,'Backups')
    target.set_input_files('input[type=file]',{'name':'test.json','mimeType':'application/json','buffer':data})
    submit(target,'Restore backup')
    click(target,'Books')
    assert '07002 · Second' in target.inner_text('main')
    print('F–G passed, full bytes',len(data),flush=True)
    for name in ('unknown','expired'):
        denied=browser.new_page(extra_http_headers={'x-profile':name})
        denied.goto(url+'/?shared=1&desk=1')
        expect(denied.locator('body')).to_contain_text('Access denied')
    click(pat,'Refresh')
    expect(pat.locator('main')).to_contain_text('Tag found')
    fill(pat,tag='07005')
    attempts=[]
    pat.on('request',lambda r: attempts.append(r.post_data_json['operationId'])
           if r.url.endswith('/api/desk') and r.method=='POST' else None)
    pat.route('**/api/desk',lambda r:r.abort())
    click(pat,'Review & save')
    expect(pat.locator('main')).to_contain_text('Outcome unknown')
    assert pat.input_value('[name=tag]')=='07005'
    assert pat.evaluate('indexedDB.databases().then(x=>x.length)')==0
    pat.unroute('**/api/desk')
    click(pat,'Refresh')
    expect(pat.locator('main')).to_contain_text('Draft retained')
    assert pat.input_value('[name=tag]')=='07005'
    expect(pat.locator('header')).to_contain_text('Paper log required')
    assert 'Saved' not in pat.inner_text('header')
    assert len(attempts)==1
    fill(pat,description='Changed intent')
    click(pat,'Review & save')
    expect(pat.locator('header')).to_contain_text('Needs review')
    assert len(attempts)==1
    fill(pat,description='Test')
    submit(pat,'Review & save')
    assert attempts==[attempts[0]]*2
    click(o,'Refresh')
    expect(o.locator('main')).not_to_have_attribute('inert','')
    editor=profile('pat')
    click(editor,'Exhibits')
    click(editor,'Correct 07002')
    editor.locator('form:has([name=tag]) [name=tag]').fill('07009')
    click(editor,'Review correction')
    expect(editor.locator('main')).to_contain_text('administrator')
    click(o,'Exhibits')
    click(o,'Correct 07002')
    o.locator('form:has([name=tag]) [name=tag]').fill('07009')
    submit(o,'Review correction')
    expect(o.locator('main')).to_contain_text('07009')
    blocked=profile('alex',360)
    click(blocked,'Check-in')
    fill(blocked,tag='08000',person='101',entry='Other',description='Test')
    blocked.evaluate('() => {Storage.prototype.setItem=()=>{throw Error()}}')
    posts=[]
    blocked.on('request',lambda r: posts.append(r.url) if r.method=='POST' else None)
    click(blocked,'Review & save')
    expect(blocked.locator('header')).to_contain_text('Paper log required')
    assert not posts
    print('Blocked send, same-ID retry, protected edit and storage fallback passed',flush=True)
    # Access can expire with a private view and an edit open.
    click(editor,'Refresh')
    expect(editor.locator('main')).to_contain_text('Pat Sample')
    editor.route('**/api/desk',lambda route:route.fulfill(status=302,headers={'Location':'/api/login'}))
    click(editor,'Refresh')
    expect(editor.locator('header')).to_contain_text('Access denied')
    assert 'Pat Sample' not in editor.content()
    assert editor.locator('nav button,main form').count()==0
    assert not errors, errors

with subprocess.Popen(['node','tests/loopback.js'],stdout=subprocess.PIPE,text=True) as server:
    try:
        origin=server.stdout.readline().strip()
        assert origin.startswith('http://127.0.0.1:')
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
            rehearsal(browser,origin)
            browser.close()
    finally:
        server.terminate()
