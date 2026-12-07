"""Run against the local browser entry point with Python Playwright and Chromium."""
import json
import os
import re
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
blame_requests = []
blame_responses = []
history_fixture = {
    "complete": True,
    "commits": [{
        "sha": "68fbe0c" + "a" * 33,
        "message": "添加示例及详细说明\n\n附加说明\n\n| Version | Link |\n| --- | --- |\n| r1 | [pixiv](https://www.pixiv.net/) |\n\n<script>alert(1)</script>",
        "author": {"name": "Translator", "email": "123+translator@users.noreply.github.com",
                   "when": "2024-01-14T23:11:40Z"},
        "committer": {"name": "Bot", "email": "123+fixture-bot@users.noreply.github.com",
                      "when": "2024-01-14T23:11:41Z"},
    }, {
        "sha": "78b3525" + "b" * 33,
        "message": "没有 GitHub 身份的作者",
        "author": {"name": "Plain Author", "email": "plain@example.invalid", "when": "2024-01-13T00:00:00Z"},
        "committer": {"name": "Plain Author", "email": "plain@example.invalid", "when": "2024-01-13T00:00:00Z"},
    }],
}


def intercept(route):
    req = route.request
    url = urlsplit(req.url)
    if url.hostname == "localhost" and url.port == port:
        route.continue_()
        return
    if url.hostname == "images.example.invalid" and url.path == "/fixture.svg":
        route.fulfill(content_type="image/svg+xml",
                      body='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#5839a8"/></svg>')
        return
    status, data = 200, {}
    headers = {"etag": '"abc"', "access-control-expose-headers": "etag"}
    if url.hostname == "github.com" and url.path == "/login/oauth/authorize":
        query = parse_qs(url.query, keep_blank_values=True)
        assert query["redirect_uri"] == [origin + "/assets/callback.html"]
        callback = query["redirect_uri"][0] + "?" + urlencode({"state": query["state"][0], "code": "fixture"})
        route.fulfill(content_type="text/html", body="<script>location.replace(" + json.dumps(callback) + ")</script>")
        return
    if url.hostname == "api.e-hentai.org" and url.path == "/api.php" and req.method == "POST":
        payload = req.post_data_json
        data = {"tags": {
            "1": {"ns": "artist", "tn": "deep diver"},
            "2": {"ns": "artist", "tn": "deep alias", "mid": 3, "mns": "artist", "mtn": "example"},
        } if payload.get("method") == "tagsuggest" and payload.get("text") == "deep" else []}
    elif url.hostname == "ehtt.fly.dev" and url.path == "/auth/fixture":
        data = {"token": "fixture"}
    elif url.hostname == "ehtt.fly.dev" and url.path.startswith("/database"):
        if req.method in ("PUT", "POST"):
            writes.append((req.method, url.path, url.query, req.headers, req.post_data_json))
            data = req.post_data_json
        elif url.path.endswith("/blame"):
            blame_requests.append(url.path)
            status, data = blame_responses.pop(0) if blame_responses else (200, history_fixture)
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


