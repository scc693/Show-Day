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
        assert page.inner_text("mark") == "ALPHA v0.1"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.click("#save")
        page.select_option("#tag", "DEMO-101")
        page.click("#save")
        assert "already" in page.inner_text("#status")
        assert page.inner_text("#count") == "1"
        page.click("#entries button")
        page.select_option("#group", index=1)
        page.select_option("#section", index=1)
        page.select_option("#lot", index=1)
        page.click("#save")
        page.reload()
        assert "Scarf" in page.inner_text("#entries")
        with page.expect_download() as download:
            page.click("#export")
        with download.value.path().open(encoding="utf-8-sig",newline="") as f:
            assert list(csv.reader(f)) == [["Sample tag","Class","Section","Lot"],
                ["DEMO-101","02 · Home arts","Textiles","02 · Scarf"]]
        page.once("dialog", lambda d:d.accept())
        page.click("#reset")
        page.reload()
        assert page.inner_text("#count") == "0"
        print(width, "passed")
    browser.close()
