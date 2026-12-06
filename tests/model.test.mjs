import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareRows, enrichEvent, equipmentScope, filterEvents, matchesBandCombination,
  matchesChannels, matchesQuery, matchesWatch, toggleSelection,
} from '../dist/assets/model.mjs';

test('finds a multi-band product regardless of band order or a regulatory ID with separators', () => {
  const product = { company: 'Ericsson', name: 'Radio 4890HP', bands: ['B2', 'B25', 'B66'], aliases: ['TA8AKRC161983-3'] };
  assert.equal(matchesQuery(product, 'B66+B2'), true);
  assert.equal(matchesQuery(product, 'PCS/AWS'), true);
  assert.equal(matchesQuery(product, 'Ericsson PCS/AWS'), true);
  assert.equal(matchesQuery(product, 'Ericsson B2 / B66'), true);
  assert.equal(matchesQuery(product, 'Huawei PCS/AWS'), false);
  assert.equal(matchesQuery(product, 'ta8-akrc1619833'), true);
  assert.equal(matchesQuery(product, 'B2+B8'), false);
});

test('finds the regulatory number and value shown in a nested product specification', () => {
  const product = { name: 'RRU5513w', specs: { cert: { value: 'ATT LP 738/2024' }, power: { value: '4×100 W' } } };
  assert.equal(matchesQuery(product, 'ATTLP738/2024'), true);
  assert.equal(matchesQuery(product, '4×100 W'), true);
});

test('filters by company, stage and rolling snapshot dates and sorts newest first', () => {
  const event = (id, date, company, stage) => ({ id, date, company, stage });
  const events = [event('prior', '2026-10-23', 'a', 'launch'), event('wrong-company', '2026-11-21', 'b', 'launch'), event('current', '2026-11-22', 'a', 'launch'), event('different-stage', '2026-11-22', 'a', 'cert'), event('old', '2026-10-22', 'a', 'launch')];
  assert.deepEqual(filterEvents(events, { company: 'a', stage: 'launch', days: 30, snapshot: '2026-11-22' }).map(item => item.id), ['current', 'prior']);
});

test('flags power with distinct reported conditions and omits identical rows on demand', () => {
  const models = [
    { kind: 'RRU', specs: { power: { value: '4×100 W', basis: '每频段最大' }, weight: { value: '30 kg', basis: '整机' } } },
    { kind: 'RRU', specs: { power: { value: '8×60 W', basis: '整机额定' }, weight: { value: '30 kg', basis: '整机' } } },
  ];
  const fields = [{ id: 'weight', label: '重量' }, { id: 'power', label: '射频输出功率' }];
  assert.deepEqual(compareRows(models, fields, true).map(({ id, status }) => [id, status]), [['power', '口径不同']]);
});

test('keeps the current comparison selection unchanged at four models and lets users remove one', () => {
  const selected = ['a', 'b', 'c', 'd'];
  assert.deepEqual(toggleSelection(selected, 'e'), { ids: selected, limit: true });
  assert.deepEqual(toggleSelection(selected, 'b'), { ids: ['a', 'c', 'd'], limit: false });
});

test('classifies an explicit equipment scope before falling back to the product kind', () => {
  assert.equal(equipmentScope({ kind: '宏站 RRU' }), 'remote');
  assert.equal(equipmentScope({ kind: 'AAU / Massive MIMO' }), 'aas');
  assert.equal(equipmentScope({ kind: 'Massive MIMO' }), 'aas');
  assert.equal(equipmentScope({ kind: '宏站 RRU', equipment: 'unknown' }), 'unknown');
  assert.equal(equipmentScope({ kind: 'FDD / Open RAN' }), 'unknown');
});

