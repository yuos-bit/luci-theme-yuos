#!/usr/bin/env python3
"""Read-only YuOS acceptance checks against an authorized LuCI test router.

Credentials are read from LUCI_USER and LUCI_PASSWORD. No form is submitted
except the LuCI login form, and no configuration controls are activated.
Run with an explicit output directory, e.g. --output .artifacts/verification.
"""
import argparse
import json
import os
from pathlib import Path
import shutil
import time
from urllib.parse import urljoin, urlparse

from playwright.sync_api import sync_playwright


def login(page, base, username, password):
    page.goto(base + "/cgi-bin/luci/", wait_until="domcontentloaded")
    if page.locator('input[name="luci_password"]').count():
        user = page.locator('input[name="luci_username"]')
        if user.count():
            user.fill(username)
        page.locator('input[name="luci_password"]').fill(password)
        page.locator('button[type="submit"], input[type="submit"]').first.click()
        page.wait_for_url("**/cgi-bin/luci/**", timeout=30000)
    page.wait_for_timeout(2500)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=os.environ.get("LUCI_HOST"), required=not os.environ.get("LUCI_HOST"))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    username = os.environ.get("LUCI_USER", "root")
    password = os.environ.get("LUCI_PASSWORD")
    if not password:
        raise RuntimeError("Set LUCI_PASSWORD before running browser verification")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    report = {"base": args.base, "checks": [], "pages": [], "browser_errors": []}
    with sync_playwright() as p:
        options = {"headless": True}
        executable = os.environ.get("BROWSER_PATH") or shutil.which("chrome") or shutil.which("msedge")
        if not executable:
            installed = Path(os.environ.get("PROGRAMFILES", "")) / "Google/Chrome/Application/chrome.exe"
            if installed.is_file():
                executable = str(installed)
        if executable:
            options["executable_path"] = executable
        browser = p.chromium.launch(**options)
        context = browser.new_context(viewport={"width": 1440, "height": 1000})
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append({"page": page.url, "error": str(error), "stack": error.stack}))
        page.on("console", lambda message: errors.append({"page": page.url, "console": message.type, "error": message.text}) if message.type == "error" else None)
        def record_response(response):
            if response.status >= 400:
                report.setdefault("http_errors", []).append({"page": page.url, "url": response.url, "status": response.status})
        page.on("response", record_response)
        login(page, args.base, username, password)
        page.goto(args.base + "/cgi-bin/luci/admin/status/overview", wait_until="domcontentloaded")
        page.wait_for_selector("#yuos-wan-badge-text", timeout=30000)
        page.wait_for_function("document.querySelector('#yuos-wan-badge-text').textContent !== '正在检测'")
        samples = []
        def record_realtime(request):
            if "getRealtimeStats" in (request.post_data or ""):
                samples.append(time.monotonic())
        page.on("request", record_realtime)
        native_requests = []
        page.on("request", lambda request: native_requests.append(urlparse(request.url).path) if "/view/status/index.js" in request.url else None)
        page.wait_for_timeout(12500)
        overview = page.evaluate("""() => ({
            title: document.title,
            badge: document.querySelector('#yuos-wan-badge-text')?.textContent,
            count: document.querySelector('#yuos-node-devices')?.textContent,
            down: document.querySelector('#yuos-rate-down')?.textContent,
            up: document.querySelector('#yuos-rate-up')?.textContent,
            current: document.querySelector('.yuos-nav-group.is-current > button')?.textContent,
            overflow: document.documentElement.scrollWidth > innerWidth,
            packetKeyframes: [...document.styleSheets].flatMap(s => {
                try { return [...s.cssRules]; } catch (_) { return []; }
            }).filter(r => r.type === CSSRule.KEYFRAMES_RULE && r.name.startsWith('yuos-packet')).map(r => r.cssText)
        })""")
        overview["realtimeRequestsIn12Seconds"] = len(samples)
        overview["nativeViewRequests"] = native_requests
        overview["customRegionsOnly"] = page.evaluate("""() => {
            const visible = element => element.getClientRects().length > 0;
            const native = [...document.querySelectorAll('#view, #maincontent > h2[name="content"], #maincontent > .container, #maincontent .includes, #maincontent .cbi-section')].filter(visible);
            return !native.length && [...document.querySelectorAll('#yuos-overview > *')].map(element => element.className).join(',') === 'yuos-overview-intro,yuos-hero,yuos-stats,yuos-overview-grid';
        }""")
        assert overview["customRegionsOnly"], overview
        assert not native_requests, "The legacy status/index module must not load on the overview"
        assert overview["badge"] in ("互联网已连接", "互联网未连接"), overview
        assert len(samples) >= 2, "WAN realtime RPC was not refreshed"
        assert overview["current"] == "概览", overview
        assert not overview["overflow"], overview
        report["checks"].append({"name": "desktop-live-overview", **overview})

        page.goto(args.base + "/cgi-bin/luci/", wait_until="domcontentloaded")
        page.wait_for_selector("#yuos-wan-badge-text", timeout=30000)
        page.wait_for_timeout(10000)
        root = page.evaluate("""() => ({
            overview: !!document.querySelector('#yuos-overview'),
            current: document.querySelector('.yuos-nav-group.is-current > button')?.textContent,
            title: document.querySelector('#yuos-page-title')?.textContent,
            customRegionsOnly: [...document.querySelectorAll('#view, #maincontent > h2[name="content"], #maincontent > .container, #maincontent .includes, #maincontent .cbi-section')].every(element => !element.getClientRects().length)
        })""")
        assert root["current"] == "概览" and root["overview"] and root["customRegionsOnly"], root
        assert not native_requests, "The root overview route loaded the native status module"
        report["checks"].append({"name": "root-route", **root})

        paths = [item.get_attribute("href") for item in page.locator("#yuos-mainmenu a").all()]
        for href in sorted(set(paths)):
            if not href or href.endswith("/status/overview"):
                continue
            response = page.goto(urljoin(args.base, href), wait_until="domcontentloaded", timeout=60000)
            page.wait_for_timeout(1800)
            info = page.evaluate("""() => ({
                title: document.title,
                heading: document.querySelector('#maincontent h2')?.textContent?.trim().slice(0, 160) || '',
                overflow: document.documentElement.scrollWidth > innerWidth,
                templateError: document.body.innerText.includes('Failed to execute') || document.body.innerText.includes('bad argument') || document.body.innerText.includes('nil value'),
                notFound: document.body.innerText.includes('No page is registered')
            })""")
            info.update({"path": href, "status": response.status if response else None})
            report["pages"].append(info)
            assert response and response.ok, info
            assert not info["templateError"] and not info["notFound"], info
            assert not info["overflow"], info

        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(args.base + "/cgi-bin/luci/admin/status/overview", wait_until="domcontentloaded")
        page.wait_for_timeout(3500)
        mobile = page.evaluate("""() => ({
            tabs: document.querySelectorAll('#yuos-tabbar > *').length,
            overflow: document.documentElement.scrollWidth > innerWidth,
            sidebarOffscreen: document.querySelector('#yuos-sidebar').getBoundingClientRect().right <= 0,
            buttonHeight: document.querySelector('.yuos-section-actions button:not([hidden])')?.getBoundingClientRect().height || 44
        })""")
        assert mobile["tabs"] == 5 and not mobile["overflow"] and mobile["sidebarOffscreen"], mobile
        assert mobile["buttonHeight"] >= 44, mobile
        page.locator("#yuos-tabbar button").click()
        assert page.locator("#yuos-sidebar").evaluate("el => el.classList.contains('is-open')")
        page.keyboard.press("Escape")
        assert not page.locator("#yuos-sidebar").evaluate("el => el.classList.contains('is-open')")
        mobile["drawerKeyboardDismiss"] = True
        report["checks"].append({"name": "mobile-overview", **mobile})
        page.screenshot(path=str(output / "target-mobile.png"), full_page=True)

        page.goto(args.base + "/cgi-bin/luci/admin/system/system", wait_until="domcontentloaded")
        page.wait_for_timeout(1800)
        assert not page.evaluate("document.documentElement.scrollWidth > innerWidth")
        page.screenshot(path=str(output / "target-mobile-settings.png"), full_page=True)

        dark = browser.new_context(viewport={"width": 1440, "height": 1000}, color_scheme="dark", reduced_motion="reduce")
        dark_page = dark.new_page()
        dark_page.on("pageerror", lambda error: errors.append(str(error)))
        login(dark_page, args.base, username, password)
        dark_page.goto(args.base + "/cgi-bin/luci/admin/status/overview", wait_until="domcontentloaded")
        dark_page.wait_for_timeout(2500)
        appearance = dark_page.evaluate("""() => ({
            background: getComputedStyle(document.body).backgroundColor,
            packetDisplay: getComputedStyle(document.querySelector('.yuos-packet')).display,
            overflow: document.documentElement.scrollWidth > innerWidth
        })""")
        assert appearance["background"] == "rgb(0, 0, 0)" and appearance["packetDisplay"] == "none", appearance
        report["checks"].append({"name": "dark-reduced-motion", **appearance})
        dark_page.screenshot(path=str(output / "target-dark.png"), full_page=True)
        dark.close()

        clean = browser.new_context(viewport={"width": 390, "height": 844})
        clean_page = clean.new_page()
        clean_page.goto(args.base + "/cgi-bin/luci/", wait_until="domcontentloaded")
        clean_page.wait_for_timeout(1000)
        clean_page.screenshot(path=str(output / "target-login.png"), full_page=True)
        login(clean_page, args.base, username, password)
        assert clean_page.locator("#yuos-sidebar").count() == 1
        clean_page.goto(args.base + "/cgi-bin/luci/admin/logout", wait_until="domcontentloaded")
        clean_page.wait_for_timeout(1000)
        report["checks"].append({
            "name": "clean-login-logout",
            "returnedToLogin": clean_page.locator('input[name="luci_password"]').count() > 0,
            "customLogin": clean_page.locator('.yuos-login-card').count() > 0
        })
        clean.close()
        report["browser_errors"] = errors
        context.close()
        browser.close()
    (output / "verification.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
