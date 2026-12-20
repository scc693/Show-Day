import csv
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv)>1 else Path("public/index.html").resolve().as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for width in (360,1280):
        page = browser.new_page(viewport={"width":width,"height":800})
        page.goto(url)
        assert page.inner_text("mark") == "ALPHA v0.2"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.set_default_timeout(4000)
        page.click("#save")
        page.wait_for_selector("#entries button")
        page.fill("#tag","07002")
        page.click("#save")
        assert "already" in page.inner_text("#status")
        page.fill("#tag","07003")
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
        page.once("dialog",lambda d:d.accept())
        page.click("#reset")
        page.wait_for_function("document.querySelector('#count').innerText==='0'")
        print(width,"passed")
    browser.close()