test('enriches events with explicitly linked models and strong same-vendor names', () => {
  const products = [
    { id: '4890hp', company: 'ericsson', name: 'Radio 4890HP', kind: '宏站 RRU', bands: ['B2', 'n2'], specs: { channels: { value: '每频段 4T8R' } } },
    { id: '4464', company: 'ericsson', name: 'Radio 4464', kind: '宏站 RRU', specs: { channels: { value: '4T4R' } } },
    { id: '4488', company: 'ericsson', name: 'Radio 4488', kind: '宏站 RRU' },
    { id: '4438', company: 'ericsson', name: 'Radio 4438', kind: '宏站 RRU' },
    { id: 'radio44', company: 'ericsson', name: 'Radio 44', kind: '宏站 RRU' },
    { id: '5513w', company: 'huawei', name: 'RRU5513w', kind: '宏站 RRU' },
  ];
  const entry = { id: 'launch', company: 'ericsson', stage: 'launch', model: '4890hp', also: ['4464'], title: 'Ericsson Radio 4488发布', summary: '对照 RRU5513w、年份 4438 和扩展型号 Radio 4438X，另有证据 n66、4T/4R。' };
  const { configurations, ...event } = enrichEvent(entry, products);
  assert.deepEqual(event, {
    ...entry, equipment: 'remote', models: ['4890hp', '4464', '4488'], bands: ['B2', 'N2', 'N66'], channels: ['4T8R', '4T4R']
  });
  assert.ok(configurations.some(config => config.modelId === '4890hp' && config.bands.includes('N2')));
  const variant = { id: 'r8894e', company: 'zte', name: 'R8894E M1821', scope: '具体变体', kind: '宏站 RRU' };
  assert.deepEqual(enrichEvent({ company: 'zte', title: 'ZTE presents R8894E M1821' }, [variant]).models, ['r8894e']);
  assert.deepEqual(enrichEvent({ company: 'zte', title: 'ZTE presents R8894E' }, [variant]).models, []);
  assert.deepEqual(enrichEvent({ company: 'zte', title: 'ZTE presents R8894E M7280' }, [variant]).models, []);
});

test('requires explicit radio hardware language when an event has no linked model', () => {
  const examples = [
    [{ title: 'New Remote Radio Heads' }, 'remote'],
    [{ title: '发布远端射频头' }, 'remote'],
    [{ title: '厂商发布宏站 RRU' }, 'remote'],
    [{ title: 'Active Antenna System launch' }, 'aas'],
    [{ title: '天线集成射频设备' }, 'aas'],
    [{ title: 'AI-RAN and Open RAN FDD TDD Massive MIMO' }, 'unknown'],
    [{ title: 'Radio system includes RRU and AAU' }, 'unknown'],
    [{ title: 'Remote Radio and AAU', equipment: 'aas' }, 'aas'],
  ];
  for (const [event, scope] of examples) assert.equal(enrichEvent(event, []).equipment, scope, event.title);
});

test('matches PCS and AWS frequency families and exact band numbers', () => {
  const radio = { bands: ['B2', 'n66'] };
  assert.equal(matchesBandCombination(radio, 'PCS + AWS'), true);
  assert.equal(matchesBandCombination(radio, 'N66/B2'), true);
  assert.equal(matchesBandCombination(radio, 'B2+B66'), false);
  assert.equal(matchesBandCombination({ bands: ['B25', 'B66'] }, 'B2'), false);
  assert.equal(matchesBandCombination({ bands: ['N25', 'B4'] }, 'AWS/PCS'), true);
  assert.equal(matchesBandCombination({ bands: ['B2'] }, 'PCS/AWS'), false);
});

test('normalizes channel notation and compares the complete transmit and receive counts', () => {
  assert.equal(matchesChannels({ specs: { channels: { value: '每频段 4T / 4R' } } }, '4t4r'), true);
  assert.equal(matchesChannels({ channels: ['4T4R'] }, '4T/4R'), true);
  assert.equal(matchesChannels({ channels: ['64T64R', '4T8R'] }, '4T4R'), false);
});

test('searches remote radio aliases by verified equipment scope', () => {
  const remote = { name: 'Radio 4471', kind: '宏站 RRU' };
  const aas = { name: 'AIR 3266', kind: 'AAU / Massive MIMO', related: ['RRU', 'Remote Radio', '射频拉远'] };
  for (const alias of ['Remote Radio', 'RRU', 'RRH', '射频拉远']) {
    assert.equal(matchesQuery(remote, `4471 ${alias}`), true, alias);
    assert.equal(matchesQuery(aas, alias), false, alias);
  }
});

test('requires every configured watch criterion and leaves an empty rule inactive', () => {
  const products = [
    { id: '4890hp', bands: ['B2', 'B66'] },
    { id: '4464', bands: ['N2', 'B66'], channels: ['4T4R'] },
  ];
  const event = enrichEvent({ model: '4890hp', also: ['4464'], stage: 'launch' }, products);
  const rule = { modelId: '4464', bands: 'PCS/AWS', channels: '4T/4R', stage: 'launch' };
  assert.equal(matchesWatch(event, rule), true);
  assert.equal(matchesWatch(event, { ...rule, modelId: '446' }), false);
  assert.equal(matchesWatch(event, { ...rule, bands: 'B2' }), false);
  assert.equal(matchesWatch(event, { ...rule, channels: '4T8R' }), false);
  assert.equal(matchesWatch(event, { ...rule, stage: 'deploy' }), false);
  assert.equal(matchesWatch(event, { modelId: '', bands: ' ', channels: '', stage: '' }), false);
});

