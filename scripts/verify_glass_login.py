"""Verify the glass login, adaptive card and animated Canvas light."""
import json
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

OUT = Path(os.environ.get('YUOS_TEST_OUTPUT', '.artifacts/ui-feedback/glass-release'))
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ['LUCI_HOST'].rstrip('/') + '/cgi-bin/luci/'
BROWSER = os.environ.get('BROWSER_PATH') or shutil.which('chrome')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=BROWSER) if BROWSER else p.chromium.launch(headless=True)
    report = {}
    for name, scheme in [('light', 'light'), ('dark', 'dark')]:
        context = browser.new_context(viewport={'width': 1920, 'height': 911}, color_scheme=scheme)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(BASE, wait_until='domcontentloaded')
        page.wait_for_timeout(2000)
        report[name] = page.evaluate("""() => {
            const card = document.querySelector('.yuos-login-card');
            const user = document.querySelector('#luci_username').getBoundingClientRect();
            const password = document.querySelector('#luci_password').getBoundingClientRect();
            const brand = document.querySelector('.yuos-login-brand').getBoundingClientRect();
            const header = document.querySelector('.yuos-login-header').getBoundingClientRect();
            const canvas = document.querySelector('#yuos-light-canvas');
            const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            let hash = 2166136261;
            for (let i = 0; i < pixels.length; i += 4093) hash = Math.imul(hash ^ pixels[i], 16777619);
            const style = getComputedStyle(card);
            return {
                card: card.getBoundingClientRect().toJSON(),
                stacked: password.top > user.bottom,
                fullWidth: Math.abs(user.width - password.width) < 1,
                brandCentered: Math.abs((brand.left + brand.right) / 2 - (header.left + header.right) / 2) < 1,
                welcomeRemoved: !document.body.innerText.includes('欢迎回来') && !document.body.innerText.includes('登录以管理你的网络'),
                canvas: {width: canvas.width, height: canvas.height, pointerEvents: getComputedStyle(canvas).pointerEvents, hash: hash >>> 0},
                background: style.backgroundColor,
                backdrop: style.backdropFilter,
                noExternalResources: performance.getEntriesByType('resource').every(r => new URL(r.name).origin === location.origin)
            };
        }""")
        assert report[name]['stacked'] and report[name]['fullWidth'], report[name]
        assert report[name]['brandCentered'] and report[name]['welcomeRemoved'], report[name]
        assert 439 <= report[name]['card']['width'] <= 441 and report[name]['canvas']['width'] > 0, report[name]
        page.wait_for_timeout(350)
        animated_hash = page.locator('#yuos-light-canvas').evaluate("""canvas => {
            const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
            let hash=2166136261;
            for(let i=0;i<pixels.length;i+=4093) hash=Math.imul(hash^pixels[i],16777619);
            return hash>>>0;
        }""")
        report[name]['canvasAnimated'] = animated_hash != report[name]['canvas']['hash']
        assert report[name]['canvasAnimated'], report[name]
        assert report[name]['noExternalResources'], report[name]
        page.screenshot(path=str(OUT / ('login-' + name + '.png')))
        if name == 'light':
            page.locator('#luci_username').fill(os.environ.get('LUCI_USER', 'root'))
            page.locator('#luci_password').fill(os.environ['LUCI_PASSWORD'])
            page.locator('[type=submit]').click()
            page.wait_for_timeout(2200)
            report['sidebar'] = page.evaluate("""() => ({
                loggedIn: !!document.querySelector('#yuos-sidebar'),
                networkLabelPresent: document.body.innerText.includes('网络管理'),
                logoutPresent: !!document.querySelector('.yuos-logout'),
                modalHidden: getComputedStyle(document.querySelector('#modal_overlay')).display === 'none'
            })""")
            assert report['sidebar']['loggedIn'] and report['sidebar']['logoutPresent'], report['sidebar']
            assert not report['sidebar']['networkLabelPresent'], report['sidebar']
            page.goto(BASE + 'admin/logout')
            page.wait_for_timeout(600)
            report['logoutReturned'] = page.locator('#luci_password').count() == 1
        report[name]['errors'] = errors
        assert not errors, errors
        context.close()
    reduced = browser.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    page = reduced.new_page()
    page.goto(BASE, wait_until='domcontentloaded')
    page.wait_for_timeout(400)
    first = page.locator('#yuos-light-canvas').evaluate("""canvas => {
        const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        let hash=2166136261; for(let i=0;i<data.length;i+=4093) hash=Math.imul(hash^data[i],16777619);
        return hash>>>0;
    }""")
    page.wait_for_timeout(500)
    second = page.locator('#yuos-light-canvas').evaluate("""canvas => {
        const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        let hash=2166136261; for(let i=0;i<data.length;i+=4093) hash=Math.imul(hash^data[i],16777619);
        return hash>>>0;
    }""")
    page.screenshot(path=str(OUT / 'login-mobile.png'))
    report['mobile'] = page.evaluate("""() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        cardWidth: document.querySelector('.yuos-login-card').getBoundingClientRect().width,
        cardLeft: document.querySelector('.yuos-login-card').getBoundingClientRect().left,
        cardRight: document.querySelector('.yuos-login-card').getBoundingClientRect().right,
        stacked: document.querySelector('#luci_password').getBoundingClientRect().top > document.querySelector('#luci_username').getBoundingClientRect().bottom,
        welcomeRemoved: !document.body.innerText.includes('欢迎回来'),
        submitHeight: document.querySelector('[type=submit]').getBoundingClientRect().height,
        userHeight: document.querySelector('#luci_username').getBoundingClientRect().height
    })""")
    report['mobile']['reducedMotionStatic'] = first == second
    assert report['mobile']['stacked'] and not report['mobile']['overflow']
    assert report['mobile']['welcomeRemoved'] and report['mobile']['reducedMotionStatic']
    assert report['mobile']['submitHeight'] >= 44
    assert 0 <= report['mobile']['cardLeft'] and report['mobile']['cardRight'] <= 390
    assert 318 <= report['mobile']['cardWidth'] <= 350, report['mobile']
    reduced.close()
    browser.close()
    (OUT / 'verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=True, indent=2))
