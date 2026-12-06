import { catalogSnapshot, companies, events, fields, products, snapshot, sources, stages, topics } from './data.mjs';
import { compareRows, enrichEvent, equipmentScope, filterEvents, matchesBandCombination, matchesChannels, matchesQuery, matchesWatch, releaseWindowStart, releasedWithinThreeYears, toggleSelection } from './model.mjs';
import { icon } from './icons.mjs';

const byId = (collection, id) => collection.find(item => item.id === id);
const company = id => byId(companies, id);
const product = id => byId(products, id);
const main = document.querySelector('#main');
const sidebar = document.querySelector('#sidebar');
const topbar = document.querySelector('#topbar');
const navItems = [
  ['radar','radar','行业雷达'], ['companies','building','公司图谱'], ['products','box','产品库'], ['compare','compare','产品对比'],
  ['trends','trend','趋势专题'], ['coverage','layers','信源覆盖'], ['following','bookmark','我的关注'],
];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const beijingTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const beijingDay = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Shanghai', dateStyle: 'short'});
const sourceStatuses = {
  ok: ['检查成功','green'], error: ['检查失败','red'], waiting: ['等待检查','amber'],
};
const liveCacheKey = 'rru-radar-official-feed';
const live = {
  events: [], sources: [], lastChecked: null, lastSuccess: null,
  loading: false, ready: false, readError: false, refreshing: false,
};
const curatedEvents = events.map(event => enrichEvent(event,products));
const curatedSourceUrls = new Set(curatedEvents.map(event => canonicalEventUrl(sources[event.source][1])));
let eventRecords = curatedEvents;
let liveRequest;

function httpsUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch { return ''; }
}

function canonicalEventUrl(value) {
  const href = httpsUrl(value);
  if (!href) return '';
  const url = new URL(href);
  for (const name of [...url.searchParams.keys()]) {
    if (/^utm_|^(?:fbclid|gclid)$/iu.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();
  return `${url.origin}${url.pathname.replace(/\/+$/u,'')}${url.search}`;
}

function officialStage(title) {
  if (/\b(?:type approval|certification granted|receives certification|obtains certification)\b|获(?:得)?(?:监管认证|型式批准)/iu.test(title)) return 'cert';
  if (/\b(?:trial|interoperability test|field test)\b|试验|试点|互通测试/iu.test(title)) return 'test';
  if (/\b(?:deploys|goes live|commercial deployment of)\b|投入商用|部署上线/iu.test(title) && !/\b(?:plans?|will|to deploy)\b|计划|将部署/iu.test(title)) return 'deploy';
  if (/\b(?:launches|introduces|unveils)\b|推出|发布/iu.test(title)) return 'launch';
  return 'official';
}

function officialEvent(entry) {
  if (!entry || typeof entry.id !== 'string' || !entry.id || !entry.id.isWellFormed() || !company(entry.company)
    || typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !Number.isFinite(Date.parse(entry.date))
    || typeof entry.title !== 'string' || !entry.title.trim()) return null;
  return enrichEvent({
    id: 'official-' + entry.id, company: entry.company, date: entry.date, title: entry.title,
    summary: typeof entry.summary === 'string' ? entry.summary : '',
    sourceName: typeof entry.sourceName === 'string' && entry.sourceName.trim() ? entry.sourceName : '厂商官网',
    url: httpsUrl(entry.url), stage: officialStage(entry.title), region: '待核实',
  },products);
}

function formatCheckTime(value) {
  const milliseconds = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(milliseconds) ? beijingTime.format(milliseconds) : '';
}

const supportsLive = () => ['http:', 'https:'].includes(location.protocol);
const canReadLive = () => supportsLive() && navigator.onLine !== false;

function liveStatusText() {
  const checked = formatCheckTime(live.lastChecked);
  if (checked) return '上次官网检查 ' + checked;
  if (!supportsLive()) return '本地样本预览';
  if (!canReadLive()) return '网络离线';
  if (live.loading) return '正在读取官网动态';
  if (live.readError) return '官网动态暂不可用';
  return '等待首次官网检查';
}

function updateLiveStatus() {
  document.querySelectorAll('[data-live-status]').forEach(node => { node.textContent = liveStatusText(); });
  const refresh = document.querySelector('[data-live-refresh]');
  if (refresh) {
    refresh.disabled = !canReadLive();
    refresh.setAttribute('aria-disabled', String(refresh.disabled || live.refreshing));
    refresh.textContent = live.refreshing ? '正在检查…' : '立即更新';
    document.querySelector('#official-coverage').innerHTML = officialCoverage();
  }
}

function applyOfficialData(data) {
  if (!Array.isArray(data?.entries) || !Array.isArray(data.sources)) throw new Error('Invalid official feed');
  const entries = data.entries.map(officialEvent).filter(event => event && !curatedSourceUrls.has(canonicalEventUrl(event.url)));
  const changed = JSON.stringify(entries) !== JSON.stringify(live.events);
  const firstRead = !live.ready;
  live.events = entries;
  live.sources = data.sources.filter(source => source && typeof source === 'object');
  live.lastChecked = data.lastChecked;
  live.lastSuccess = data.lastSuccess;
  live.ready = true;
  if (changed) eventRecords = [...curatedEvents, ...entries].sort((a,b) => b.date.localeCompare(a.date));
  return {changed, firstRead};
}

function restoreOfficialData() {
  if (!supportsLive()) return;
  try {
    const cached = localStorage.getItem(liveCacheKey);
    if (cached) applyOfficialData(JSON.parse(cached));
  } catch { /* Ignore missing or invalid browser cache. */ }
}

async function loadLiveEvents() {
  if (!canReadLive()) return false;
  if (liveRequest) return liveRequest;
  live.loading = true;
  updateLiveStatus();
  liveRequest = (async () => {
    try {
      const response = await fetch('./api/events', {cache: 'no-store'});
      if (!response.ok) throw new Error('Official feed unavailable');
      const data = await response.json();
      const {changed, firstRead} = applyOfficialData(data);
      try { localStorage.setItem(liveCacheKey, JSON.stringify(data)); } catch { /* Browser cache is optional. */ }
      live.readError = false;
      if (state.page === 'radar' && (changed || firstRead)) {
        renderEvents();
      } else if (changed && state.page === 'following') {
        renderWatchEvents();
      } else if (changed && ['company','product','event','search','trends'].includes(state.page)) {
        renderPage();
      }
      if (changed && !document.querySelector('#search-results').hidden) updateSearch();
      return true;
    } catch {
      live.readError = true;
      return false;
    } finally {
      live.loading = false;
      liveRequest = null;
      updateLiveStatus();
    }
  })();
  return liveRequest;
}

async function refreshOfficialEvents() {
  if (!canReadLive() || live.refreshing) return;
  live.refreshing = true;
  updateLiveStatus();
  try {
    const response = await fetch('./api/refresh', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}',
    });
    if (response.status === 409) {
      toast('已有官网检查正在进行');
      return;
    }
    if (!response.ok) throw new Error('Official refresh failed');
    const result = await response.json();
    if (liveRequest) await liveRequest;
    const updated = await loadLiveEvents();
    const newCount = Number.isSafeInteger(result.newCount) && result.newCount >= 0 ? result.newCount : 0;
    toast(updated ? '官网检查完成，新增 ' + newCount + ' 条' : '官网检查完成，暂时无法读取最新动态');
  } catch {
    toast('暂时无法发起官网检查，请稍后重试');
  } finally {
    live.refreshing = false;
    updateLiveStatus();
  }
}

