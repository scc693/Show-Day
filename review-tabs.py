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
    expect(q.locator('dialog')).not_to_be_visible()
    click('Refresh')
    expect(p.locator('main')).to_contain_text('2029-01-01')
    print('Stale tab silently overwrote 2028 window with 2029')
    assert not errors,errors
    browser.close()
