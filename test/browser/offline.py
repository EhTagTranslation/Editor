"""Run against the production static server, after building the frontend."""
import os
import shutil
from playwright.sync_api import sync_playwright, expect

origin = "http://localhost:" + str(int(os.environ.get("EDITOR_TEST_PORT", "3100")))
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"),
        args=["--no-sandbox", "--disable-background-networking", "--no-proxy-server",
              "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"])
    context = browser.new_context()
    page = context.new_page()
    callback = page.request.get(origin + "/assets/callback.html")
    assert callback.ok and "opener.postMessage" in callback.text()
    page.goto(origin + "/favicon.svg")
    page.evaluate("() => caches.open('ehtag-editor-previous-deployment').then(() => true)")
    page.goto(origin + "/edit/invalid")
    page.evaluate("() => navigator.serviceWorker.ready")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    assert page.evaluate("typeof Zone === 'undefined' && !document.querySelector('[ng-version]')")
    assert page.evaluate("async () => !(await caches.keys()).includes('ehtag-editor-previous-deployment')")
    context.set_offline(True)
    page.goto(origin + "/edit/artist/a.b")
    expect(page.locator("#tag-raw")).to_have_value("a.b")
    expect(page.get_by_role("button", name="提交", exact=True)).to_be_disabled()
    page.goto(origin + "/edit/invalid")
    expect(page.get_by_role("heading", name="无法识别的命名空间")).to_be_visible()
    browser.close()
    print("Passed production worker activation and offline deep-link navigation.")
