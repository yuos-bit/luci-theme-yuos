"""Read-only acceptance for YuOS detail pages, responsive tables and tooltips."""
import json
import os
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

BASE = os.environ['LUCI_HOST'].rstrip('/') + '/cgi-bin/luci/'
BROWSER = os.environ.get('BROWSER_PATH') or shutil.which('chrome')
OUT = Path(os.environ.get('YUOS_TEST_OUTPUT', '.artifacts/detail-redesign/final'))
OUT.mkdir(parents=True, exist_ok=True)
PAGES = [
    ('overview', 'admin/status/overview', '#yuos-overview'),
    ('flash', 'admin/system/flash', '#view .cbi-map'),
    ('firewall', 'admin/network/firewall/zones', '#view .cbi-section-table'),
    ('rules', 'admin/network/firewall/rules', '#view .cbi-section-table-row'),
    ('network', 'admin/network/network', '#cbi-network-interface .cbi-section-table-row'),
    ('diagnostics', 'admin/network/diagnostics', '#view .diag-action'),
    ('turboacc', 'admin/network/turboacc', '#cbi-turboacc'),
    ('passwall', 'admin/services/passwall/settings', '.pure-g.status'),
    ('opkg', 'admin/system/opkg', '#view > .controls'),
    ('bandwidth', 'admin/status/realtime/bandwidth', '[data-initialized] > [data-tab-active="true"]'),
    ('reboot', 'admin/system/reboot', '#view'),
    ('autoreboot', 'admin/system/autoreboot', '#maincontent .cbi-section'),
]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=BROWSER) if BROWSER else p.chromium.launch(headless=True)
    report = {'desktop': {}, 'mobile': {}, 'dark': {}, 'errors': []}
    for mode, scheme, viewport in [('desktop', 'light', {'width': 1920, 'height': 1080}), ('mobile', 'light', {'width': 390, 'height': 844}), ('dark', 'dark', {'width': 1920, 'height': 1080})]:
        context = browser.new_context(viewport=viewport, color_scheme=scheme)
        page = context.new_page()
        page.on('pageerror', lambda error, current=mode: report['errors'].append({'mode': current, 'error': str(error)}))
        page.goto(BASE, wait_until='domcontentloaded')
        page.locator('#luci_username').fill(os.environ.get('LUCI_USER', 'root'))
        page.locator('#luci_password').fill(os.environ['LUCI_PASSWORD'])
        page.locator('[type=submit]').click()
        page.wait_for_timeout(1600)
        for name, path, ready in PAGES:
            page.goto(BASE + path, wait_until='domcontentloaded')
            page.wait_for_selector(ready, timeout=25000, state='attached')
            page.wait_for_timeout(900)
            if name == 'overview':
                page.wait_for_timeout(12000)
                assert not page.locator('.yuos-overview-error').count(), page.locator('#maincontent').inner_text()
                assert page.locator('#yuos-device-list .yuos-skeleton').count() == 0
                assert page.evaluate("""() => {
                    const root = document.querySelector('#yuos-overview');
                    const visible = element => element.getClientRects().length > 0;
                    const allowed = ['.yuos-overview-intro', '.yuos-hero', '.yuos-stats', '.yuos-overview-grid'];
                    const nativeVisible = [...document.querySelectorAll('#view, #maincontent > .container, #maincontent > h2[name="content"], #maincontent .includes, #maincontent .cbi-section')].filter(visible);
                    const panels = [...root.children].map(element => element.className);
                    const labels = [...root.querySelectorAll('h2,h3')].map(element => element.textContent.trim());
                    return !nativeVisible.length && allowed.every(selector => panels.includes(selector.slice(1))) &&
                        panels.every(name => allowed.includes('.' + name)) && labels.join(',') === '无线终端,本机信息' && !root.textContent.includes('一切连接，尽在掌握') && !root.textContent.includes('互联网、路由器与终端的实时连接状态') &&
                        [...root.querySelectorAll('.yuos-device-icon')].every(icon => icon.getAttribute('role') === 'img' && icon.getAttribute('aria-label') && icon.querySelector('use').getAttribute('href') !== '#i-');
                }"""), 'Overview must contain only the four custom YuOS regions after multiple polling cycles'
                native_requests = []
                def record_native_request(request):
                    if '/view/status/index.js' in request.url:
                        native_requests.append(request.url)
                page.on('request', record_native_request)
                page.reload(wait_until='domcontentloaded')
                page.wait_for_selector('#yuos-overview')
                page.wait_for_timeout(12000)
                assert not native_requests, 'The native status/index module must never load on the overview'
                assert page.locator('#maincontent > h2[name="content"], #maincontent > .container, #view:visible').count() == 0
                assert page.locator('#maincontent .cbi-section:visible').count() == 0
            result = page.evaluate("""() => {
                const visible = e => e.getClientRects().length > 0;
                return {
                    title: document.getElementById('yuos-page-title').textContent,
                    eyebrow: document.getElementById('yuos-eyebrow').textContent,
                    status: document.getElementById('yuos-live-status').textContent,
                    overflow: document.documentElement.scrollWidth > innerWidth,
                    advanced: !!document.querySelector('.yuos-advanced-status'),
                    originalStatus: !!document.querySelector('#maincontent > .container, #maincontent > h2[name="content"], #maincontent > #view > .cbi-section, #maincontent > #view > .spinning'),
                    visiblePanels: [...document.querySelectorAll('[data-initialized] > [data-tab]')].filter(visible).map(e=>e.getAttribute('data-tab')),
                    tabCount: document.querySelectorAll('.cbi-tabmenu > li').length,
                    duplicateMapTitle: [...document.querySelectorAll('#maincontent > h2, #maincontent > .cbi-map > h2, #maincontent > .cbi-section > h2, #view > h2, #view .cbi-map > h2')].some(visible),
                    nativeHiddenSubmit: [...document.querySelectorAll('#maincontent input.hidden[type="submit"], #maincontent button.hidden')].some(visible),
                    tooltipCount: [...document.querySelectorAll('#view .cbi-tooltip')].filter(e=>e.parentElement!==document.body&&visible(e.parentElement)).length,
                    hiddenTooltips: [...document.querySelectorAll('#view .cbi-tooltip')].filter(e=>e.parentElement!==document.body&&visible(e.parentElement)).every(e=>getComputedStyle(e).display==='none'),
                    outsideContent: [...document.querySelectorAll('#maincontent *')].filter(visible).filter(e=>getComputedStyle(e).overflowX!=='auto').filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>({tag:e.tagName,className:String(e.className).slice(0,100),right:e.getBoundingClientRect().right})).slice(0,15),
                    misalignedActions: [...document.querySelectorAll('#view .cbi-section-actions > div')].filter(visible).filter(group=>{
                        const buttons=[...group.querySelectorAll('.cbi-button')].filter(visible);
                        return innerWidth>=900&&buttons.length>1&&buttons.some(e=>Math.abs(e.getBoundingClientRect().top-buttons[0].getBoundingClientRect().top)>1);
                    }).length,
                    shortButtons: [...document.querySelectorAll('#view .cbi-section-actions .cbi-button')].filter(visible).filter(e=>e.getBoundingClientRect().height<(innerWidth<900?43:39)).length,
                    narrowTextCells: innerWidth<900 ? [...document.querySelectorAll('#view .cbi-section-table-row > .td[data-title]')].filter(visible).filter(e=>e.innerText.trim().length>1&&e.getBoundingClientRect().width<64).map(e=>({title:e.dataset.title,width:e.getBoundingClientRect().width})) : []
                };
            }""")
            assert not result['overflow'], (mode, name, result)
            assert not result['outsideContent'], (mode, name, result)
            assert not result['duplicateMapTitle'], (mode, name, result)
            assert not result['nativeHiddenSubmit'], (mode, name, result)
            assert result['hiddenTooltips'], (mode, name, result)
            assert not result['misalignedActions'] and not result['shortButtons'], (mode, name, result)
            assert not result['narrowTextCells'], (mode, name, result)
            if name == 'overview':
                result['deviceIcons'] = page.locator('#yuos-device-list .yuos-device').evaluate_all("""rows => rows.map(row => ({
                    name: row.querySelector('strong').textContent,
                    icon: row.querySelector('.yuos-device-icon use').getAttribute('href'),
                    label: row.querySelector('.yuos-device-icon').getAttribute('aria-label')
                }))""")
                assert any(item['icon'] == '#i-phone' for item in result['deviceIcons']), (mode, name, result['deviceIcons'])
                assert any(item['icon'] == '#i-computer' for item in result['deviceIcons']), (mode, name, result['deviceIcons'])
                assert any(item['icon'] == '#i-devices' and item['label'] == '其他终端' for item in result['deviceIcons']), (mode, name, result['deviceIcons'])
            if name == 'firewall':
                result['zoneLayout'] = page.locator('.zone-forwards').evaluate_all("""zones => zones.map(zone => ({
                    direction: getComputedStyle(zone).flexDirection,
                    wrapping: getComputedStyle(zone).flexWrap,
                    centers: [...zone.children].map(child => child.getBoundingClientRect().top + child.getBoundingClientRect().height / 2)
                }))""")
                assert result['zoneLayout'], (mode, name, 'No forwarding zones found')
                assert all(item['direction'] == 'row' and item['wrapping'] == 'nowrap' for item in result['zoneLayout']), (mode, name, result)
                assert all(max(item['centers']) - min(item['centers']) <= 1 for item in result['zoneLayout']), (mode, name, result)
            if name == 'network':
                result['interfaceCards'] = page.locator('#cbi-network-interface .ifacebox-head').evaluate_all("""headers => headers.filter(e => e.getClientRects().length).map(e => ({
                    background: getComputedStyle(e).backgroundColor,
                    badgeBackground: getComputedStyle(e.querySelector('strong')).backgroundColor,
                    withinRow: e.getBoundingClientRect().right <= e.closest('.cbi-section-table-row').getBoundingClientRect().right + 1
                }))""")
                assert result['interfaceCards'], (mode, name, 'No interface cards found')
                assert all(item['background'] == 'rgba(0, 0, 0, 0)' and item['badgeBackground'] != item['background'] and item['withinRow'] for item in result['interfaceCards']), (mode, name, result)
            if name == 'diagnostics':
                result['diagnosticLayout'] = page.evaluate("""() => {
                    const table = document.querySelector('#view > .table');
                    const cards = [...table.querySelectorAll(':scope > tbody > .tr > .td, :scope > .tr > .td')].filter(e=>e.getClientRects().length);
                    const input = document.querySelector('#view input[type="text"]');
                    return {
                        columns: getComputedStyle(table).gridTemplateColumns,
                        rows: cards.map(e=>Math.round(e.getBoundingClientRect().top)),
                        font: getComputedStyle(input).fontFamily,
                        outputFont: getComputedStyle(document.querySelector('.command-output') || input).fontFamily
                    };
                }""")
                assert (len(result['diagnosticLayout']['columns'].split(' ')) == (1 if mode == 'mobile' else 3)), (mode, name, result)
                assert (len(set(result['diagnosticLayout']['rows'])) == (3 if mode == 'mobile' else 1)), (mode, name, result)
            if name == 'turboacc':
                result['turboaccLayout'] = page.evaluate("""() => ({
                    emptyCards: [...document.querySelectorAll('#cbi-turboacc > .cbi-section')].filter(e=>e.querySelector(':scope > .cbi-section-node > .cbi-value[data-widget="CBI.HiddenValue"]:only-child')&&e.getClientRects().length).length,
                    legends: [...document.querySelectorAll('fieldset.cbi-section > legend')].filter(e=>e.getClientRects().length).map(e=>({position:getComputedStyle(e).position,top:e.getBoundingClientRect().top,parentTop:e.parentElement.getBoundingClientRect().top,parentBottom:e.parentElement.getBoundingClientRect().bottom}))
                })""")
                assert result['turboaccLayout']['emptyCards'] == 0, (mode, name, result)
                assert result['turboaccLayout']['legends'], (mode, name, 'No TurboACC status legend found')
                assert all(item['position'] == 'absolute' and item['top'] >= item['parentTop'] + 20 and item['top'] < item['parentBottom'] for item in result['turboaccLayout']['legends']), (mode, name, result)
            if name == 'passwall':
                result['passwallLayout'] = page.evaluate("""() => ({
                    statusCards: [...document.querySelectorAll('.pure-g.status .block.pure-g')].filter(e=>e.getClientRects().length).length,
                    font: getComputedStyle(document.querySelector('.pure-g.status')).fontFamily,
                    tabBounds: [...document.querySelectorAll('#maincontent .cbi-tabmenu > li')].filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().right <= innerWidth + 1),
                    legends: [...document.querySelectorAll('fieldset.cbi-section > legend')].filter(e=>e.getClientRects().length).map(e=>({top:e.getBoundingClientRect().top,parentTop:e.parentElement.getBoundingClientRect().top}))
                })""")
                assert result['passwallLayout']['statusCards'] >= 4 and result['passwallLayout']['tabBounds'], (mode, name, result)
                assert all(item['top'] >= item['parentTop'] + 15 for item in result['passwallLayout']['legends']), (mode, name, result)
            if name == 'opkg':
                result['packageControls'] = page.locator('#view > .controls').count()
                assert result['packageControls'] >= 1 and page.locator('#packages').count() == 1, (mode, name, result)
                page.locator('.yuos-opkg-modes > li[data-mode="installed"] > a').click()
                page.wait_for_timeout(300)
                assert page.locator('.yuos-opkg-modes > li.cbi-tab').get_attribute('data-mode') == 'installed'
                result['installedPackageRows'] = page.locator('#packages .tr:not(.cbi-section-table-titles):not(.placeholder)').count()
                assert result['installedPackageRows'] > 0, (mode, name, result)
                result['packageLayout'] = page.evaluate("""() => {
                    const space = document.querySelector('.yuos-opkg-space');
                    const label = space.querySelector('label');
                    const value = space.querySelector('.yuos-opkg-space-value');
                    const bar = space.querySelector('.cbi-progressbar');
                    const title = bar.getAttribute('title');
                    const match = title.match(/^\\s*(\\d+(?:\\.\\d+)?)%\\s*\\(([^)]+)\\)\\s*$/);
                    const rect = element => element.getBoundingClientRect();
                    const rows = [...document.querySelectorAll('#packages .tr:not(.cbi-section-table-titles):not(.placeholder)')];
                    return {
                        leftAligned: Math.abs(rect(label).left - rect(space).left) <= 1,
                        sameLine: Math.abs(rect(label).top - rect(value).top) <= 3,
                        matchesNativeTitle: !!match && value.textContent === match[1] + '% · ' + match[2],
                        nativeTitle: title,
                        controlGroups: document.querySelectorAll('.yuos-opkg-tools > *').length,
                        headings: space.querySelectorAll('.yuos-opkg-space-heading').length,
                        values: space.querySelectorAll('.yuos-opkg-space-value').length,
                        labels: space.querySelectorAll('label').length,
                        pagerPreserved: document.querySelector('#pager').parentElement.classList.contains('yuos-opkg-pagination'),
                        secondaryButtons: [...document.querySelectorAll('.yuos-opkg-actions .btn')].map(button => ({
                            background: getComputedStyle(button).backgroundColor,
                            color: getComputedStyle(button).color
                        })),
                        rows: rows.slice(0, 5).map(row => ({
                            display: getComputedStyle(row).display,
                            fields: [...row.children].map(cell => ({
                                title: cell.dataset.title,
                                label: getComputedStyle(cell, '::before').content,
                                withinRow: rect(cell).right <= rect(row).right + 1
                            }))
                        }))
                    };
                }""")
                layout = result['packageLayout']
                assert layout['leftAligned'] and layout['sameLine'] and layout['matchesNativeTitle'], (mode, name, layout)
                assert layout['controlGroups'] == 4 and layout['headings'] == 1 and layout['values'] == 1 and layout['labels'] == 1, (mode, name, layout)
                assert layout['pagerPreserved'] and layout['rows'], (mode, name, layout)
                assert all(len(row['fields']) == 5 and all(cell['title'] and cell['withinRow'] for cell in row['fields'][:4]) and row['fields'][4]['withinRow'] for row in layout['rows']), (mode, name, layout)
                assert all(button['background'] == layout['secondaryButtons'][0]['background'] and button['color'] == layout['secondaryButtons'][0]['color'] for button in layout['secondaryButtons']), (mode, name, layout)
                if mode == 'mobile':
                    assert all(row['display'] == 'grid' and all(cell['label'] != 'none' for cell in row['fields'][:4]) for row in layout['rows']), (mode, name, layout)
                page.locator('.yuos-opkg-modes > li[data-mode="installed"] > a').click()
                page.wait_for_timeout(300)
                assert page.locator('.yuos-opkg-modes > li.cbi-tab').get_attribute('data-mode') == 'installed'
                page.locator('input[name="filter"]').fill('yuos-no-matching-package-demo')
                page.locator('input[name="filter"]').press('Space')
                page.locator('input[name="filter"]').press('Backspace')
                page.wait_for_timeout(700)
                assert page.locator('#packages .placeholder').count() == 1, (mode, name, result)
                assert page.locator('.yuos-opkg-space-heading, .yuos-opkg-space-value').count() == 2
                if mode == 'mobile':
                    assert page.locator('#packages .placeholder').evaluate("e=>getComputedStyle(e).display==='block'")
                page.locator('.yuos-opkg-filter button').click()
                page.wait_for_timeout(350)
                assert page.locator('input[name="filter"]').input_value() == ''
                page.locator('.yuos-opkg-modes > li[data-mode="available"] > a').click()
                page.wait_for_timeout(250)
                result['safePackageInteractions'] = ['installed', 'no-match-filter', 'clear-filter', 'available']
            if name == 'overview':
                assert not result['advanced'] and not result['originalStatus'], result
            if name == 'flash':
                assert result['visiblePanels'] == ['操作'], result
                page.locator('.cbi-tabmenu li[data-tab="config"] > a').click()
                page.wait_for_timeout(150)
                assert page.evaluate("""()=>[...document.querySelectorAll('[data-initialized] > [data-tab]')].filter(e=>e.getClientRects().length).map(e=>e.getAttribute('data-tab')).join(',')""") == 'config'
                page.locator('.cbi-tabmenu li[data-tab="操作"] > a').click()
                report[mode]['flashConfigVisible'] = True
            if name == 'bandwidth' and result['tabCount'] > 1:
                page.locator('.cbi-tabmenu > li').nth(1).locator('a').click()
                page.wait_for_timeout(150)
                assert page.evaluate("""()=>[...document.querySelectorAll('[data-initialized] > [data-tab]')].filter(e=>e.getClientRects().length).length""") == 1
                page.locator('.cbi-tabmenu > li').first.locator('a').click()
                report[mode]['bandwidthTabSwitch'] = True
            result['tooltipsChecked'] = []
            if name in ('rules', 'network'):
                containers = page.locator('#view .cbi-tooltip-container, #view .zonebadge')
                checked = 0
                for index in range(containers.count()):
                    container = containers.nth(index)
                    if not container.is_visible() or container.locator('.cbi-tooltip').count() == 0:
                        continue
                    assert container.locator('.cbi-tooltip').evaluate("e=>getComputedStyle(e).display==='none'"), (mode, name, index)
                    container.hover()
                    page.wait_for_timeout(50)
                    assert container.locator('.cbi-tooltip').evaluate("e=>getComputedStyle(e).display!=='none'"), (mode, name, index)
                    if mode == 'mobile':
                        bounds = container.locator('.cbi-tooltip').bounding_box()
                        assert bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= 390, (mode, name, index, bounds)
                    checked += 1
                result['tooltipsChecked'] = checked
                result['keyboardTooltipChecked'] = False
                if mode == 'desktop' and name == 'network':
                    trigger = page.locator('#cbi-network-interface .cbi-tooltip-container').first
                    trigger.focus()
                    assert trigger.locator('.cbi-tooltip').evaluate("e=>getComputedStyle(e).display!=='none'")
                    page.keyboard.press('Tab')
                    assert trigger.locator('.cbi-tooltip').evaluate("e=>getComputedStyle(e).display==='none'")
                    result['keyboardTooltipChecked'] = True
            page.screenshot(path=str(OUT / (mode + '-' + name + '.png')), full_page=True)
            report[mode][name] = result
        context.close()
    assert not report['errors'], report['errors']
    browser.close()
    (OUT / 'verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, ensure_ascii=True, indent=2))
