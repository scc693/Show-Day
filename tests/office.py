from playwright.sync_api import sync_playwright
import threading,http.server,os
os.chdir('public')
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),http.server.SimpleHTTPRequestHandler)
threading.Thread(target=s.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{s.server_port}/'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def guard(r):
  if not r.request.url.startswith(url): errors.append(r.request.url);r.abort()
  else:r.continue_()
 p.route('**/*',guard)
 p.goto(url)
 p.wait_for_selector('.card',timeout=3000)
 assert not errors,errors
 p.set_default_timeout(3000)
 def click(name):p.get_by_role('button',name=name,exact=True).click()
 def toggle(name,mode='on'):
  click('Turn '+name+' '+mode)
  click('Confirm')
 click('Modules')
 for name in ['Rentals','Events','Personnel','Projects','Maintenance','Vehicles']:toggle(name)
 def add(values):
  click('Add record')
  for i,v in enumerate(values):p.locator('dialog input').nth(i).fill(v)
  click('Save')
 for name,fields in [('Personnel',['Pat','Gate','2027-08-01']),('Projects',['Paint','Pat','2027-08-02']),('Vehicles',['Truck','Van','34']),('Maintenance',['Truck','Oil','2027-08-03'])]:
  click(name)
  add(fields)
  p.get_by_text(fields[1],exact=False).first.wait_for()
 click('Rentals')
 add(['Meeting','Pat','2027-08-01T10:00','2027-08-01T12:00'])
 click('Modules')
 toggle('Rentals','off')
 toggle('Exhibits','off')
 p.reload()
 click('Events')
 add(['Concert','Alex','2027-08-01T11:00','2027-08-01T13:00'])
 p.get_by_text('Already booked.',exact=False).wait_for()
 p.locator('[name=start]').fill('2027-08-01T12:00')
 click('Save')
 click('Cancel booking')
 click('Confirm')
 p.get_by_text('Events · Cancelled').wait_for()
 p.locator('.role select').select_option(index=1)
 assert p.locator('h1').inner_text()=='Fair map'
 p.locator('.role select').select_option(index=0)
 p.locator('.fair select').select_option(index=1)
 assert p.locator('h1').inner_text()=='Exhibits'
 assert not p.locator('[data-do="nav:Events"]').count()
 click('Modules')
 toggle('Events')
 click('Events')
 p.get_by_text('No records yet.').wait_for()
 p.goto(url+'?shared')
 p.get_by_text('Skunkworks requires',exact=False).wait_for()
 assert not errors,errors
