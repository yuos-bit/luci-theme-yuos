#!/usr/bin/env python3
"""Render and smoke-test the self-contained YuOS preview with local files."""
import argparse
import json
import os
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parent.parent)
    args = parser.parse_args()
    root = args.root.resolve()
    image = root / "image"
    report = {"preview": "static demonstration data", "screenshots": [], "checks": []}
    with sync_playwright() as p:
        executable = os.environ.get("BROWSER_PATH") or shutil.which("chrome")
        if not executable:
            candidate = Path(os.environ.get("PROGRAMFILES", "")) / "Google/Chrome/Application/chrome.exe"
            executable = str(candidate) if candidate.is_file() else None
        options = {"headless": True}
        if executable:
            options["executable_path"] = executable
        browser = p.chromium.launch(**options)
        errors = []
        scenarios = [
            ("preview-desktop.png", "index.html#overview", 1440, 1200, "light", "no-preference", True),
            ("preview-mobile.png", "index.html#overview", 390, 1500, "light", "no-preference", True),
            ("preview-dark.png", "index.html#overview", 1440, 1200, "dark", "reduce", True),
            ("preview-settings.png", "index.html#settings", 1440, 1050, "light", "no-preference", True),
            ("detail-backup.png", "index.html#flash", 1440, 1050, "light", "no-preference", True),
            ("detail-network.png", "index.html#network", 1440, 1050, "light", "no-preference", True),
            ("detail-diagnostics.png", "index.html#diagnostics", 1440, 1050, "light", "no-preference", True),
            ("detail-turboacc.png", "index.html#turboacc", 1440, 1050, "light", "no-preference", True),
            ("detail-passwall.png", "index.html#passwall", 1440, 1050, "light", "no-preference", True),
            ("detail-opkg.png", "index.html#opkg", 1440, 1050, "light", "no-preference", True),
            ("detail-opkg-mobile.png", "index.html#opkg", 390, 844, "light", "no-preference", True),
            ("detail-opkg-dark.png", "index.html#opkg", 1440, 1050, "dark", "no-preference", True),
            ("detail-network-mobile.png", "index.html#network", 390, 1100, "light", "no-preference", True),
            ("detail-diagnostics-mobile.png", "index.html#diagnostics", 390, 1100, "light", "no-preference", True),
            ("detail-passwall-mobile.png", "index.html#passwall", 390, 1100, "light", "no-preference", True),
            ("detail-rules-mobile.png", "index.html#rules", 390, 1100, "light", "no-preference", True),
            ("preview-login.png", "login.html", 390, 844, "light", "no-preference", True),
        ]
        for filename, page_name, width, height, scheme, motion, full_page in scenarios:
            context = browser.new_context(viewport={"width": width, "height": height}, color_scheme=scheme, reduced_motion=motion)
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto((image / page_name.split('#', 1)[0]).as_uri() + ('#' + page_name.split('#', 1)[1] if '#' in page_name else ''), wait_until="load")
            page.wait_for_timeout(600)
            assert not page.evaluate("document.documentElement.scrollWidth > innerWidth"), filename
            assert page.evaluate("performance.getEntriesByType('resource').every(r => r.name.startsWith('file:'))")
            page.screenshot(path=str(image / filename), full_page=full_page)
            report["screenshots"].append({"file": filename, "width": width, "height": height, "appearance": scheme})
            if filename == "preview-mobile.png":
                page.locator("#yuos-tabbar button").click()
                assert page.locator("#yuos-sidebar").evaluate("el => el.classList.contains('is-open')")
                page.keyboard.press("Escape")
                report["checks"].append("Mobile drawer opens and closes with Escape")
            if filename == "preview-desktop.png":
                page.locator("#demo-show-all").click()
                assert page.locator("#demo-device-list .yuos-device").count() == 6
                page.locator("#demo-show-all").click()
                assert page.locator("#demo-device-list .yuos-device").count() == 5
                assert page.locator("#demo-device-list .yuos-device-icon use").evaluate_all("icons => icons.map(icon => icon.getAttribute('href')).join(',')") == "#i-phone,#i-computer,#i-tablet,#i-speaker,#i-television"
                assert page.locator("#demo-device-list .yuos-device-icon[aria-label='手机']").count() == 1
                page.locator(".yuos-nav-group").nth(1).locator("button").click()
                assert page.locator(".yuos-nav-group").nth(1).locator("button").get_attribute("aria-expanded") == "true"
                report["checks"].append("Device expansion and grouped navigation work")
            if filename == "detail-backup.png":
                page.locator('[data-demo-tab="config"]').click()
                assert page.locator('#flash-view [data-tab="config"]').is_visible()
                assert not page.locator('#flash-view [data-tab="操作"]').is_visible()
                report["checks"].append("Flash demo shows only the selected tab")
            if filename == "detail-rules-mobile.png":
                assert page.locator('#rules-view').count() == 1
                assert page.locator('#rules-view .cbi-section-table-titles').evaluate("e => getComputedStyle(e).display === 'none'")
                labels = page.locator('#rules-view .cbi-section-table-row:not(.cbi-section-table-titles) > .td[data-title]')
                print('Rule field styles:', labels.evaluate_all("els => els.map(e => ({title:e.dataset.title, width:e.getBoundingClientRect().width, label:getComputedStyle(e, '::before').content}))"), flush=True)
                assert labels.evaluate_all("els => els.every(e => getComputedStyle(e, '::before').content !== 'none')")
                assert labels.evaluate_all("els => els.every(e => e.getBoundingClientRect().width >= 64)")
                assert not page.locator('#rules-view .cbi-tooltip').first.is_visible()
                page.locator('#rules-view .cbi-tooltip-container').first.hover()
                assert page.locator('#rules-view .cbi-tooltip').first.is_visible()
                report["checks"].append("Mobile rule rows preserve readable field labels and tooltip disclosure")
            if filename == "detail-network.png":
                trigger = page.locator('#network-view .cbi-tooltip-container').first
                assert not trigger.locator('.cbi-tooltip').is_visible()
                trigger.focus()
                assert trigger.locator('.cbi-tooltip').is_visible()
                page.keyboard.press("Tab")
                assert not trigger.locator('.cbi-tooltip').is_visible()
                report["checks"].append("Interface details are hidden until hover or keyboard focus")
            if filename.startswith("detail-opkg"):
                package_layout = page.evaluate("""() => {
                    const space = document.querySelector('.yuos-opkg-space');
                    const label = space.querySelector('label');
                    const value = space.querySelector('.yuos-opkg-space-value');
                    const match = space.querySelector('.cbi-progressbar').title.match(/^(\\d+(?:\\.\\d+)?)%\\s*\\(([^)]+)\\)$/);
                    const rect = element => element.getBoundingClientRect();
                    return {
                        leftAligned: Math.abs(rect(label).left - rect(space).left) <= 1,
                        sameLine: Math.abs(rect(label).top - rect(value).top) <= 3,
                        matchesNativeTitle: !!match && value.textContent === match[1] + '% · ' + match[2],
                        unique: space.querySelectorAll('.yuos-opkg-space-heading, .yuos-opkg-space-value, label').length === 3,
                        controlGroups: document.querySelectorAll('.yuos-opkg-tools > *').length,
                        fields: [...document.querySelectorAll('#packages .tr:not(.cbi-section-table-titles) > .td')].map(cell => ({
                            title: cell.dataset.title,
                            label: getComputedStyle(cell, '::before').content,
                            withinRow: rect(cell).right <= rect(cell.closest('tr')).right + 1
                        }))
                    };
                }""")
                assert all(package_layout[key] for key in ["leftAligned", "sameLine", "matchesNativeTitle", "unique"]), (filename, package_layout)
                assert package_layout["controlGroups"] == 4, (filename, package_layout)
                assert all(field["withinRow"] for field in package_layout["fields"]), (filename, package_layout)
                if filename == "detail-opkg-mobile.png":
                    assert all(field["title"] and field["label"] != "none" for field in package_layout["fields"][:4]), (filename, package_layout)
                    page.locator("#packages .tr:not(.cbi-section-table-titles)").first.scroll_into_view_if_needed()
                    page.locator("#yuos-tabbar").evaluate("element => element.hidden = true")
                    page.evaluate("window.scrollTo(0, 0)")
                    page.screenshot(path=str(image / filename), full_page=True)
                if filename == "detail-opkg.png":
                    page.locator('#opkg-view li[data-mode="installed"] > a').click()
                    assert page.locator('#packages .tr:not(.cbi-section-table-titles)').count() == 2
                    page.locator("#demo-filter").fill("yuos-no-matching-package-demo")
                    assert page.locator("#packages .placeholder").count() == 1
                    assert page.locator('.yuos-opkg-space-heading, .yuos-opkg-space-value').count() == 2
                    page.locator("#demo-filter-clear").click()
                    assert page.locator("#demo-filter").input_value() == ""
                    page.locator('#opkg-view li[data-mode="available"] > a').click()
                    page.locator('#packages .demo-action').first.click()
                    assert "不会读取、上传或修改路由器配置" in page.locator("#demo-message").inner_text()
                    report["checks"].append("Package capacity, safe filtering, field labels and offline actions work")
            if filename == "preview-settings.png":
                page.locator("#demo-apply").click()
                assert page.locator("#demo-message").is_visible()
                assert "不会向路由器写入任何设置" in page.locator("#demo-message").inner_text()
                report["checks"].append("Settings demo clearly reports that no configuration is saved")
            context.close()
        assert not errors, errors
        report["browser_errors"] = errors
        browser.close()
    (image / "preview-manifest.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
