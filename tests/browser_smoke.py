"""Exercise the local preview with Chrome. Start the static server on port 4879 first."""

from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


URL = 'http://127.0.0.1:4879/'
ROOT = Path(__file__).resolve().parents[1]
CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'

LIVE_EVENTS = {
    'entries': [
        {'id': 'remote', 'company': 'ericsson', 'date': '2026-11-20',
         'title': 'Radio 4890HP remote radio field trial', 'summary': 'PCS + AWS 4T8R',
         'url': 'https://www.ericsson.com/news/remote', 'sourceName': 'Ericsson'},
        {'id': 'aas', 'company': 'ericsson', 'date': '2026-11-21',
         'title': 'AIR 3266 antenna-integrated radio field trial', 'summary': '',
         'url': 'https://www.ericsson.com/news/aas', 'sourceName': 'Ericsson'},
        {'id': 'unknown', 'company': 'nokia', 'date': '2026-11-22',
         'title': 'Nokia AI-RAN cooperation agreement', 'summary': '',
         'url': 'https://www.nokia.com/newsroom/article/', 'sourceName': 'Nokia'},
    ],
    'sources': [], 'lastChecked': '2026-11-22T12:00:00.000Z', 'lastSuccess': '2026-11-22T12:00:00.000Z',
}


with sync_playwright() as playwright, TemporaryDirectory() as temp:
    browser = playwright.chromium.launch(executable_path=CHROME, headless=True)
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
    page.clock.set_fixed_time(datetime.fromisoformat("2026-11-24T09:00:00+08:00"))
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/api/events', lambda route: route.fulfill(json=LIVE_EVENTS))
    page.goto(URL, wait_until='networkidle')
    expect(page.get_by_role('heading', name='行业雷达')).to_be_visible()
    assert page.locator('.hero img').evaluate('(img) => img.naturalWidth') > 500
    feed = page.locator('#events')
    expect(feed.get_by_role('link', name='Radio 4890HP remote radio field trial')).to_be_visible()
    expect(feed.get_by_role('link', name='AIR 3266 antenna-integrated radio field trial')).to_have_count(0)
    expect(feed.get_by_role('link', name='Nokia AI-RAN cooperation agreement')).to_have_count(0)
    page.screenshot(path=str(ROOT / 'desktop-preview.png'))

    page.get_by_role('button', name='待核实线索').click()
    expect(feed.get_by_role('link', name='Nokia AI-RAN cooperation agreement')).to_be_visible()
    expect(feed.get_by_role('link', name='Radio 4890HP remote radio field trial')).to_have_count(0)
    page.get_by_role('button', name='全行业', exact=True).click()
    page.get_by_role('button', name='商用部署', exact=True).click()
    page.get_by_role('link', name='VodafoneThree 在伦敦部署爱立信 AIR 3266').click()
    expect(page.get_by_role('heading', name='VodafoneThree 在伦敦部署爱立信 AIR 3266')).to_be_visible()
    expect(page.get_by_role('link', name='VodafoneThree 商用部署公告')).to_have_attribute('href', 'https://www.vodafonethree.com/rollout-ericsson-ai-ready-massive-mimo-radio-london/')
    page.get_by_role('link', name='AIR 3266', exact=True).click()
    expect(page.get_by_role('heading', name='AIR 3266', exact=True)).to_be_visible()

    search = page.get_by_role('textbox', name='全站搜索')
    search.fill('TA8-AKRC1619833')
    expect(page.locator('#search-results').get_by_role('link').first).to_contain_text('Radio 4890HP')
    search.press('Enter')
    expect(page.get_by_role('heading', name='搜索结果')).to_be_visible()
    page.get_by_role('link', name='Radio 4890HP 48B2/B25 48B66 M01').click()
    expect(page.get_by_role('heading', name='Radio 4890HP', exact=True)).to_be_visible()
    expect(page.get_by_role('link', name='打开结构示意样机')).to_be_visible()
    assert page.request.get(URL + 'assets/rru-structure.html').ok

    page.get_by_role('link', name='打开对比').click()
    expect(page.get_by_role('heading', name='产品对比')).to_be_visible()
    power = page.get_by_role('row').filter(has_text='射频输出功率')
    expect(power).to_contain_text('口径不同')
    expect(power).to_contain_text('每发射端口标称 60 W')
    expect(power).to_contain_text('4 × 100 W')
    expect(power.get_by_role('link', name='查看证据')).to_have_count(2)
    shared = page.get_by_role('row').filter(has_text='双频并发输出')
    expect(shared).to_contain_text('480 W')
    expect(shared).to_contain_text('400 W')
    page.get_by_role('button', name='仅看差异', exact=True).click()
    expect(page.get_by_role('row').filter(has_text='双工模式')).to_have_count(0)
    expect(page.get_by_role('row').filter(has_text='待补证据')).to_have_count(0)
    with page.expect_download() as download:
        page.get_by_role('button', name='导出 CSV').click()
    csv_path = Path(temp) / 'compare.csv'
    download.value.save_as(csv_path)
    assert 'https://api.att.gob.bo/' in csv_path.read_text(encoding='utf-8-sig')
    page.screenshot(path=str(ROOT / 'compare-preview.png'))

    nav = page.get_by_role('navigation', name='主导航')
    nav.get_by_role('link', name='产品库').click()
    expect(page.get_by_role('link', name='AIR 3266', exact=True)).to_have_count(0)
    expect(page.get_by_label('产品发布时间')).to_have_value('recent')
    expect(page.locator('#product-results')).to_contain_text('2023.11.24 至 2026.11.24')
    expect(page.get_by_role('link', name='Radio 4890HP', exact=True)).to_have_count(0)
    doksuri = page.locator('#product-results tr').filter(has_text='AirScale Doksuri')
    expect(doksuri).to_contain_text('2026.03.01')
    doksuri.get_by_role('link', name='AirScale Doksuri', exact=True).click()
    release = page.locator('.detail-table dl > div').filter(has_text='发布时间')
    expect(release).to_contain_text('2026-03-01')
    expect(release.get_by_role('link', name='证据')).to_have_attribute('href', 'https://www.nokia.com/newsroom/nokia-expands-network-portfolio-for-premium-performance-in-the-ai-ran-era-mwc26/')
    nav.get_by_role('link', name='产品库').click()
    page.get_by_label('产品发布时间').select_option('all')
    page.get_by_label('产品厂商').select_option('1finity')
    page.get_by_role('searchbox', name='搜索型号或频段').fill('TA08025-B605')
    expect(page.locator('#product-results tbody tr')).to_have_count(1)
    page.get_by_role('link', name='TA08025-B605', exact=True).click()
    expect(page.get_by_role('heading', name='TA08025-B605')).to_be_visible()
    expect(page.get_by_role('link', name='DISH 站点申报及富士通规格附件')).to_be_visible()
    expect(page.locator('.detail-table')).to_contain_text('n26 + n29 + n71')
    nav.get_by_role('link', name='产品库').click()
    page.get_by_role('button', name='清除条件').click()
    expect(page.get_by_label('产品发布时间')).to_have_value('recent')
    page.get_by_label('产品发布时间').select_option('all')
    page.get_by_role('searchbox', name='搜索型号或频段').fill('Remote Radio')
    expect(page.locator('#product-results').get_by_role('link', name='Radio 4890HP', exact=True)).to_be_visible()
    page.get_by_role('searchbox', name='搜索型号或频段').fill('B66+B2')
    expect(page.get_by_role('link', name='RRU5513w', exact=True)).to_be_visible()
    page.get_by_role('button', name='加入对比 Radio 4438').click()
    expect(nav.get_by_role('link', name='产品对比 3')).to_be_visible()
    nav.get_by_role('link', name='公司图谱').click()
    page.locator('.company-card').filter(has=page.get_by_role('heading', name='华为')).get_by_role('button', name='关注公司').click()
    nav.get_by_role('link', name='我的关注').click()
    page.get_by_label('关注型号').select_option('4890hp')
    page.get_by_label('关注频段组合').fill('PCS + AWS')
    page.get_by_label('关注收发配置').fill('4T8R')
    page.get_by_role('button', name='添加关注条件').click()
    expect(page.get_by_role('link', name='Radio 4890HP remote radio field trial')).to_be_visible()
    page.reload(wait_until='networkidle')
    expect(page.get_by_role('heading', name='华为', exact=True)).to_be_visible()
    expect(page.get_by_role('link', name='Radio 4890HP remote radio field trial')).to_be_visible()
    expect(nav.get_by_role('link', name='产品对比 3')).to_be_visible()
    page.goto(URL + '#compare/4890hp/5513w')
    expect(page.locator('.compare-chips button')).to_have_count(2)
    nav.get_by_role('link', name='产品库').click()
    expect(nav.get_by_role('link', name='产品对比 3')).to_be_visible()
    page.goto(URL + '#radar')
    page.get_by_role('link', name='筛选 PCS/AWS 产品').click()
    expect(page.get_by_label('产品发布时间')).to_have_value('recent')
    expect(page.locator('#product-results').get_by_role('link', name='Radio 4890HP', exact=True)).to_have_count(0)
    page.get_by_label('产品发布时间').select_option('all')
    expect(page.locator('#product-results').get_by_role('link', name='Radio 4890HP', exact=True)).to_be_visible()
    expect(page.locator('#product-results').get_by_role('link', name='Radio 4438', exact=True)).to_be_visible()
    expect(page.locator('#product-results').get_by_role('link', name='RRU5513w', exact=True)).to_be_visible()
    expect(page.locator('#product-results').get_by_role('link', name='AirScale Osprey 8')).to_have_count(0)
    page.goto(URL + '#compare/4890hp/4438/5513w')
    expect(page.locator('.compare-chips button')).to_have_count(3)
    page.get_by_role('button', name='待补证据', exact=True).click()
    expect(page.get_by_role('row').filter(has_text='待补证据').first).to_be_visible()
    assert not errors, errors

    mobile = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    mobile.route('**/api/events', lambda route: route.fulfill(json=LIVE_EVENTS))
    mobile.goto(URL, wait_until='networkidle')
    expect(mobile.get_by_role('heading', name='行业雷达')).to_be_visible()
    assert mobile.locator('body').evaluate('(body) => body.scrollWidth') == 390
    mobile.screenshot(path=str(ROOT / 'mobile-preview.png'))
    mobile.get_by_role('button', name='切换导航').click()
    mobile.get_by_role('navigation', name='主导航').get_by_role('link', name='行业雷达').click()
    expect(mobile.get_by_role('button', name='切换导航')).to_have_attribute('aria-expanded', 'false')
    mobile.get_by_role('button', name='切换导航').click()
    mobile.get_by_role('navigation', name='主导航').get_by_role('link', name='产品对比 2').click()
    expect(mobile.get_by_role('heading', name='产品对比')).to_be_visible()
    assert mobile.locator('.table-wrap').evaluate('(table) => table.scrollWidth > table.clientWidth')
    assert mobile.locator('body').evaluate('(body) => body.scrollWidth') == 390
    browser.close()

print('Desktop and mobile browser smoke checks passed.')
