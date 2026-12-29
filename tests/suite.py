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
    click('Facilities')
    add(dict(name='North hall', details='At the blue gate', published='Published'))
    click('Events')
    add(dict(name='Exhibition',start='2027-08-10T10:00',end='2027-08-10T12:00',published='Published'))
    click('Administration')
    click('Schedule window')
    save()
    click('Transfer to site')
    click('Confirm')
    click('Disconnect')
    click('Confirm')
    expect(p.locator('header')).to_contain_text('site offline')
    with p.expect_popup() as popup:
        p.get_by_text('Visitor guide',exact=False).click()
    visitor = popup.value
    expect(visitor.locator('main')).to_contain_text('Exhibition')
    click('Request a rental',visitor)
    fill(dict(name='Renter',contact='Private detail',reason='Reunion',start='2027-08-10T12:00',end='2027-08-10T16:00'),visitor)
    click('Send request',visitor)
    expect(visitor.locator('output')).to_contain_text('Staff approval')
    expect(visitor.locator('main')).not_to_contain_text('Private detail')
    visitor.close()
    p.bring_to_front()
    click('Refresh')
    click('Reconnect')
    click('Confirm')
    click('Return to cloud')
    click('Confirm')
    expect(p.locator('header')).to_contain_text('cloud')
    click('Rentals')
    expect(p.locator('main')).to_contain_text('Requested')
    click('Held')
    click('Confirm')
    expect(p.locator('em')).to_have_text('Held')
    click('Admissions')
    add(dict(code='Pass-1',validFrom='2025-01-01',validTo='2030-01-01'))
    click('Print pass')
    expect(p.locator('dialog svg')).to_have_count(1)
    token = p.locator('dialog svg').get_attribute('aria-label').split()[1]
    click('Close')
    p.locator('#scan input').fill(token)
    click('Admit')
    expect(p.locator('em')).to_have_text('Used')
    click('Administration')
    with p.expect_download() as backup:
        click('Save backup')
    click('Recover a copy')
    p.locator('dialog input[type=file]').set_input_files(backup.value.path())
    click('Verify and recover')
    expect(p.locator('h1')).to_have_text('Recovered · Pine rehearsal')
    click('Administration')
    click('New fair')
    fill(dict(name='Cedar rehearsal',profile='Essentials'))
    click('Create fair')
    expect(p.locator('h1')).to_have_text('Cedar rehearsal')
    expect(p.locator('nav')).not_to_contain_text('Rentals')
    p.reload()
    expect(p.locator('h1')).to_have_text('Cedar rehearsal')
    p.locator('#org').select_option(label='Pine rehearsal')
    click('Rentals')
    expect(p.locator('em')).to_have_text('Held')
    click('Agreement')
    fill(dict(value='Contract A'))
    click('Confirm')
    expect(p.locator('em')).to_have_text('Agreement')
    click('Overview')
    p.locator('#find').fill('Reunion')
    click('Rentals · Renter')
    expect(p.locator('article.highlight')).to_have_count(1)
    click('Archive')
    click('Import backup')
    fill(dict(year='2026'))
    csv = ('tag,division,group,section,lot,entry,description,person,fullname,address,award\r\n'
           '07002,Open,01 · Horticulture,Fruit,01 · Apples,Apple,Red,001,Sample,Practice,\r\n')
    p.locator('dialog input[type=file]').set_input_files(dict(name='lab.csv',mimeType='text/csv',buffer=csv.encode()))
    click('Import')
    click('Search archive')
    expect(p.locator('#matches')).to_contain_text('07002')
    click('Administration')
    click('Manage account')
    fill(dict(account='Gate 1',role='Gate attendant'))
    save()
    p.locator('#actor').select_option(value='Gate 1')
    expect(p.locator('nav')).not_to_contain_text('Archive')
    expect(p.locator('nav')).not_to_contain_text('Administration')
    click('Admissions')
    expect(p.locator('main')).not_to_contain_text('Price')
    p.set_viewport_size({'width':390,'height':844})
    assert p.evaluate('document.documentElement.scrollWidth<=390')
    p.goto(url+'?suite&shared')
    expect(p.locator('body')).to_contain_text('Skunkworks requires')
    assert not errors,errors
    browser.close()
