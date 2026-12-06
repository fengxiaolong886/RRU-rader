const key = value => String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const remoteEvidence = /\b(?:RRUs?|RRHs?|remote[-\s]+(?:radio(?:[-\s]+(?:heads?|units?))?|RUs?))\b|(?:远端|拉远)射频|射频拉远/iu;
const aasEvidence = /\b(?:AAUs?|AAS|active[-\s]+antenna(?:[-\s]+(?:units?|systems?))?|antenna[-\s]+integrated)\b|有源天线|天线集成|集成(?:式)?天线/iu;
const alternateRadio = /\b(?:another|a separate|a different|other)\s+(?:radios?|units?|models?|devices?|configurations?)\b|另一[款种台]|其他(?:型号|设备|配置)|另有/iu;
const remoteTerms = new Set(['remoteradio', 'rru', 'rrh', '射频拉远', '远端射频', '远端射频头']);
const bandFamilies = new Map([
  ['PCS', ['B2', 'B25', 'N2', 'N25']],
  ['AWS', ['B4', 'B66', 'N4', 'N66']],
]);

function explicitScope(value) {
  const scope = key(value);
  return ['remote', 'aas', 'unknown'].includes(scope) ? scope : undefined;
}

function detectedScope(text, isProductKind = false) {
  const remote = remoteEvidence.test(text);
  const aas = aasEvidence.test(text) || (isProductKind && /\bmassive[-\s]+mimo\b/iu.test(text));
  if (remote === aas) return 'unknown';
  return remote ? 'remote' : 'aas';
}

export function equipmentScope(product) {
  return explicitScope(product.equipment) ?? detectedScope(product.kind ?? '', true);
}

function eventText(event) {
  return [event.title, event.summary, event.description, event.content, event.body].filter(Boolean).join('\n');
}

function containsModelName(text, product) {
  const words = product.name?.match(/[a-z0-9]+/giu) ?? [];
  const compact = words.join('');
  if (compact.length < 5 || /^\d+$/u.test(compact)) return false;

  const names = [words.join('[-\\s]*')];
  const first = words[0];
  if (product.scope !== '具体变体' && words.length > 1 && /^(?=[a-z0-9]{5,}$)(?=.*[a-z])(?=.*\d)/iu.test(first)) names.push(first);
  return names.some(name => new RegExp(`\\b${name}\\b`, 'iu').test(text));
}

function extractBands(...values) {
  return [...new Set(values.flat().filter(Boolean).flatMap(value =>
    [...String(value).matchAll(/\b[BN]\d+\b/giu)].map(([band]) => band.toUpperCase())
  ))];
}

function extractChannels(...values) {
  return [...new Set(values.flat().filter(Boolean).flatMap(value =>
    [...String(value).matchAll(/\b\d+\s*T(?:\s*\/?\s*\d+\s*R|RX)\b/giu)]
      .map(([channels]) => key(channels).toUpperCase())
  ))];
}

function bandNumbers(record) {
  if (record.bandScope === 'event') return extractBands(record.bands);
  return extractBands(record.bands, record.specs?.bands?.value, eventText(record));
}

function documentedBandOptions(record) {
  return record.bandOptions ?? [bandNumbers(record)];
}

function channelCounts(record) {
  return extractChannels(record.channels, record.specs?.channels?.value, eventText(record));
}

function eventModelIds(event) {
  return event.models ?? [event.model, ...(event.also ?? [])].filter(Boolean);
}

