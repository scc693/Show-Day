"""Audit the practice browser over a disposable local HTTP server."""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


def audit(root):
    requests = []

    class Handler(SimpleHTTPRequestHandler):
        def log_request(self, code="-", size="-"):
            requests.append((self.command, self.path, int(code)))

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=root)) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch()
                for width in (360, 1280):
                    context = browser.new_context(
                        service_workers="block", viewport={"width": width, "height": 800}
                    )
                    network = []

                    def guard(route):
                        url = route.request.url
                        network.append(url)
                        if url.startswith(origin + "/"):
                            route.continue_()
                        else:
                            route.abort()

                    context.route("**/*", guard)
                    page = context.new_page()
                    page.goto(origin)
                    page.locator("header").get_by_text("Local", exact=False).wait_for()
                    page.get_by_role("button", name="Refresh").click()
                    blocked = page.evaluate("fetch('/api/revision').then(() => false, () => true)")
                    assert blocked, "Practice CSP allowed a fetch"
                    boundary = len(requests)
                    page.goto(origin + "/?shared=1")
                    page.get_by_text("Skunkworks requires local practice.", exact=False).wait_for()
                    assert not any(path == "/workspace.js" for _, path, _ in requests[boundary:])
                    assert all(url.startswith(origin + "/") for url in network), network
                    assert all(method == "GET" and not path.startswith("/api/") for method, path, _ in requests), requests
                    context.close()
                browser.close()
            print(f"Practice audit passed at 360 and 1280 px. {len(requests)} loopback asset requests, zero API requests")
        finally:
            server.shutdown()


if __name__ == "__main__":
    audit(Path(sys.argv[1] if len(sys.argv) > 1 else "public").resolve())
