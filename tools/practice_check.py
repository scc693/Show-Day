"""Practice only. Fulfill every browser request from local source files."""
import json
import os
import re
import subprocess
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

origin = 'http://127.0.0.1:8173'
fixture = subprocess.check_output(['node', 'tools/rehearsal.js', '--browser-fixture'])
requests, errors = [], []


def guard(route):
    url = route.request.url
    requests.append(url)
    if route.request.method != 'GET' or not url.startswith(origin + '/'):
        errors.append('unexpected network request')
        return route.abort()
    name = url[len(origin)+1:] or 'index.html'
    if not re.fullmatch(r'[a-z0-9_-]+\.(js|css|html)', name):
        errors.append('unexpected asset')
        return route.abort()
    route.fulfill(path=Path('public') / name)


def page(width):
    p = browser.new_page(viewport={'width': width, 'height': 800}, service_workers='block')
    p.context.route('**/*', guard)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('dialog', lambda d: d.accept())
    p.set_default_timeout(20000)
    p.goto(origin)
    p.get_by_text('Backups', exact=True).first.click()
    return p


def restore(p, name, data):
    p.set_input_files('input[type=file]', {'name': name, 'mimeType': 'application/octet-stream', 'buffer': data})
    p.get_by_text('Restore backup', exact=True).click()
    expect(p.locator('[role=status]')).to_contain_text('Restored', timeout=20000)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    source = page(1280)
    restore(source, 'capacity.json', fixture)
    with source.expect_download() as export:
        source.get_by_text('Compressed backup', exact=True).click()
    packed = export.value.path().read_bytes()
    assert packed.startswith(b'SDZ1')
    target = page(390)
    restore(target, 'capacity.sdz', packed)
    with target.expect_download() as export:
        target.get_by_text('Full backup', exact=True).click()
    actual = json.loads(export.value.path().read_bytes())['data']
    for _ in range(2):
        assert actual['history'].pop()['action'] == 'recover'
    assert actual == json.loads(fixture)['data']
    target.reload()
    target.get_by_text('Books', exact=True).first.click()
    expect(target.locator('main')).to_contain_text('2500 exhibits · 150 exhibitors · $36 estimated', timeout=20000)
    browser.close()
assert not errors, errors
print(len(requests), 'local assets, zero API calls, desktop to mobile recovery passed')