function textConfigurations(text, linked) {
  const clauses = text.split(/[\n。！？；;!?，,、]|\.(?=\s|$)|\s+(?:while|whereas)\s+/iu);
  return clauses.flatMap(clause => {
    const groups = [...clause.matchAll(/\b[BN]\d+\b(?:\s*(?:[+/＋／]|\band\b|与|和)\s*(?:(?:PCS|AWS)\s+)?\b[BN]\d+\b)*/giu)]
      .map(([group]) => extractBands(group));
    const channels = extractChannels(clause);
    if (!groups.length && !channels.length) return [];

    const named = linked.filter(product => containsModelName(clause, product));
    const modelId = named.length === 1 && !alternateRadio.test(clause) ? named[0].id : null;
    if (named.length < 2 && groups.length <= 1 && channels.length <= 1) {
      return [{ modelId, bands: groups[0] ?? [], channels }];
    }
    return [
      ...groups.map(bands => ({ modelId: null, bands, channels: [] })),
      ...channels.map(channel => ({ modelId: null, bands: [], channels: [channel] })),
    ];
  });
}

export function enrichEvent(event, products) {
  const text = eventText(event);
  const explicitModels = eventModelIds(event);
  const namedModels = products.filter(product => product.company === event.company && event.company && containsModelName(text, product));
  const modelIds = [...new Set([...explicitModels, ...namedModels.map(product => product.id)])];
  const linked = modelIds.map(id => products.find(product => product.id === id)).filter(Boolean);
  const scopes = [...new Set(linked.map(equipmentScope).filter(scope => scope !== 'unknown'))];
  const equipment = linked.length
    ? scopes.length === 1 ? scopes[0] : 'unknown'
    : explicitScope(event.equipment) ?? detectedScope(text);
  const scopedBands = event.bandScope === 'event' ? bandNumbers(event) : null;
  const modelConfigurations = linked.flatMap(product => {
    const options = scopedBands && linked.length === 1 ? [scopedBands] : documentedBandOptions(product);
    return options.map(bands => ({
      modelId: product.id,
      bands: bands.filter(band => !scopedBands || scopedBands.includes(band)),
      channels: channelCounts(product),
    }));
  });
  const bodyConfigurations = textConfigurations(text, linked);
  if (bodyConfigurations.length === 1 && linked.length === 1 && explicitModels.length === 1 &&
      event.model === linked[0].id && !alternateRadio.test(text)) {
    const [body] = bodyConfigurations;
    body.modelId ??= event.model;
  }
  const configurations = [...modelConfigurations, ...bodyConfigurations.map(config => ({
    ...config, bands: config.bands.filter(band => !scopedBands || scopedBands.includes(band)),
  }))];
  if (scopedBands?.length && linked.length !== 1) configurations.push({ modelId: null, bands: scopedBands, channels: [] });
  return {
    ...event,
    equipment,
    models: linked.map(product => product.id),
    bands: scopedBands ?? [...new Set([...modelConfigurations.flatMap(config => config.bands), ...bandNumbers(event)])],
    channels: [...new Set([...modelConfigurations.flatMap(config => config.channels), ...channelCounts(event)])],
    configurations,
  };
}

function bandQueryParts(query) {
  return query.toUpperCase().split(/[\s+＋/,，／]+/u).filter(Boolean);
}

function matchesConfigurations(record, bands, channels, modelId = '') {
  bands = bands.trim();
  channels = channels.trim();
  if (!bands && !channels) return true;

  const parts = bandQueryParts(bands);
  if (bands && !parts.length) return false;

  const requestedChannels = key(channels).toUpperCase();
  const models = eventModelIds(record);
  const configurations = record.configurations ?? (models.length > 1 ? [] : documentedBandOptions(record).map(option => ({
    modelId: models[0], bands: option, channels: channelCounts(record),
  })));
  return configurations.some(config =>
    (!modelId || config.modelId === modelId) &&
    parts.every(part => config.bands.includes(part) ||
      bandFamilies.get(part)?.some(band => config.bands.includes(band))) &&
    (!channels || config.channels.includes(requestedChannels))
  );
}

export function matchesBandCombination(record, query = '') {
  return matchesConfigurations(record, query, '');
}

export function matchesChannels(record, query = '') {
  return matchesConfigurations(record, '', query);
}

