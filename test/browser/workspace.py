"""Run against the local browser entry point with Python Playwright and Chromium."""
import json
import os
import shutil
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

port = int(os.environ.get("EDITOR_TEST_PORT", "3000"))
origin = f"http://localhost:{port}"
artist = {"name": "示例", "intro": "fixture", "links": ""}
db = {
    "version": 7, "repo": "fixture", "head": {"sha": "abc"},
    "data": [{"namespace": "artist", "count": 1, "frontMatters": {
        "key": "artist", "name": "艺术家", "description": "测试"
    }, "data": {"example": artist}}],
}
writes = []


def intercept(route):
    req = route.request
    url = urlsplit(req.url)
    if url.hostname == "localhost" and url.port == port:
        route.continue_()
        return
    status, data = 200, {}
    headers = {"etag": '"abc"', "access-control-expose-headers": "etag"}
    if url.hostname == "github.com" and url.path == "/login/oauth/authorize":
        query = parse_qs(url.query, keep_blank_values=True)
        assert query["redirect_uri"] == [origin + "/assets/callback.html"]
        callback = query["redirect_uri"][0] + "?" + urlencode({"state": query["state"][0], "code": "fixture"})
        route.fulfill(content_type="text/html", body="<script>location.replace(" + json.dumps(callback) + ")</script>")
        return
    if url.hostname == "ehtt.fly.dev" and url.path == "/auth/fixture":
        data = {"token": "fixture"}
    elif url.hostname == "ehtt.fly.dev" and url.path.startswith("/database"):
        if req.method in ("PUT", "POST"):
            writes.append((req.method, url.path, url.query, req.headers, req.post_data_json))
            data = req.post_data_json
        elif url.path.endswith("/blame"):
            data = {"complete": True, "commits": []}
        elif req.method == "HEAD" and url.path.endswith("/new%20example"):
            status = 404
    elif url.hostname == "api.github.com" and url.path.endswith("/latest"):
        data = {"target_commitish": "abc"}
    elif url.hostname == "api.github.com" and url.path.endswith("/release"):
        data = {"commit": {"sha": "abc"}}
    elif url.hostname == "api.github.com" and url.path == "/user":
        data = {"name": "Fixture"}
    elif url.hostname == "cdn.jsdelivr.net" and url.path.endswith("/db.raw.json"):
        data = db
    else:
        data = {"tags": []}
    route.fulfill(status=status, json=data, headers=headers)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"),
        args=["--no-sandbox"],
    )
    context = browser.new_context(service_workers="block")
    context.route("**/*", intercept)
    page = context.new_page()
    page.set_default_timeout(12000)
    page.goto(origin + "/")
    expect(page).to_have_url(origin + "/list/all")
    expect(page.get_by_text("示例", exact=True)).to_be_visible()
    page.get_by_role("searchbox").press_sequentially("example", delay=15)
    expect(page.get_by_role("searchbox")).to_have_value("example")
    page.get_by_label("图片显示").select_option("no-r18")
    page.get_by_label("命名空间").select_option("artist")
    page.get_by_role("button", name="原始标签").click()
    page.get_by_label("每页").select_option("25")
    page.reload()
    stored = parse_qs(urlsplit(page.url).query)
    assert stored == {"search": ["example"], "showImg": ["no-r18"], "sortBy": ["raw"],
                      "sortDirection": ["asc"], "pageSize": ["25"], "pageIndex": ["0"]}, stored
    expect(page.get_by_role("searchbox")).to_have_value("example")
    expect(page.locator("th[aria-sort=ascending]")).to_contain_text("原始标签")
    page.get_by_role("link", name="编辑", exact=True).click()
    expect(page.locator("#tag-name")).to_have_value("示例")
    expect(page.get_by_role("button", name="提交", exact=True)).to_be_disabled()
    page.get_by_role("button", name="加载").click()
    expect(page.get_by_text("暂无编辑日志。")).to_be_visible()
    page.go_back()
    expect(page.get_by_role("searchbox")).to_have_value("example")
    page.go_forward()
    expect(page.locator("#tag-name")).to_have_value("示例")
    page.get_by_role("button", name="登录").click()
    expect(page.get_by_role("button", name="Fixture")).to_be_visible()
    page.reload()
    page.locator("#tag-name").fill("修改示例")
    page.get_by_role("button", name="提交", exact=True).click()
    expect(page.get_by_text("更改已提交")).to_be_visible()
    page.goto(origin + "/edit/a/*new?raw=new%20example&name=copy")
    expect(page.locator("#tag-name")).to_have_value("copy")
    expect(page).to_have_url(origin + "/edit/artist/*new?raw=new%20example&name=copy")
    page.get_by_role("button", name="重置").click()
    expect(page.locator("#tag-name")).to_have_value("")
    page.locator("#tag-raw").fill("new example")
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#tag-name").fill("新示例")
    page.get_by_role("button", name="预览", exact=True).click()
    expect(page.locator(".preview-pane")).to_contain_text("新示例")
    page.get_by_role("button", name="提交", exact=True).click()
    expect(page.get_by_text("更改已提交")).to_be_visible()
    assert [(m, path, query, body["name"]) for m, path, query, _, body in writes] == [
        ("PUT", "/database/artist/example", "format=raw.json", "修改示例"),
        ("POST", "/database/artist/new%20example", "format=raw.json", "新示例"),
    ], writes
    for _, _, _, headers, body in writes:
        assert headers["authorization"] == "Bearer fixture"
        assert headers["if-match"] == '"abc"'
        assert set(body) == {"name", "intro", "links"}
    page.goto(origin + "/edit/rows/artist")
    expect(page.get_by_role("link", name="提交 ISSUE 讨论")).to_be_visible()
    expect(page.get_by_role("button", name="提交", exact=True)).to_be_disabled()
    page.get_by_role("link", name="以此为模板新建").click()
    expect(page.locator("#tag-raw")).to_have_value("artist")
    matrix_path = origin + "/edit/artist;view=1/example;source=tag?name=matrix#preview"
    page.goto(matrix_path)
    expect(page.locator("#tag-raw")).to_have_value("example")
    expect(page.locator("#tag-name")).to_have_value("matrix")
    expect(page).to_have_url(matrix_path)
    page.goto(origin + "/list/artist/?search=example#results")
    expect(page).to_have_url(origin + "/list/artist?search=example#results")
    expect(page.get_by_role("searchbox")).to_have_value("example")
    for route, target in [("/list", "/list/all"), ("/other/path", "/list/all"),
                          ("/edit", "/edit/artist/*new"), ("/edit/group", "/edit/group/*new"),
                          ("/edit/artist//x", "/edit/artist/*new"),
                          ("/edit/temp/example", "/edit/invalid")]:
        page.goto(origin + route)
        expect(page).to_have_url(origin + target)
    expect(page.get_by_role("heading", name="无法识别的命名空间")).to_be_visible()
    browser.close()
    print("Passed catalog, editor, mock PUT/POST, mobile preview, history and deep links.")
