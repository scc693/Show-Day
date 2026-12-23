import csv
import os
import sys
from contextlib import ExitStack
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import zipfile
from playwright.sync_api import sync_playwright

with ExitStack() as stack:
    if len(sys.argv)>1:
        raise SystemExit("Run against the isolated local server only.")
    server=stack.enter_context(ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory="public")))
    Thread(target=server.serve_forever,daemon=True).start()
    stack.callback(server.shutdown)
    url="http://127.0.0.1:"+str(server.server_port)
    pw=stack.enter_context(sync_playwright())
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for width in (360,1280):
        page = browser.new_page(viewport={"width":width,"height":800})
        page.set_default_timeout(6000)
        page.goto(url)
        page.get_by_role("dialog",name="Start with Today").wait_for()
        for _ in range(5):
            page.get_by_role("button",name="Next",exact=True).click()
        page.get_by_role("button",name="Finish",exact=True).click()
        page.get_by_role("button",name="Volunteer view",exact=True).first.click()
        tile=page.locator('.tile[data-do="Check-in"]')
        assert tile.evaluate("e=>getComputedStyle(e).backgroundColor!==getComputedStyle(e).color")
        tile.click()
        page.fill("#tag","Q-101")
        page.select_option("#entry select",label="D Paper Pieced")
        page.click("#save")
        page.get_by_text("✓ Q-101 checked in",exact=True).wait_for()
        page.reload()
        page.get_by_role("button",name="Exhibits",exact=True).click()
        assert "Q-101" in page.inner_text("main")
        page.locator('nav a[href="/?desk=1"]').click()
        page.wait_for_selector("#check #save")
        assert page.inner_text("mark") == "ALPHA v0.3.5"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.set_default_timeout(4000)
        page.wait_for_selector("#save")
        page.select_option("#group","Baking")
        page.fill("#entry","Rolls")
        page.fill("#description","Four samples")
        page.click("#save")
        page.wait_for_selector("#entries button")
        page.fill("#entry","Bread")
        page.fill("#description","Sample loaf")
        page.fill("#tag","07002")
        page.click("#save")
        assert "already" in page.inner_text("#status")
        page.fill("#tag","07003")
        page.select_option("#lot","4 · Rye Bread")
        page.click("#save")
        page.wait_for_function("document.querySelector('#count').innerText==='2'")
        assert '07002' in page.inner_text("#linked")
        page.click("#blind")
        assert 'Sample A' not in page.inner_text("body")
        page.fill("#number","09999")
        page.click("#lookup button:first-of-type")
        assert not page.is_visible("#exhibit")
        page.evaluate("""() => {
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
        page.click("#start")
        page.wait_for_function("document.querySelector('video').readyState>=2")
        page.click("#grab")
        page.wait_for_selector("#exhibit")
        assert page.inner_text("#code")=="Tag 07002"
        page.click("#awards button:first-child")
        page.wait_for_selector("text=Saved on this device")
        page.reload()
        page.wait_for_selector("#entries button")
        page.click("#blind")
        page.fill("#number","07002")
        page.click("#lookup button:first-of-type")
        assert page.inner_text("#awards [aria-pressed=true]")=="First"
        page.click("#desk")
        page.click("#entries button >> nth=0")
        page.fill("#entry","Sample correction")
        page.click("#save")
        page.wait_for_selector("text=07003 corrected.")
        with page.expect_download() as download:
            page.click("#export")
        with download.value.path().open(encoding="utf-8-sig",newline="") as f:
            data=list(csv.DictReader(f))
            assert data[0]['entry']=='Sample correction' and data[1]['award']=='First'
        page.click("#reports")
        assert "1 unjudged" in page.inner_text("#totals")
        assert page.locator("#tables tbody tr").count()==2
        page.click("#back")
        page.fill("#search","07002")
        assert page.locator("article").count()==1
        page.get_by_role("button",name="Edit exhibitor").click()
        page.fill("#newName","Sample B")
        page.click("#profile button:first-of-type")
        page.wait_for_selector("#personDialog",state="hidden")
        page.fill("#search","Sample B")
        assert page.locator("article").count()==2
        page.fill("#search","07002")
        page.get_by_role("button",name="Correct",exact=True).click()
        page.fill("#tag","07004")
        page.once("dialog",lambda d:d.dismiss())
        page.click("#save")
        assert "First" in page.inner_text("#entries")
        page.once("dialog",lambda d:d.accept())
        page.click("#save")
        page.wait_for_function("document.querySelector('#status').textContent.includes('Result cleared')")
        page.fill("#search","")
        assert "Unjudged" in page.inner_text("article:first-child")
        page.click("#backups summary")
        page.once("dialog",lambda d:d.accept())
        with page.expect_download() as archive:
            page.click("#zip")
        with zipfile.ZipFile(archive.value.path()) as z:
            assert b'Sample B' in z.read('show-day-v03.csv')
        page.once("dialog",lambda d:d.accept())
        page.click("#reset")
        page.wait_for_function("document.querySelector('#count').innerText==='0'")
        page.set_input_files("#file",{"name":"original.zip","mimeType":"application/zip","buffer":archive.value.path().read_bytes()})
        page.once("dialog",lambda d:d.accept())
        page.click("#restore")
        page.wait_for_function("document.querySelector('#count').innerText==='2'")
        page.reload()
        page.wait_for_selector("article")
        assert '07004' in page.inner_text("#entries") and 'Sample B' in page.inner_text("#entries")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.context.close()
        print(width,"passed")
    # A denied refresh must remove old reports as well as visible entries.
    shared=browser.new_page()
    shared.set_default_timeout(6000)
    sample=dict(tag="07002",person="001",fullname="Private Sample",address="Test Lane",
                division="Adult",group="Baking",section="Class 1 - Bread/Yeast",lot="4 · Rye Bread",
                entry="Bread",description="Practice",award="")
    shared.route("**/api/desk",lambda route: route.fulfill(json=dict(role="admin",revision=1,rows=[sample])))
    shared.goto(url+"/?shared=1")
    shared.click("#reports")
    assert "Private Sample" in shared.inner_text("#tables")
    shared.route("**/api/desk",lambda route: route.fulfill(status=403,json=dict(error="Access denied")))
    shared.once("dialog",lambda d:d.accept())
    shared.click("#refresh")
    shared.wait_for_selector("#signin")
    assert "Private Sample" not in shared.content()
    assert shared.locator("#entries,#book,#personDialog,#backups").count()==0
    browser.close()