test('keeps unrelated model capabilities separate while preserving display labels', () => {
  const products = [
    { id: 'one', company: 'ericsson', name: 'Radio 1000', bands: ['B2'], channels: ['4T4R'] },
    { id: 'two', company: 'ericsson', name: 'Radio 2000', bands: ['B66'], channels: ['8T8R'] },
  ];
  const event = enrichEvent({
    id: 'launch', company: 'ericsson', date: '2026-11-22', stage: 'launch',
    title: 'Radio 1000 和 Radio 2000 发布', summary: 'Radio 1000 支持 B2，Radio 2000 支持 B66。',
  }, products);
  assert.deepEqual(event.bands, ['B2', 'B66']);
  assert.deepEqual(event.channels, ['4T4R', '8T8R']);
  assert.equal(matchesBandCombination(event, 'PCS/AWS'), false);
  assert.equal(matchesQuery(event, 'PCS/AWS'), false);
  assert.equal(matchesQuery(event, 'ericsson PCS/AWS'), false);
  assert.equal(matchesQuery(event, 'B2+B66'), false);
  assert.equal(matchesWatch(event, { modelId: 'one', bands: 'B66' }), false);
  assert.equal(matchesWatch(event, { modelId: 'one', channels: '8T8R' }), false);
  assert.equal(matchesWatch(event, { modelId: 'one', bands: 'B2', channels: '4T4R' }), true);
  assert.equal(matchesWatch(event, { bands: 'B2', channels: '8T8R' }), false);
  assert.deepEqual(filterEvents([event], { bands: 'B2', channels: '8T8R' }), []);
});

test('preserves explicit body combinations without assigning unnamed hardware to a watched model', () => {
  const radio = { id: 'one', company: 'ericsson', name: 'Radio 1000', bands: ['B2'] };
  const article = { id: 'official-news', company: 'ericsson', title: 'Ericsson launches Radio 1000' };
  const otherRadio = enrichEvent({ ...article, summary: '另一款 8T8R 设备支持 B2/B66。' }, [radio]);
  const twoRadios = enrichEvent({ ...article, summary: 'Radio 1000 launches and another radio supports B2/B66 at 8T8R.' }, [radio]);
  const namedRadio = enrichEvent({ ...article, summary: 'Radio 1000 的 8T8R 版本支持 B2/B66。' }, [radio]);
  const rule = { modelId: 'one', bands: 'PCS/AWS', channels: '8T8R' };
  assert.equal(matchesBandCombination(otherRadio, 'PCS/AWS'), true);
  assert.equal(matchesWatch(otherRadio, { bands: 'PCS/AWS', channels: '8T8R' }), true);
  assert.equal(matchesWatch(otherRadio, rule), false);
  assert.equal(matchesWatch(twoRadios, rule), false);
  assert.equal(matchesWatch(namedRadio, rule), true);
});

test('does not assign an accompanying configuration to the one product named in a test announcement', () => {
  const radio = { id: '64', company: 'samsung', name: 'C-Band 64T64R', channels: ['64T64R'] };
  const event = enrichEvent({
    company: 'samsung', model: '64', summary: '测试涉及 Cat-A 4T4R 和 Cat-B C-Band 64T64R 等射频设备。',
  }, [radio]);
  assert.equal(matchesChannels(event, '4T4R'), true);
  assert.equal(matchesWatch(event, { modelId: '64', channels: '4T4R' }), false);
  assert.equal(matchesWatch(event, { modelId: '64', channels: '64T64R' }), true);
});

test('keeps independent configurations within an unlinked article distinct', () => {
  const event = enrichEvent({ summary: '设备 A 支持 B2，设备 B 支持 B66。' }, []);
  assert.deepEqual(event.bands, ['B2', 'B66']);
  assert.equal(matchesBandCombination(event, 'B2'), true);
  assert.equal(matchesBandCombination(event, 'B2+B66'), false);
});

test('keeps bands and channels separate when one clause names different models', () => {
  const company = 'ericsson';
  const products = [
    { id: 'one', company, name: 'Radio 1000' },
    { id: 'two', company, name: 'Radio 2000' },
  ];
  const event = enrichEvent({ company, summary: 'Radio 1000 supports B2 and Radio 2000 uses 8T8R.' }, products);
  assert.equal(matchesWatch(event, { bands: 'B2' }), true);
  assert.equal(matchesWatch(event, { channels: '8T8R' }), true);
  assert.equal(matchesWatch(event, { bands: 'B2', channels: '8T8R' }), false);
});