function readList(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(`rru-radar-${key}`));
    return Array.isArray(value) ? value : fallback;
  } catch { return fallback; }
}

function saveList(key, value) {
  try { localStorage.setItem(`rru-radar-${key}`, JSON.stringify(value)); } catch { /* Private storage may be disabled. */ }
}

let personalSelection = readList('compare', ['4890hp','5513w']).filter(id => product(id)).slice(0, 4);

const equipmentLabels = {remote:'Remote Radio', aas:'AAS / AAU', unknown:'形态待核实'};
const equipmentViews = [['remote','Remote Radio'], ['unknown','待核实线索'], ['all','全行业']];
const pcsAws = 'PCS + AWS';
const pcsComparison = 'compare/4890hp/4438/5513w';
const watchFields = ['modelId','bands','channels','stage'];
const watchBlank = Object.fromEntries(watchFields.map(field => [field,'']));
const cleanWatch = rule => Object.fromEntries(watchFields.map(field => [field,typeof rule?.[field] === 'string' ? rule[field].trim().slice(0,80) : '']));

const state = {
  page: 'radar', id: '', stage: '', eventCompany: '', days: 0, region: '', eventScope: 'remote', eventBands: '',
  companyFilter: '', productScope: 'remote', productPeriod: 'recent', productBands: '', productChannels: '', productQuery: '', selected: personalSelection,
  following: readList('following', []).filter(id => company(id)), watch: readList('project-watch',[]).map(cleanWatch).filter(rule => watchFields.some(field => rule[field])),
  watchScope: 'remote', compareMode: '', query: '', menu: false,
};

const evidenceUrl = (id, page) => page ? `${sources[id][1].split('#')[0]}#page=${page}` : sources[id][1];
const sourceLink = (id, label, page) => {
  const [name] = sources[id];
  return `<a class="source-link" href="${esc(evidenceUrl(id,page))}" target="_blank" rel="noopener noreferrer">${esc(label || name)}${icon('external')}</a>`;
};
const officialLink = (url, label) => {
  const href = httpsUrl(url);
  return href ? `<a class="source-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}${icon('external')}</a>` : '';
};
const eventPath = event => `event/${encodeURIComponent(event.id)}`;
const companyMark = org => `<span class="company-mark ${org.color}" aria-hidden="true">${org.mark}</span>`;
const companyName = id => company(id).name;
const formatDate = date => date.replaceAll('-', '.');
const stageTag = id => `<span class="stage ${stages[id][1]}">${stages[id][0]}</span>`;
const empty = (title, text) => `<div class="empty">${icon('search')}<strong>${title}</strong><p>${text}</p></div>`;
const navLink = (view, text, cls = 'button') => `<a class="${cls}" href="#${view}">${text}</a>`;
const select = (id, label, choices, value) => `<label class="select-wrap"><span class="sr-only">${label}</span><select id="${id}" aria-label="${label}">${choices.map(([key, name]) => `<option value="${key}" ${String(value) === key ? 'selected' : ''}>${name}</option>`).join('')}</select>${icon('chevron')}</label>`;

const inEquipmentView = (view, equipment) => view === 'all' || view === equipment;
const scopeButtons = (target, view) => `<div class="tabs equipment-tabs" role="group" aria-label="设备范围">${equipmentViews.map(([id,label]) => `<button type="button" data-scope-target="${target}" data-scope="${id}" aria-pressed="${view === id}">${label}</button>`).join('')}</div>`;
const workInput = (id,label,placeholder,value='',name=id) => `<label class="field-search work-input"><span class="sr-only">${label}</span><input type="search" id="${id}" name="${name}" aria-label="${label}" placeholder="${placeholder}" maxlength="80" value="${esc(value)}"></label>`;
const knownModels = event => (event.models ?? []).map(product).filter(Boolean);

function watchIdentity(rule) { return watchFields.map(field => rule[field].toUpperCase()).join('\u0000'); }

function addWatch(rule) {
  const clean = cleanWatch(rule);
  if (!watchFields.some(field => clean[field])) { toast('填写至少一个关注条件'); return false; }
  if (state.watch.some(item => watchIdentity(item) === watchIdentity(clean))) { toast('该关注条件已存在'); return false; }
  state.watch = [...state.watch,clean];
  saveList('project-watch',state.watch);
  toast('已加入项目关注');
  return true;
}