export function matchesWatch(event, rule) {
  const [modelId, bands, channels, stage] = [rule.modelId, rule.bands, rule.channels, rule.stage]
    .map(value => String(value ?? '').trim());
  return Boolean(modelId || bands || channels || stage) &&
    (!modelId || eventModelIds(event).includes(modelId)) &&
    matchesConfigurations(event, bands, channels, modelId) &&
    (!stage || event.stage === stage);
}

function searchableValues(value) {
  if (value && typeof value === 'object') return Object.values(value).flatMap(searchableValues);
  return [key(value)];
}

export function matchesQuery(record, query) {
  const parts = bandQueryParts(query);
  if (parts.length && parts.every(part => bandFamilies.has(part) || /^[BN]\d+$/u.test(part))) {
    return matchesBandCombination(record, query);
  }
  const bandTerms = [];
  const text = query.replace(/\b(?:[BN]\d+|PCS|AWS)\b(?:\s*[+＋/／]\s*\b(?:[BN]\d+|PCS|AWS)\b)+/giu, combination => {
    bandTerms.push(...bandQueryParts(combination));
    return ' ';
  });
  const terms = text.trim().replace(/\bremote[-\s]+radio(?:[-\s]+(?:heads?|units?))?\b/giu, 'remoteradio')
    .split(/[\s+＋,，]+/u).map(key).filter(Boolean);
  const exactBand = /^[bn]\d+$/u;
  bandTerms.push(...terms.filter(term => exactBand.test(term)));
  if (!matchesBandCombination(record, bandTerms.join('+'))) return false;
  const values = searchableValues(record);
  return terms.every(term => {
    if (remoteTerms.has(term) && (record.kind || record.equipment)) {
      return equipmentScope(record) === 'remote';
    }
    if (exactBand.test(term)) return true;
    return values.some(value => value.includes(term));
  });
}

export function filterEvents(events, { company = '', stage = '', days = 0, snapshot, query = '', region = '', equipment = '', bands = '', channels = '' } = {}) {
  const earliest = days ? Date.parse(snapshot) - days * 86400000 : -Infinity;
  return events.filter(event =>
    (!company || event.company === company) && (!stage || event.stage === stage) &&
    (!region || event.region === region) && Date.parse(event.date) >= earliest &&
    (!equipment || equipmentScope(event) === equipment) &&
    matchesConfigurations(event, bands, channels) &&
    matchesQuery(event, query)
  ).sort((a, b) => b.date.localeCompare(a.date));
}

export function compareRows(models, fields, mode) {
  return fields.map(field => {
    const cells = models.map(model => model.specs?.[field.id] ?? null);
    const known = cells.filter(Boolean);
    const missing = !known.length || known.length < cells.length;
    const bases = new Set(known.map(cell => cell.basis ?? ''));
    const values = new Set(known.map(cell => cell.value));
    let status = missing ? '待补证据' : '相同';
    if (bases.size > 1) status = '口径不同';
    else if (values.size > 1) status = '有差异';
    return { ...field, cells, status, missing };
  }).filter(row => {
    if (mode === true || mode === 'differences') return ['有差异', '口径不同'].includes(row.status);
    if (mode === 'missing') return row.missing;
    return true;
  });
}

export function toggleSelection(ids, id) {
  if (ids.includes(id)) return { ids: ids.filter(item => item !== id), limit: false };
  if (ids.length >= 4) return { ids, limit: true };
  return { ids: [...ids, id], limit: false };
}

export function releaseWindowStart(today) {
  const [year, month, day] = today.split('-').map(Number);
  const startYear = year - 3;
  const lastDay = new Date(Date.UTC(startYear, month, 0)).getUTCDate();
  return new Date(Date.UTC(startYear, month - 1, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function releasedWithinThreeYears(product, today, start = releaseWindowStart(today)) {
  const release = product.specs?.release;
  if (!release?.source || !/^\d{4}(?:-\d{2}){0,2}$/u.test(release.value)) return false;
  const firstDay = (release.value + '-01-01').slice(0, 10);
  const date = new Date(firstDay + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === firstDay &&
    firstDay >= start && firstDay <= today;
}
