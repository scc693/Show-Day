"""Local rehearsal. Intercept every browser request, including the visitor page."""
import http.server
import threading
from functools import partial
from playwright.sync_api import sync_playwright, expect

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0),
    partial(http.server.SimpleHTTPRequestHandler, directory='public'))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    ctx = browser.new_context()
    ctx.set_default_timeout(3500)
    errors = []
    def guard(route):
        req = route.request
        if not req.url.startswith(url) or req.resource_type in ['fetch', 'xhr']:
            errors.append(req.url)
            route.abort()
        else:
            route.continue_()
    ctx.route('**/*', guard)
    ctx.on('page', lambda tab: tab.on('pageerror', lambda e: errors.append(str(e))))
    p = ctx.new_page()
    def click(name, tab=p):
        tab.get_by_role('button', name=name, exact=True).first.click()
    def fill(data, tab=p):
        for key, value in data.items():
            el = tab.locator(f'dialog [name="{key}"]')
            if el.evaluate('e=>e.tagName') == 'SELECT':
                el.select_option(label=value)
            else:
                el.fill(value)
    def save():
        click('Save')
        expect(p.locator('dialog')).not_to_be_visible()
    def add(data):
        click('Add record')
        fill(data)
        save()
    p.goto(url+'?suite')
    click('Set up a fair')
    fill(dict(name='Pine rehearsal', edition='2027', zone='America/Los_Angeles'))
    click('Create fair')
    click('Administration')
    q=ctx.new_page()
    q.goto(url+'?suite')
    click('Administration',q)
    click('Schedule window',q)
    click('Schedule window')
    fill(dict(start='2028-01-01T12:00',end='2028-01-03T12:00'))
    save()
    expect(p.locator('main')).to_contain_text('2028-01-01')
    q.locator('dialog [name=start]').fill('2029-01-01T12:00')
    q.locator('dialog [name=end]').fill('2029-01-03T12:00')
    click('Save',q)
    expect(q.locator('dialog [role=alert]')).to_contain_text('Refresh')
    click('Refresh')
    expect(p.locator('main')).to_contain_text('2028-01-01')
    print('Stale schedule rejected')
    ctx.set_default_timeout(60000)
    p.evaluate("""async ()=>{
      const vault=await import('./vault.js')
      const {command}=await import('./core/domain.js')
      const {append,sync}=await import('./core/replica.js')
      await vault.update(sessionStorage.getItem('suite-id'),pair=>{
        for(let i=0;i<25;i++){
          const fields={name:'Test '+i,owner:'Sam',expiry:'2029-01-01',reference:'Sample'}
          const file={name:'sample.txt',base64:btoa(String.fromCharCode(65+i).repeat(1048576))}
          const cmd=command(pair.cloud.head,{type:'add',module:'documents',fields,file})
          append(pair.cloud,{cmd,ctx:{host:'cloud',account:'practice',now:Date.now()}})
        }
        sync(pair)
      })
    }""")
    with p.expect_download(timeout=60000) as backup:
        click('Save backup')
    path=backup.value.path()
    assert path.stat().st_size>32*1024*1024
    click('Recover a copy')
    p.locator('dialog input[type=file]').set_input_files(path)
    click('Verify and recover')
    expect(p.locator('h1')).to_have_text('Recovered · Pine rehearsal',timeout=60000)
    assert p.evaluate("""async ()=>{
      const vault=await import('./vault.js')
      const pair=await vault.read(sessionStorage.getItem('suite-id'),true)
      const files=pair.cloud.head.rows.filter(r=>r.file)
      return files.length===25&&files.every((r,i)=>atob(r.file.base64)===String.fromCharCode(65+i).repeat(1048576))
    }""")
    print('Large download recovered with identical attachments')
    assert not errors,errors
    browser.close()