test('uses event-scoped authorization bands instead of the broader product-band list', () => {
  const radio = { id: '4890hp', company: 'ericsson', name: 'Radio 4890HP', bands: ['B2', 'B25', 'B66'] };
  const event = enrichEvent({
    company: radio.company, model: radio.id, stage: 'cert', bandScope: 'event', bands: ['B2', 'B4'],
    title: 'Radio 4890HP authorized for WCDMA', summary: 'Certification applies to B2 and B4. The full product also supports B66.',
  }, [radio]);
  assert.deepEqual(event.bands, ['B2', 'B4']);
  assert.equal(matchesQuery(event, 'Radio 4890HP'), true);
  assert.equal(matchesWatch(event, { modelId: radio.id, stage: 'cert' }), true);
  assert.equal(matchesBandCombination(event, 'B2+B4'), true);
  assert.equal(matchesBandCombination(event, 'B66'), false);
  assert.equal(matchesWatch(event, { modelId: radio.id, bands: 'B2+B4' }), true);
  assert.equal(matchesWatch(event, { modelId: radio.id, bands: 'B66' }), false);
});

test('filters enriched events by equipment, band combinations and channels', () => {
  const common = { date: '2026-11-22', stage: 'test', bands: ['B2', 'B66'], channels: ['4T4R'] };
  const events = [
    { ...common, id: 'pass', equipment: 'remote' },
    { ...common, id: 'aas', equipment: 'aas' },
    { ...common, id: 'other-bands', equipment: 'remote', bands: ['B2'] },
    { ...common, id: 'other-channels', equipment: 'remote', channels: ['64T64R'] },
  ];
  assert.deepEqual(filterEvents(events, { equipment: 'remote', bands: 'PCS/AWS', channels: '4T/4R' }).map(({ id }) => id), ['pass']);
});

test('separates established differences from missing comparison evidence', () => {
  const fields = ['power', 'weight', 'size', 'channels', 'mode'].map(id => ({ id }));
  const models = [
    { specs: { power: { value: '60 W' }, weight: { value: '30 kg' }, channels: { value: '4T4R', basis: '每频段' } } },
    { specs: { power: { value: '80 W' }, size: { value: '35 cm' }, channels: { value: '4T4R', basis: '整机' } } },
  ];
  const ids = rows => rows.map(({ id }) => id);
  assert.deepEqual(ids(compareRows(models, fields)), ['power', 'weight', 'size', 'channels', 'mode']);
  assert.deepEqual(ids(compareRows(models, fields, true)), ['power', 'channels']);
  assert.deepEqual(ids(compareRows(models, fields, 'differences')), ['power', 'channels']);
  assert.deepEqual(ids(compareRows(models, fields, 'missing')), ['weight', 'size', 'mode']);
  assert.equal(compareRows([], fields, 'missing').every(row => row.status === '待补证据'), true);
  assert.deepEqual(ids(compareRows([], fields, 'missing')), ['power', 'weight', 'size', 'channels', 'mode']);
});

test('shows a partially documented row in both filters when known devices differ', () => {
  const fields = [{ id: 'power' }, { id: 'channels' }, { id: 'mode' }];
  const models = [
    { specs: { power: { value: '60 W' }, channels: { value: '4T4R', basis: '每频段' }, mode: { value: 'FDD' } } },
    { specs: { power: { value: '80 W' }, channels: { value: '4T4R', basis: '整机' }, mode: { value: 'FDD' } } },
    { specs: {} },
  ];
  const details = rows => rows.map(({ id, status, missing }) => [id, status, missing]);
  assert.deepEqual(details(compareRows(models, fields, 'differences')), [
    ['power', '有差异', true], ['channels', '口径不同', true],
  ]);
  assert.deepEqual(details(compareRows(models, fields, 'missing')), [
    ['power', '有差异', true], ['channels', '口径不同', true], ['mode', '待补证据', true],
  ]);
});

test('matches only bands documented together for a hardware version', () => {
  const model = {
    id: 'example', company: 'huawei', name: 'RRU1234', kind: 'RRU',
    bands: ['B1', 'B3', 'B8', 'B28'],
    bandOptions: [['B1', 'B3'], ['B8', 'B28'], ['AWS', 'PCS']],
  };
  const event = enrichEvent({ company: 'huawei', title: 'RRU1234 launch' }, [model]);
  for (const record of [model, event]) {
    assert.equal(matchesBandCombination(record, 'B3+B1'), true);
    assert.equal(matchesBandCombination(record, 'PCS+AWS'), true);
    assert.equal(matchesBandCombination(record, 'B1+B28'), false);
  }
});