function followButton(id) {
  const added = state.following.includes(id);
  return `<button class="button small ${added ? 'is-picked' : ''}" type="button" data-follow="${id}" aria-pressed="${added}">${icon(added ? 'check' : 'plus')}${added ? '已关注' : '关注公司'}</button>`;
}

function compareButton(id, compact = false) {
  const added = state.selected.includes(id);
  return `<button class="button small ${added ? 'is-picked' : ''}" type="button" data-compare="${id}" aria-pressed="${added}" aria-label="${added ? '移出对比' : '加入对比'} ${product(id).name}">${icon(added ? 'check' : 'plus')}${added ? '已加入' : compact ? '对比' : '加入对比'}</button>`;
}

function watchModelButton(id) {
  const added = state.watch.some(rule => watchIdentity(rule) === watchIdentity({...watchBlank,modelId:id}));
  return `<button type="button" class="button small ${added ? 'is-picked' : ''}" data-watch-model="${id}" aria-pressed="${added}">${icon('bookmark')}${added ? '已关注型号' : '关注型号'}</button>`;
}

function heading(title, description, action = '') {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function renderShell() {
  if (!topbar.childElementCount) topbar.innerHTML = `<button type="button" class="icon-button menu-button" data-menu aria-label="切换导航" aria-expanded="false">${icon('menu')}</button>
    <a class="brand" href="#radar" aria-label="RRU Radar 首页"><span class="brand-mark">${icon('radar')}</span><span><strong>RRU Radar</strong><small>射频市场洞察</small></span></a>
    <div class="search-box"><form id="global-form" role="search">${icon('search')}<input id="global-search" aria-label="全站搜索" placeholder="搜索公司、型号、认证或动态" autocomplete="off" value="${esc(state.query)}"><kbd>/</kbd></form><div id="search-results" class="search-results" hidden></div></div>
    <a href="#coverage" class="header-date" title="北京时间">${icon('calendar')}<span data-live-status>${esc(liveStatusText())}</span></a>`;
  topbar.querySelector('[data-menu]').setAttribute('aria-expanded',state.menu);
  const active = {company:'companies', product:'products', search:'', event:'radar'}[state.page] ?? state.page;
  sidebar.classList.toggle('open', state.menu);
  sidebar.innerHTML = `<nav aria-label="主导航">${navItems.map(([page, symbol, title]) => `<a href="#${page}" ${page === active ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${title}</span>${page === 'compare' && state.selected.length ? `<span class="nav-count">${state.selected.length}</span>` : ''}</a>`).join('')}</nav>
    <div class="side-foot">${icon('layers')}<div><strong>行业公开资料</strong><small>官网动态与人工样本</small></div></div>`;
}

function readRoute() {
  const [rawPage, rawId, ...extra] = location.hash.slice(1).split('/');
  const allowed = [...navItems.map(([id]) => id), 'company','product','event','search'];
  state.page = allowed.includes(rawPage) ? rawPage : 'radar';
  try { state.id = decodeURIComponent(rawId ?? ''); } catch { state.id = ''; }
  if (state.page === 'products' && state.id === 'pcs-aws') {
    state.productScope = 'remote';
    state.productPeriod = 'recent';
    state.productBands = pcsAws;
    state.productQuery = state.productChannels = state.companyFilter = '';
  }
  state.selected = state.page === 'compare' && state.id
    ? [...new Set([state.id, ...extra].filter(id => product(id)))].slice(0, 4)
    : personalSelection;
  if (state.page === 'search') state.query = state.id;
  state.menu = false;
  renderShell();
  if (state.page === 'search') {
    document.querySelector('#global-search').value = state.query;
    document.querySelector('#search-results').hidden = true;
  }
  renderPage();
  window.scrollTo(0, 0);
}

function hero() {
  return `<section class="hero" aria-labelledby="radar-title"><div class="hero-copy"><div class="hero-kicker">${icon('tower')} Remote Radio 工作台</div><h1 id="radar-title">行业雷达</h1><p>跟踪远端射频单元的型号、频段、认证与部署变化。</p><div class="hero-actions">${navLink('products/pcs-aws','筛选 PCS/AWS 产品','button primary')}${navLink(pcsComparison,'查看双频对比','button hero-secondary')}</div></div><figure class="hero-image"><img src="./assets/radio.webp" alt="挂载在塔杆上的基站远端射频单元示意"><figcaption>射频设备示意</figcaption></figure></section>`;
}

function stats() {
  const statistics = [
    ['building','blue',companies.length,'已收录厂商','companies'], ['box','violet',products.filter(model => equipmentScope(model) === 'remote').length,'Remote Radio 记录','products'],
    ['activity','green',eventRecords.filter(event => event.equipment === 'remote').length,'Remote Radio 动态','radar', 'all-event-count'], ['file','amber',Object.keys(sources).length,'可核对资料','coverage'],
  ];
  return `<div class="stats" aria-label="收录统计">${statistics.map(([symbol,color,value,label,href,id]) => `<a href="#${href}" class="stat"><span class="glyph ${color}">${icon(symbol)}</span><span><strong${id ? ` id="${id}"` : ''}>${value}</strong><small>${label}</small></span></a>`).join('')}</div>`;
}

function eventCard(event, expanded = false) {
  const stage = stages[event.stage];
  const org = company(event.company);
  const official = Boolean(event.sourceName);
  const title = esc(event.title);
  const models = knownModels(event);
  const labels = [equipmentLabels[event.equipment], official ? '官网线索' : '人工核对'];
  if (event.bands.length) labels.push(`${event.bandScope === 'event' ? '本次频段' : '关联频段'} ${event.bands.join(' / ')}`);
  if (event.channels.length) labels.push(`关联通道 ${event.channels.join(' / ')}`);
  const modelLinks = models.map(model => `<a class="event-model" href="#product/${model.id}">${esc(model.name)}</a>`).join('');
  const original = official ? officialLink(event.url, expanded ? event.sourceName : '原文') : sourceLink(event.source, expanded ? undefined : '原文');
  return `<article class="event-card${official ? ' official-event' : ''}"><div class="event-glyph glyph ${stage[1]}">${icon(stage[2])}</div><div class="event-content">
    <div class="event-meta">${stageTag(event.stage)}<a href="#company/${org.id}">${org.name}</a><span class="meta-dot"></span><span>${esc(event.region)}</span><time datetime="${esc(event.date)}">${formatDate(event.date)}</time></div>
    ${expanded ? `<h1>${title}</h1>` : `<h3><a href="#${esc(eventPath(event))}">${title}</a></h3>`}${event.summary ? `<p>${esc(event.summary)}</p>` : ''}
    <div class="event-tail"><div class="tags">${modelLinks}${labels.map(label => `<span>${esc(label)}</span>`).join('')}</div>${expanded && !official ? '' : original}</div>
    ${expanded && !official ? `<div class="insight"><strong>事件解读</strong><p>${esc(event.insight)}</p></div>${event.occurred ? `<p class="context">事件时间　${esc(event.occurred)}</p>` : ''}<div class="detail-actions">${original}</div>` : ''}
    </div></article>`;
}

function companiesAside() {
  const remoteVendors = companies.map(org => ({org, count:products.filter(model => model.company === org.id && equipmentScope(model) === 'remote').length})).filter(vendor => vendor.count);
  return `<section class="panel compare-pick"><div class="panel-head"><h2>${icon('compare')}PCS / AWS 双频对比</h2></div><div class="tags pick-models">${['4890hp','4438','5513w'].map(id => `<a class="event-model" href="#product/${id}">${product(id).name}</a>`).join('')}</div>${navLink(pcsComparison,'打开规格对比表','button block')}</section>
    <section class="panel watch-panel"><div class="panel-head"><h2>${icon('building')}重点厂商</h2>${navLink('companies','查看全部','text-link')}</div>
    ${remoteVendors.map(({org,count}) => `<a class="watch-row" href="#company/${org.id}">${companyMark(org)}<span><strong>${org.name}</strong><small>${org.en}</small></span><span class="watch-count">${count} 条 Remote Radio</span></a>`).join('')}</section>`;
}

function renderEvents() {
  const referenceDay = live.ready ? beijingDay.format() : snapshot;
  const filtered = filterEvents(eventRecords, { company: state.eventCompany, stage: state.stage, days: state.days, snapshot: referenceDay, region: state.region, equipment: state.eventScope === 'all' ? '' : state.eventScope, bands: state.eventBands });
  const feed = document.querySelector('#events');
  const count = document.querySelector('#all-event-count');
  if (count) count.textContent = eventRecords.filter(event => event.equipment === 'remote').length;
  if (feed) feed.innerHTML = `<div class="result-label">${filtered.length} 条事件</div>${filtered.length ? filtered.map(event => eventCard(event)).join('') : empty('当前条件下没有事件','调整筛选范围后再查看。')}`;
}

function radarPage() {
  main.innerHTML = `${hero()}${stats()}<div class="radar-grid"><section class="feed" aria-labelledby="updates-title"><div class="section-title"><div><h2 id="updates-title">行业动态</h2><a href="#coverage" class="mobile-check-status" data-live-status>${esc(liveStatusText())}</a></div>${select('event-days','时间范围',[['0','全部时间'],['30','近 30 天'],['90','近 90 天'],['365','近一年']],String(state.days))}</div>
    ${scopeButtons('eventScope',state.eventScope)}<div class="filters"><div class="tabs" aria-label="事件类型">${[['','全部动态'], ...Object.entries(stages).map(([id,[label]]) => [id,label])].map(([id,label]) => `<button type="button" data-stage="${id}" aria-pressed="${id === state.stage}">${label}</button>`).join('')}</div></div>
    <div class="filter-secondary">${workInput('event-bands','事件频段组合','频段组合，如 PCS + AWS',state.eventBands)}${select('event-company','事件公司',[['','所有厂商'], ...companies.map(org => [org.id,org.name])],state.eventCompany)}${select('event-region','事件地区',[['','所有地区'], ...[...new Set([...events.map(event => event.region),'待核实'])].map(region => [region,region])],state.region)}</div><div id="events"></div></section><aside class="radar-aside">${companiesAside()}</aside></div>`;
  renderEvents();
}

function companyCard(org) {
  return `<article class="panel company-card"><div class="company-card-head">${companyMark(org)}<div><h2><a href="#company/${org.id}">${org.name}</a></h2><p>${org.en} / ${org.region}</p></div>${followButton(org.id)}</div><p>${org.summary}</p><div class="tags">${org.focus.map(label => `<span>${label}</span>`).join('')}</div><div class="card-actions">${navLink(`company/${org.id}`,'公司档案','text-link')}<span>${products.filter(model => model.company === org.id).length} 条产品记录</span></div></article>`;
}

const productOrder = new Intl.Collator('en', { numeric: true });
const catalogOrder = (first, second) => {
  const launchOrder = (second.specs.release?.value ?? '').localeCompare(first.specs.release?.value ?? '');
  if (launchOrder) return launchOrder;
  const vendorOrder = companies.findIndex(org => org.id === first.company) -
    companies.findIndex(org => org.id === second.company);
  return vendorOrder || productOrder.compare(first.name, second.name);
};

function productTable(records) {
  if (!records.length) return empty('没有匹配的产品','尝试更换发布时间、厂商或搜索条件。');
  return `<div class="panel table-wrap" tabindex="0" aria-label="产品记录"><table class="data-table"><thead><tr><th>型号 / 变体</th><th>厂商</th><th>发布时间</th><th>设备类型</th><th>频段组合</th><th>收发通道</th><th>对比</th></tr></thead><tbody>${[...records].sort(catalogOrder).map(model => `<tr><th scope="row"><a href="#product/${model.id}">${esc(model.name)}</a><small>${esc(model.variant)}</small><small class="row-status">${esc(model.scope)}</small></th><td><a href="#company/${model.company}">${companyName(model.company)}</a></td><td>${model.specs.release ? `<time datetime="${esc(model.specs.release.value)}">${formatDate(model.specs.release.value)}</time>` : '<span class="muted">待核实</span>'}</td><td>${equipmentLabels[equipmentScope(model)]}</td><td>${model.specs.bands ? esc(model.specs.bands.value) : '<span class="muted">待补证据</span>'}</td><td>${model.specs.channels ? esc(model.specs.channels.value) : '<span class="muted">待补证据</span>'}</td><td>${compareButton(model.id,true)}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderProducts() {
  const today = beijingDay.format();
  const start = releaseWindowStart(today);
  const recent = state.productPeriod === 'recent';
  const records = products.filter(model => inEquipmentView(state.productScope,equipmentScope(model)) &&
    (!recent || releasedWithinThreeYears(model, today, start)) &&
    (!state.companyFilter || model.company === state.companyFilter) && matchesBandCombination(model,state.productBands) &&
    matchesChannels(model,state.productChannels) && matchesQuery({...model, manufacturer: companyName(model.company)},state.productQuery));
  document.querySelector('#product-results').innerHTML = `<div class="result-label">${records.length} 条产品记录${recent ? ` · ${formatDate(start)} 至 ${formatDate(today)}` : ''}</div>${productTable(records)}`;
}

function productPage() {
  main.innerHTML = `${heading('产品库','按型号、料号、认证编号或频段查找远端射频设备。',navLink('compare',`${icon('compare')}产品对比 · ${state.selected.length}`,'button primary'))}${scopeButtons('productScope',state.productScope)}<div class="catalog-filters"><label class="field-search">${icon('search')}<input id="product-query" type="search" aria-label="搜索型号或频段" placeholder="型号、料号、频段或认证编号" value="${esc(state.productQuery)}"></label>${workInput('product-bands','产品频段组合','频段组合，如 PCS + AWS',state.productBands)}${workInput('product-channels','产品收发配置','收发配置，如 4T8R',state.productChannels)}${select('product-period','产品发布时间',[['recent','近三年发布'],['all','全部发布时间']],state.productPeriod)}${select('product-company','产品厂商',[['','所有厂商'], ...companies.map(org => [org.id,org.name])],state.companyFilter)}<button class="button" type="button" data-clear-products>清除条件</button></div><div id="product-results"></div>`;
  renderProducts();
}

function companyPage(org) {
  if (!org) return notFound();
  const related = eventRecords.filter(event => event.company === org.id);
  const today = beijingDay.format();
  const recentModels = products.filter(model => model.company === org.id &&
    equipmentScope(model) === 'remote' && releasedWithinThreeYears(model, today));
  main.innerHTML = `<div class="breadcrumb">${navLink('companies','公司图谱','text-link')}<span>/</span>${org.name}</div>${heading(org.name,`${org.en} / ${org.region}`,followButton(org.id))}
    <section class="panel info-panel"><p>${org.summary}</p><div class="tags">${org.focus.map(label => `<span>${label}</span>`).join('')}</div>${sourceLink(org.source)}</section><h2 class="detail-title">近三年发布的 Remote Radio</h2>${productTable(recentModels)}<h2 class="detail-title">公司时间线</h2>${related.length ? related.map(event => eventCard(event)).join('') : empty('暂无已收录事件','可在上方查看已收录的产品资料。')}`;
}

function productDetail(model) {
  if (!model) return notFound();
  const related = eventRecords.filter(event => event.models.includes(model.id));
  main.innerHTML = `<div class="breadcrumb">${navLink('products','产品库','text-link')}<span>/</span>${esc(model.name)}</div>${heading(esc(model.name),`${esc(model.variant)} / ${companyName(model.company)} / ${esc(model.scope)} / ${equipmentLabels[equipmentScope(model)]}`,`<div class="detail-actions">${compareButton(model.id)}${navLink('compare','打开对比')}${watchModelButton(model.id)}</div>`)}
    <div class="panel data-table detail-table"><dl>${fields.map(field => `<div><dt>${field.label}</dt><dd>${model.specs[field.id] ? `<strong>${esc(model.specs[field.id].value)}</strong><small>${esc(model.specs[field.id].basis)}</small>${sourceLink(model.specs[field.id].source,'证据',model.specs[field.id].page)}` : '<span class="muted">待补证据</span>'}</dd></div>`).join('')}</dl></div>
    <section class="panel info-panel"><h2>基础资料</h2>${sourceLink(model.source)}${model.note ? `<p>${esc(model.note)}</p>` : ''}${['4890hp','5513w'].includes(model.id) ? '<a class="source-link" href="./assets/rru-structure.html" target="_blank" rel="noopener noreferrer">打开结构示意样机</a>' : ''}</section>${related.length ? `<h2 class="detail-title">相关事件</h2>${related.map(event => eventCard(event)).join('')}` : ''}`;
}

function selectedModels() { return state.selected.map(product).filter(Boolean); }

function comparisonPage() {
  const records = selectedModels();
  const rows = compareRows(records, fields, state.compareMode);
  const hasMultiple = records.length >= 2;
  const rowControls = [['','全部规格'], ['differences','仅看差异'], ['missing','待补证据']].map(([id,label]) => `<button type="button" data-compare-mode="${id}" aria-pressed="${state.compareMode === id}">${label}</button>`).join('');
  main.innerHTML = `${heading('产品对比','逐项核对频段、射频性能和公开证据。', navLink('products',`${icon('plus')}从产品库选型号`))}
    <div class="compare-tools"><div class="compare-chips">${records.map(model => `<button type="button" class="button chip" data-compare="${model.id}" aria-label="移除 ${esc(model.name)}">${esc(model.name)}${icon('close')}</button>`).join('')}<small>${records.length} / 4</small></div><div class="compare-options"><button class="button small" data-copy ${!hasMultiple ? 'disabled' : ''}>${icon('link')}复制链接</button><button class="button small" data-export ${!hasMultiple || !rows.length ? 'disabled' : ''}>${icon('download')}导出 CSV</button></div></div>
    ${hasMultiple ? `<div class="tabs equipment-tabs" role="group" aria-label="对比字段范围">${rowControls}</div>${rows.length ? `<div class="panel table-wrap" tabindex="0" aria-label="型号对比表"><table class="data-table compare-table"><thead><tr><th>规格与证据</th>${records.map(model => `<th scope="col"><a href="#product/${model.id}">${esc(model.name)}</a><small>${companyName(model.company)} / ${esc(model.variant)}</small><small>${esc(model.scope)}</small></th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr><th scope="row">${row.label}${row.status !== '相同' ? `<small class="row-status ${row.status === '口径不同' ? 'amber' : ''}">${row.status}</small>` : ''}${row.missing && row.status !== '待补证据' ? '<small class="row-status">部分待补证据</small>' : ''}</th>${row.cells.map(cell => `<td>${cell ? `<strong>${esc(cell.value)}</strong>${cell.basis ? `<small>${esc(cell.basis)}</small>` : ''}${sourceLink(cell.source,'查看证据',cell.page)}` : '<span class="muted">待补证据</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="table-caption">「口径不同」表示公开资料中的适用范围、负载条件或功率定义不同。</p>` : empty('当前没有匹配字段','可切换到全部规格或其他对比范围。')}` : empty('请选择至少 2 个型号','产品库支持同时选择最多 4 个型号。')}`;
}

function officialCoverage() {
  const checked = formatCheckTime(live.lastChecked) || '尚无记录';
  const successful = formatCheckTime(live.lastSuccess) || '尚无记录';
  const status = !supportsLive() ? '当前为本地预览。'
    : !canReadLive() ? '网络离线。'
    : live.loading ? '正在读取官网动态。'
    : live.readError ? '暂时无法读取官网动态。' : '';
  const details = live.sources.map(source => {
    const [label,color] = Object.hasOwn(sourceStatuses,source.status) ? sourceStatuses[source.status] : sourceStatuses.waiting;
    const org = company(source.company);
    const name = source.name || org?.name || '厂商官网';
    const count = Number.isSafeInteger(source.count) && source.count >= 0 ? source.count : 0;
    return `<div class="official-source"><span class="glyph blue">${icon('file')}</span><div class="official-source-info">
      <div class="official-source-name"><strong>${esc(name)}</strong><span class="stage ${color}">${label}</span></div>
      <small>${org ? esc(org.name) + ' · ' : ''}${count} 条收录</small>
      <small>上次检查 ${esc(formatCheckTime(source.lastChecked) || '尚无记录')}<span>上次成功 ${esc(formatCheckTime(source.lastSuccess) || '尚无记录')}</span></small>
      ${source.error && source.status === 'error' ? `<small class="source-error">${esc(source.error)}</small>` : ''}
    </div>${officialLink(source.url,'打开来源')}</div>`;
  }).join('');
  return `<p class="official-check-summary" role="status">上次检查 ${esc(checked)} · 上次成功 ${esc(successful)}${status ? `<span>${esc(status)}</span>` : ''}</p>${details ? `<div class="source-list official-source-list">${details}</div>` : ''}`;
}

function coveragePage() {
  main.innerHTML = `${heading('信源覆盖','查看官网检查状态和人工样本出处。')}
    <section class="panel info-panel official-panel" aria-labelledby="official-sources-title">
      <div class="official-panel-head"><div><h2 id="official-sources-title">厂商官网动态</h2><p>每日按北京时间 08:00 / 14:00 / 20:00 检查官网。自动收录内容可在事件中打开原文。</p></div>
      <button type="button" class="button primary" data-live-refresh ${canReadLive() ? '' : 'disabled'} aria-disabled="${!canReadLive() || live.refreshing}">${live.refreshing ? '正在检查…' : '立即更新'}</button></div>
      <div id="official-coverage">${officialCoverage()}</div>
    </section>
    <h2 class="detail-title">人工样本</h2><div class="panel info-panel"><p>产品目录于 ${formatDate(catalogSnapshot)} 核对，收录 ${companies.length} 家厂商的 ${products.length} 条公开产品记录。行业事件人工样本整理于 ${formatDate(snapshot)}，共 ${events.length} 条。</p></div>
    <h2 class="detail-title">样本公开来源</h2><div class="panel source-list">${Object.entries(sources).map(([id,[name,,type]]) => `<div><span class="glyph blue">${icon('file')}</span><span><strong>${name}</strong><small>${type}</small></span>${sourceLink(id,'打开来源')}</div>`).join('')}</div>`;
}

function trendsPage() {
  main.innerHTML = `${heading('趋势专题','按技术方向查看发布、认证、互通与部署的证据。')}
    <div class="topic-grid">${topics.map(topic => `<section class="panel topic"><div class="glyph blue">${icon('trend')}</div><h2>${topic.name}</h2><p>${topic.summary}</p><ul>${topic.events.map(id => {const event = byId(events,id); return `<li><time datetime="${event.date}">${formatDate(event.date)}</time><div>${stageTag(event.stage)}<a href="#event/${id}">${event.title}</a></div></li>`;}).join('')}</ul></section>`).join('')}</div>`;
}

function followingPage() {
  const records = companies.filter(org => state.following.includes(org.id));
  main.innerHTML = `${heading('我的关注','项目条件和厂商关注保存在当前浏览器。',navLink('companies','浏览公司图谱'))}
    <section class="panel info-panel project-watch"><h2>项目关注条件</h2><form id="watch-form" class="watch-form">
      ${select('watch-model','关注型号',[['','任意型号'], ...products.map(model => [model.id,`${esc(model.name)} · ${esc(model.variant)}`])],'')}
      ${workInput('watch-bands','关注频段组合','频段组合，如 PCS + AWS')}${workInput('watch-channels','关注收发配置','收发配置，如 4T8R')}
      ${select('watch-stage','关注事件类型',[['','任意事件'], ...Object.entries(stages).map(([id,[label]]) => [id,label])],'')}
      <button class="button primary" type="submit">添加关注条件</button></form>
      <div class="watch-rules">${state.watch.map((rule,index) => {
        const parts = [product(rule.modelId)?.name,rule.bands,rule.channels,Object.hasOwn(stages,rule.stage) ? stages[rule.stage][0] : ''].filter(Boolean);
        return `<div class="watch-rule"><span>${esc(parts.join(' · '))}</span><button class="button small" type="button" data-remove-watch="${index}" aria-label="移除 ${esc(parts.join(' · '))}">${icon('close')}移除</button></div>`;
      }).join('')}</div></section>
    <h2 class="detail-title">关注动态</h2>${scopeButtons('watchScope',state.watchScope)}<div id="watch-events"></div>
    ${records.length ? `<h2 class="detail-title">已关注厂商</h2><div class="company-grid">${records.map(companyCard).join('')}</div>` : ''}`;
  renderWatchEvents();
}

function renderWatchEvents() {
  const container = document.querySelector('#watch-events');
  if (!container) return;
  const related = eventRecords.filter(event => inEquipmentView(state.watchScope,event.equipment) &&
    (state.following.includes(event.company) || state.watch.some(rule => matchesWatch(event,rule))));
  container.innerHTML = related.length ? related.map(event => eventCard(event)).join('') : empty('暂无关注动态','匹配项目条件或已关注厂商的动态会在此显示。');
}

function searchGroups(query) {
  return [
    ['公司',companies.filter(org => matchesQuery(org,query)).map(org => [org.name,org.en,`company/${org.id}`])],
    ['产品',products.filter(model => matchesQuery({...model,manufacturer: companyName(model.company)},query)).map(model => [model.name,model.variant,`product/${model.id}`])],
    ['事件',eventRecords.filter(event => matchesQuery({...event,manufacturer: companyName(event.company), eventType: stages[event.stage][0]},query)).map(event => [
      event.title, formatDate(event.date) + (event.sourceName ? ' · 官网线索' : ' · 人工核对'), eventPath(event),
    ])],
  ];
}

function searchItems(groups, max = Infinity) {
  return groups.map(([label,items]) => items.length ? `<section><h2>${label} <small>${items.length}</small></h2>${items.slice(0,max).map(([title,description,path]) => `<a href="#${esc(path)}"><strong>${esc(title)}</strong><span>${esc(description)}</span></a>`).join('')}</section>` : '').join('');
}

function updateSearch() {
  const dropdown = document.querySelector('#search-results');
  const query = state.query.trim();
  dropdown.hidden = !query;
  if (query) dropdown.innerHTML = searchItems(searchGroups(query),3) || '<p>没有匹配结果</p>';
}

function notFound() {
  main.innerHTML = `${heading('找不到这条记录','可以返回行业雷达或重新搜索。',navLink('radar','返回行业雷达','button primary'))}`;
}

function renderPage() {
  switch (state.page) {
    case 'companies': main.innerHTML = `${heading('公司图谱','查看厂商产品组合、公开动作和已收录设备。')}<div class="company-grid">${companies.map(companyCard).join('')}</div>`; break;
    case 'company': companyPage(company(state.id)); break;
    case 'products': productPage(); break;
    case 'product': productDetail(product(state.id)); break;
    case 'compare': comparisonPage(); break;
    case 'event': {
      const event = byId(eventRecords,state.id);
      if (!event) { notFound(); break; }
      main.innerHTML = `<div class="breadcrumb">${navLink('radar','行业雷达','text-link')}<span>/</span>事件详情</div><div class="article-view">${eventCard(event,true)}</div>`;
      break;
    }
    case 'coverage': coveragePage(); break;
    case 'trends': trendsPage(); break;
    case 'following': followingPage(); break;
    case 'search': main.innerHTML = `${heading('搜索结果',`关键词「${esc(state.id)}」`)}<div class="panel search-page">${searchItems(searchGroups(state.id)) || empty('没有匹配结果','试试 RRU5513w、4890HP 或 B2+B66。')}</div>`; break;
    default: radarPage();
  }
}

let toastTimer;
function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

function exportCsv() {
  const records = selectedModels();
  const quote = value => `"${String(value ?? '').replaceAll('"','""')}"`;
  const lines = [ ['规格',...records.map(model => `${model.name} ${model.variant}`),'对比状态'],
    ...compareRows(records,fields,state.compareMode).map(row => [row.label,...row.cells.map(cell => cell ? [cell.value,cell.basis,evidenceUrl(cell.source,cell.page)].filter(Boolean).join(' | ') : '待补证据'),row.status]) ];
  const url = URL.createObjectURL(new Blob(['\uFEFF',lines.map(line => line.map(quote).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'}));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'RRU-Radar-型号对比.csv';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

document.addEventListener('click', async event => {
  const routeLink = event.target.closest('a[href^="#"]:not(.skip)');
  if (routeLink && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    document.querySelector('#search-results').hidden = true;
    const destination = routeLink.getAttribute('href');
    if (state.menu && (destination === location.hash || (!location.hash && destination === '#radar'))) {
      state.menu = false;
      sidebar.classList.remove('open');
      document.querySelector('[data-menu]').setAttribute('aria-expanded','false');
      main.focus({preventScroll:true});
    }
  }
  const menu = event.target.closest('[data-menu]');
  if (menu) {
    state.menu = !state.menu;
    sidebar.classList.toggle('open',state.menu);
    menu.setAttribute('aria-expanded',state.menu);
  }
  if (!event.target.closest('.search-box')) document.querySelector('#search-results').hidden = true;
  const scope = event.target.closest('[data-scope-target]');
  if (scope) {
    const {scopeTarget,scope:view} = scope.dataset;
    state[scopeTarget] = view;
    for (const button of document.querySelectorAll(`[data-scope-target="${scopeTarget}"]`)) button.setAttribute('aria-pressed',button === scope);
    if (scopeTarget === 'eventScope') renderEvents();
    if (scopeTarget === 'productScope') renderProducts();
    if (scopeTarget === 'watchScope') renderWatchEvents();
  }
  const stage = event.target.closest('[data-stage]');
  if (stage) {
    state.stage = stage.dataset.stage;
    for (const button of document.querySelectorAll('[data-stage]')) button.setAttribute('aria-pressed',button === stage);
    renderEvents();
  }
  if (event.target.closest('[data-clear-products]')) {
    state.productQuery = state.productBands = state.productChannels = state.companyFilter = '';
    state.productPeriod = 'recent';
    if (state.id === 'pcs-aws') history.replaceState(null,'','#products');
    productPage();
    document.querySelector('#product-query').focus();
  }
  const follow = event.target.closest('[data-follow]');
  if (follow) {
    const id = follow.dataset.follow;
    state.following = state.following.includes(id) ? state.following.filter(item => item !== id) : [...state.following,id];
    saveList('following',state.following);
    renderPage();
    document.querySelector(`[data-follow="${id}"]`)?.focus();
    toast(state.following.includes(id) ? '已加入我的关注' : '已取消关注');
  }
  const watch = event.target.closest('[data-watch-model]');
  if (watch) {
    const rule = {...watchBlank,modelId:watch.dataset.watchModel};
    if (watch.getAttribute('aria-pressed') === 'true') {
      state.watch = state.watch.filter(item => watchIdentity(item) !== watchIdentity(rule));
      saveList('project-watch',state.watch);
      toast('已取消型号关注');
    } else addWatch(rule);
    watch.outerHTML = watchModelButton(rule.modelId);
    document.querySelector('[data-watch-model]').focus({preventScroll:true});
  }
  const removeWatch = event.target.closest('[data-remove-watch]');
  if (removeWatch) {
    state.watch = state.watch.filter((_,index) => index !== Number(removeWatch.dataset.removeWatch));
    saveList('project-watch',state.watch);
    followingPage();
    document.querySelector('#watch-model').focus({preventScroll:true});
  }
  const compare = event.target.closest('[data-compare]');
  if (compare) {
    const id = compare.dataset.compare;
    const {ids,limit} = toggleSelection(state.selected,id);
    if (limit) { toast('最多同时对比 4 个型号'); return; }
    state.selected = personalSelection = ids;
    saveList('compare',ids);
    if (state.page === 'compare' && state.id) history.replaceState(null,'','#compare');
    renderShell();
    renderPage();
    (document.querySelector(`[data-compare="${id}"]`) ?? document.querySelector('.compare-chips button') ?? main).focus({preventScroll:true});
    toast(ids.includes(id) ? '已加入型号对比' : '已移出型号对比');
  }
  const compareMode = event.target.closest('[data-compare-mode]');
  if (compareMode) {
    state.compareMode = compareMode.dataset.compareMode;
    comparisonPage();
    document.querySelector(`[data-compare-mode="${state.compareMode}"]`).focus({preventScroll:true});
  }
  if (event.target.closest('[data-export]')) exportCsv();
  if (event.target.closest('[data-live-refresh]')) await refreshOfficialEvents();
  if (event.target.closest('[data-copy]')) {
    const shareUrl = `${location.href.split('#')[0]}#compare/${state.selected.join('/')}`;
    try { await navigator.clipboard.writeText(shareUrl); toast('对比链接已复制'); }
    catch { window.prompt('复制此对比链接',shareUrl); }
  }
});

document.addEventListener('change', event => {
  const {id,value} = event.target;
  const eventFilters = {'event-days':'days','event-company':'eventCompany','event-region':'region'};
  if (Object.hasOwn(eventFilters,id)) { state[eventFilters[id]] = id === 'event-days' ? Number(value) : value; renderEvents(); }
  const productSelects = { 'product-company': 'companyFilter', 'product-period': 'productPeriod' };
  if (Object.hasOwn(productSelects,id)) {
    state[productSelects[id]] = value;
    renderProducts();
  }
});

document.addEventListener('input', event => {
  const {id,value} = event.target;
  if (id === 'global-search') { state.query = value; updateSearch(); }
  if (id === 'event-bands') { state.eventBands = value; renderEvents(); }
  const productFilters = {'product-query':'productQuery','product-bands':'productBands','product-channels':'productChannels'};
  if (Object.hasOwn(productFilters,id)) { state[productFilters[id]] = value; renderProducts(); }
});
document.addEventListener('focusin', event => { if (event.target.id === 'global-search') updateSearch(); });
document.addEventListener('submit', event => {
  if (event.target.id === 'watch-form') {
    event.preventDefault();
    const read = id => event.target.querySelector(`#watch-${id}`).value;
    if (addWatch({modelId:read('model'),bands:read('bands'),channels:read('channels'),stage:read('stage')})) {
      followingPage();
      document.querySelector('#watch-model').focus({preventScroll:true});
    }
    return;
  }
  if (event.target.id !== 'global-form') return;
  event.preventDefault();
  if (state.query.trim()) location.hash = `search/${encodeURIComponent(state.query.trim())}`;
  document.querySelector('#search-results').hidden = true;
});
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.target.matches('input,select,textarea,[contenteditable]')) {
    event.preventDefault();
    document.querySelector('#global-search').focus();
  }
  if (event.key === 'Escape') {
    document.querySelector('#search-results').hidden = true;
    if (state.menu) document.querySelector('[data-menu]').click();
  }
});
document.querySelector('.skip').addEventListener('click', event => { event.preventDefault(); main.focus(); });
window.addEventListener('hashchange',() => {
  const typing = document.activeElement.id === 'global-search';
  readRoute();
  if (!typing || state.page === 'search') main.focus({preventScroll:true});
});
document.addEventListener('visibilitychange',() => {
  if (document.visibilityState === 'visible') void loadLiveEvents();
});
window.addEventListener('online',() => { void loadLiveEvents(); });
window.addEventListener('offline',updateLiveStatus);
restoreOfficialData();
readRoute();
void loadLiveEvents();