def choose(page, control, label):
    control.click()
    page.get_by_role("option", name=label, exact=True).click()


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
    history_count = page.evaluate("history.length")
    page.locator("td.col-namespace").get_by_role("link", name="artist", exact=True).click()
    expect(page).to_have_url(origin + "/list/artist?pageIndex=0")
    assert page.evaluate("history.length") == history_count + 1
    page.go_back()
    expect(page).to_have_url(origin + "/list/all")
    expect(page.get_by_label("命名空间")).to_have_text("全部命名空间")
    page.go_forward()
    expect(page.get_by_label("命名空间")).to_have_text("artist")
    choose(page, page.get_by_label("命名空间"), "全部命名空间")
    expect(page).to_have_url(origin + "/list/all?pageIndex=0")
    assert page.evaluate("history.length") == history_count + 1
    page.go_back()
    expect(page).to_have_url(origin + "/list/all")
    expect(page.get_by_text("示例", exact=True)).to_be_visible()

    theme = page.get_by_role("combobox", name="主题", exact=True)
    expect(theme).to_have_text("跟随系统")
    page.emulate_media(color_scheme="dark")
    expect(page.locator("html")).to_have_css("color-scheme", "dark")
    choose(page, theme, "亮色")
    expect(page.locator("html")).to_have_css("color-scheme", "light")
    page.reload()
    expect(theme).to_have_text("亮色")
    expect(page.locator("html")).to_have_css("color-scheme", "light")
    choose(page, theme, "暗色")
    page.emulate_media(color_scheme="light")
    expect(page.locator("html")).to_have_css("color-scheme", "dark")
    page.reload()
    expect(theme).to_have_text("暗色")
    expect(page.locator("html")).to_have_css("color-scheme", "dark")
    choose(page, theme, "跟随系统")
    expect(page.locator("html")).to_have_css("color-scheme", "light")
    page.emulate_media(color_scheme="dark")
    expect(page.locator("html")).to_have_css("color-scheme", "dark")
    choose(page, theme, "亮色")

    empty = page.locator(".no-cell").first
    expect(empty).to_have_css("opacity", "0.5")
    expect(empty).to_have_css("user-select", "none")
    row_action = page.get_by_role("link", name="编辑", exact=True)
    expect(row_action).not_to_have_attribute("title", "编辑")
    row_action.hover()
    expect(page.get_by_role("tooltip")).to_have_text("编辑", timeout=2000)
    expect(page.locator(".catalog-tooltip-arrow")).to_have_css("width", "8px")
    expect(page.locator(".catalog-tooltip-arrow")).to_have_css("height", "4px")
    page.keyboard.press("Escape")
    expect(page.get_by_role("tooltip")).to_have_count(0)
    row_action.focus()
    expect(page.get_by_role("tooltip")).to_have_text("编辑")
    page.keyboard.press("Escape")
    page.get_by_role("searchbox").press_sequentially("example", delay=15)
    expect(page.get_by_role("searchbox")).to_have_value("example")
    choose(page, page.get_by_label("图片显示"), "模糊 R18")
    choose(page, page.get_by_label("命名空间"), "artist")
    page.get_by_role("button", name="原始标签").click()
    page.reload()
    stored = parse_qs(urlsplit(page.url).query)
    assert stored == {"search": ["example"], "showImg": ["no-r18"], "sortBy": ["raw"],
                      "sortDirection": ["asc"], "pageIndex": ["0"]}, stored
    expect(page.get_by_role("searchbox")).to_have_value("example")
    expect(page.locator("th[aria-sort=ascending]")).to_contain_text("原始标签")
    page.get_by_role("link", name="编辑", exact=True).click()
    expect(page.locator("#tag-name")).to_have_value("示例")
    choose(page, theme, "暗色")
    expect(page.locator(".form-pane")).not_to_have_css("background-color", "rgb(255, 255, 255)")
    expect(page.locator(".preview-pane")).to_have_css("background-color", "rgb(33, 31, 48)")
    choose(page, theme, "跟随系统")
    page.emulate_media(color_scheme="light")
    expect(page.get_by_role("button", name="提交", exact=True)).to_be_disabled()
    page.get_by_role("button", name="加载").click()
    guide = page.locator(".namespace-guide")
    expect(guide).to_contain_text("测试")
    assert guide.evaluate("(guide) => guide.nextElementSibling?.getAttribute('aria-labelledby')") == "translation-title"
    expect(guide.locator("summary")).to_have_count(0)
    entries = page.locator(".history-entry")
    expect(entries).to_have_count(2)
    expect(entries.first.locator(".history-title")).to_contain_text("添加示例及详细说明")
    expect(entries.first.locator(".history-title .history-revision")).to_contain_text("68fbe0c")
    expect(entries.first.locator(".history-meta")).to_contain_text("fixture-bot")
    expect(entries.last.locator(".history-avatar-fallback")).to_have_text("P")
    note_button = entries.first.locator(".history-meta").get_by_role("button", name="提交备注")
    expect(note_button).to_have_text("")
    note_button.click()
    assert len(blame_requests) == 1
    expect(page.locator(".history-note tbody td").first).to_have_text("r1")
    expect(page.locator(".history-note script")).to_have_count(0)
    assert "noopener" in page.locator(".history-note").get_by_role("link", name="pixiv").get_attribute("rel")
    expect(page.get_by_text("附加说明", exact=True)).to_be_visible()
    note_button.click()
    expect(page.get_by_text("附加说明", exact=True)).to_have_count(0)
    page.set_viewport_size({"width": 390, "height": 844})
    page.get_by_role("button", name="预览", exact=True).click()
    for selector in (".preview-pane", ".history-panel"):
        delta = page.locator(selector).evaluate(
            "(panel) => panel.closest('.panes').getBoundingClientRect().width - panel.getBoundingClientRect().width"
        )
        assert abs(delta) < 1, (selector, delta)
    page.set_viewport_size({"width": 1200, "height": 900})
    page.go_back()
    expect(page.get_by_role("searchbox")).to_have_value("example")
    page.go_forward()
    expect(page.locator("#tag-name")).to_have_value("示例")
    page.get_by_role("button", name="登录").click()
    expect(page.get_by_role("button", name="Fixture")).to_be_visible()
    page.reload()
    expect(page.locator("#tag-name")).to_have_value("示例")
    page.locator("#tag-name").fill("修改示例")
    expect(page.locator("#tag-name")).to_have_value("修改示例")
    page.get_by_role("button", name="提交", exact=True).click()
    expect(page.get_by_text("更改已提交")).to_be_visible()
    page.goto(origin + "/edit/artist/example")
    panel = page.locator(".history-panel")
    before = len(blame_requests)
    expect(panel.get_by_role("button", name="加载", exact=True)).to_be_visible()
    assert len(blame_requests) == before
    blame_responses.extend([(503, {}), (200, {"complete": False, "commits": []})])
    panel.get_by_role("button", name="加载", exact=True).click()
    expect(panel.get_by_role("alert")).to_be_visible()
    panel.get_by_role("button", name="重试", exact=True).click()
    expect(panel.get_by_text("暂未取得编辑日志。")).to_be_visible()
    assert len(blame_requests) == before + 2
    page.reload()
    blame_responses.append((404, {"message": "missing fixture"}))
    panel.get_by_role("button", name="加载", exact=True).click()
    expect(panel.get_by_role("status")).to_have_text("missing fixture")
    expect(panel.get_by_role("button", name="重试", exact=True)).to_have_count(0)

    page.goto(origin + "/edit/artist/*new")
    editor_namespace = page.get_by_role("combobox", name="命名空间", exact=True)
    expect(editor_namespace).to_have_text("艺术家 · artist")
    # The shared Radix menu supports opening and closing without a pointing device.
    editor_namespace.focus()
    editor_namespace.press("Enter")
    expect(page.get_by_role("listbox")).to_be_visible()
    page.keyboard.press("Escape")
    expect(editor_namespace).to_be_focused()

    raw_input = page.get_by_role("combobox", name="原始标签", exact=True)
    page.set_viewport_size({"width": 390, "height": 844})
    choose(page, theme, "暗色")
    expect(page.locator("html")).to_have_css("color-scheme", "dark")
    expect(theme).to_be_focused()
    raw_input.fill("deep")
    suggestion = page.get_by_role("listbox", name="标签建议")
    expect(suggestion.get_by_role("option")).to_have_count(2)
    expect(suggestion.locator("mark").first).to_have_text("deep")
    redirect = suggestion.get_by_role("option").last
    expect(redirect.locator("s")).to_contain_text("deep alias")
    expect(redirect.locator(".suggestion-translation")).to_have_text("艺术家：示例")
    popup, field = page.locator(".suggestions").bounding_box(), raw_input.bounding_box()
    assert abs(popup["width"] - field["width"]) <= 1
    assert abs(popup["y"] - field["y"] - field["height"]) <= 1
    page.set_viewport_size({"width": 1200, "height": 900})
    raw_input.press("ArrowDown")
    expect(suggestion.get_by_role("option").first).to_have_attribute("aria-selected", "true")
    raw_input.press("ArrowDown")
    expect(redirect).to_have_attribute("aria-selected", "true")
    raw_input.press("Escape")
    expect(suggestion).to_have_count(0)
    raw_input.press("ArrowUp")
    expect(redirect).to_have_attribute("aria-selected", "true")
    raw_input.press("Enter")
    expect(page).to_have_url(re.compile(r"/edit/artist/example(?:\?|$)"))
    expect(page.locator("#tag-name")).to_have_value("示例")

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
    context.close()

    db["data"][0]["data"] = {
        f"virtual-{i:04d}": {
            "name": f"条目 {i:04d}",
            "intro": ("较长的描述用于验证行高会随内容变化。" * (30 if i % 16 == 0 else 1)
                      + ("\n\n![样图](https://images.example.invalid/fixture.svg)" if i == 300 else "")),
            "links": "",
        }
        for i in range(2000)
    }
    db["data"][0]["count"] = 2000
    context = browser.new_context(service_workers="block")
    context.route("**/*", intercept)
    page = context.new_page()
    page.set_default_timeout(12000)
    page.goto(origin + "/list/artist?pageSize=25&pageIndex=12&showImg=all")
    table = page.get_by_role("table", name="标签列表")
    expect(table).to_have_attribute("aria-rowcount", "2001")
    legacy_row = table.locator('tr[data-index="300"]')
    expect(legacy_row).to_be_in_viewport()
    assert table.locator("tr[data-index]").count() < 100
    short_row = table.locator('tr[data-index="301"]')
    tall_row = table.locator('tr[data-index="304"]')
    assert tall_row.bounding_box()["height"] > short_row.bounding_box()["height"]
    expect(legacy_row.locator("img")).to_be_visible()
    page.wait_for_function("document.querySelector('tr[data-index=\"300\"] img')?.naturalHeight === 120")
    assert legacy_row.bounding_box()["height"] > short_row.bounding_box()["height"]
    legacy_row.get_by_role("link", name="编辑").click()
    expect(page.get_by_role("heading", name="修改标签")).to_be_visible()
    page.go_back()
    expect(legacy_row).to_be_in_viewport()
    expect(page.get_by_role("button", name="下一页")).to_have_count(0)
    # A large jump can reveal taller rows and grow the scrollbar. Continue towards the tail.
    def scroll_to_last_row(page, table):
        last = table.locator('tr[data-index="1999"]')
        for _ in range(5):
            page.keyboard.press("End")
            try:
                expect(last).to_be_in_viewport(timeout=1200)
                return
            except AssertionError:
                assert page.evaluate("window.scrollY") > 100000, "list jumped back after scrolling"
        expect(last).to_be_in_viewport()

    scroll_to_last_row(page, table)
    assert table.locator("tr[data-index]").count() < 100
    page.get_by_role("button", name="回到顶部").click()
    expect(table.locator('tr[data-index="0"]')).to_be_in_viewport()
    context.close()
    context = browser.new_context(service_workers="block", viewport={"width": 390, "height": 844})
    context.route("**/*", intercept)
    page = context.new_page()
    page.goto(origin + "/list/artist")
    table = page.get_by_role("table", name="标签列表")
    expect(table.locator('tr[data-index="0"]')).to_be_in_viewport()
    mobile_sort = page.get_by_role("combobox", name="排序", exact=True)
    mobile_sort.click()
    expect(page.get_by_role("option", name="原始标签 · 升序")).to_be_visible()
    page.keyboard.press("Escape")
    expect(mobile_sort).to_be_focused()
    page.wait_for_function("document.documentElement.scrollHeight > 180000")
    scroll_to_last_row(page, table)
    assert table.locator("tr[data-index]").count() < 100
    page.get_by_role("searchbox").fill("virtual-0420")
    expect(table).to_have_attribute("aria-rowcount", "2")
    expect(page.get_by_text("条目 0420", exact=True)).to_be_in_viewport()

    browser.close()
    print("Passed catalog, 2000-row virtual scrolling, editor, mock PUT/POST, mobile preview, history and deep links.")
