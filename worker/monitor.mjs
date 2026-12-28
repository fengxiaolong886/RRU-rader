const RADIO_TOPIC = /\b(?:remote\s+radio(?:\s+(?:head|units?))?|RAN\s+digital\s+twin|radio\s+(?:heads?|units?|hardware|access\s+networks?)|massive\s+mimo|multi[- ]band\s+radio|(?:open|AI)[- ]?RAN|O[- ]?RAN|RRUs?|RRHs?|[248]T[248]R|32T32R|64T64R|AirScale|BladeRRU|OpenBeam|UBR)\b|射频(?:拉远|单元|模块|设备|产品)|多频合一|多载频|大规模\s*MIMO|开放式无线接入|无线接入网/iu;
const RADIO_CONTEXT = /\b(?:5G|RAN|mobile|wireless|network|networks|base\s+station|spectrum|telecom)\b|移动通信|无线|基站|频段|频谱|通信网络/iu;
const OUTSIDE_SCOPE = ['department of war','federal solutions','threat awareness','patent license','patent cross-license','share buyback','stock exchange release','quarterly financial results','financial results','sovereign satcom','optical transport','optical network upgrade','multidomain defense','财务业绩','股份回购'];
const visibleNewsWhere = `WHERE ${OUTSIDE_SCOPE.map(() => 'instr(lower(title), ?) = 0').join(' AND ')}`;
const namedEntities = { amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:' ', ndash:'–', mdash:'—', rsquo:'’', lsquo:'‘', hellip:'…' };
const DAY = 86400000;
const MAX_ITEMS = 35;
const MAX_DOCUMENT = 1800000;

function plainText(value) {
  return String(value ?? '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/u,'$1')
    .replace(/<[^>]*>/gu,' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/giu, (full, code) => {
      if (code[0] !== '#') return namedEntities[code.toLowerCase()] ?? full;
      const value = /^#x/i.test(code) ? Number.parseInt(code.slice(2),16) : Number(code.slice(1));
      return value <= 0x10ffff && value >= 0 ? String.fromCodePoint(value) : '';
    }).replace(/\s+/gu,' ').trim();
}

function element(block, name) {
  return block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}\\s*>`, 'iu'))?.[1] ?? '';
}

function attribute(tag, name) {
  return plainText(tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*["']([^"']*)["']`, 'iu'))?.[1]);
}

export function canonicalUrl(raw, source) {
  try {
    const url = new URL(plainText(raw),source.url);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !source.hosts.includes(url.hostname) || !source.path.test(url.pathname)) return null;
    url.pathname = url.pathname.replace(/\/+$/u,'');
    url.search = '';
    url.hash = '';
    return url.href;
  } catch { return null; }
}

function articleDate(value, now) {
  const text = plainText(value);
  const local = text.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?:日|(?=$|[T\s+\-]))/u);
  if (!local && !/\b\d{4}\b/u.test(text)) return null;
  const date = local ? `${local[1]}-${local[2].padStart(2,'0')}-${local[3].padStart(2,'0')}` : null;
  const timestamp = Date.parse(date ?? text);
  const checkedAt = Date.parse(now);
  if (!Number.isFinite(timestamp) || timestamp > checkedAt + DAY || timestamp < checkedAt - 400 * DAY) return null;
  const iso = new Date(timestamp).toISOString().slice(0,10);
  return date && date !== iso ? null : iso;
}

function excerpt(text) {
  const words = text.split(' ');
  if (words.length > 18) return `${words.slice(0,18).join(' ')}…`.slice(0,200);
  return text.length <= 150 ? text : `${text.slice(0,149)}…`;
}

function rssCandidates(body) {
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(body)) throw new Error('RSS document unavailable');
  return [...body.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1\s*>/giu)].slice(0,100).map(([, , block]) => {
    const alternate = [...block.matchAll(/<link\b[^>]*>/giu)].map(match => match[0]).find(tag => ['','alternate'].includes(attribute(tag,'rel')) && attribute(tag,'href'));
    return {
      title:element(block,'title'), url:element(block,'link') || (alternate ? attribute(alternate,'href') : ''),
      date:element(block,'pubDate') || element(block,'published') || element(block,'dc:date') || element(block,'updated'),
      summary:element(block,'description') || element(block,'summary'),
    };
  });
}

function htmlCandidates(body, source) {
  const records = [];
  const datedBlocks = source.blocks ?? /<article\b[^>]*>[\s\S]*?<\/article\s*>/giu;
  for (const match of body.matchAll(datedBlocks)) {
    const block = match[0];
    const time = block.match(/<time\b[^>]*>/iu)?.[0] ?? '';
    const date = attribute(time,'datetime') || element(block,'time') || block.match(source.datePattern ?? /\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/u)?.[0];
    if (!date) continue;
    for (const [,tag,label] of block.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a\s*>/giu)) {
      const url = attribute(tag,'href');
      const title = plainText(label) || attribute(tag,'title') || attribute(tag,'aria-label');
      if (canonicalUrl(url,source) && title.length >= 12) records.push({url,title,date,summary:''});
    }
  }
  return records;
}

function zteCandidates(body) {
  const {records} = JSON.parse(body);
  if (!Array.isArray(records)) throw new Error('News list format has changed');
  return records.slice(0,100).map(({path,properties={}}) => ({
    title:properties['jcr:title'] ?? properties.pageTitle,
    url:typeof path === 'string' ? `${path.replace(/^\/content\/zte-site\/www-zte-com-cn/u,'')}.html` : '',
    date:properties.createDate, summary:properties['jcr:description'],
  }));
}

function selectNews(candidates,source,now) {
  const entries = new Map();
  let dated = 0;
  for (const candidate of candidates) {
    const title = plainText(candidate.title);
    const summary = plainText(candidate.summary);
    const url = canonicalUrl(candidate.url,source);
    const date = articleDate(candidate.date,now);
    if (!url || !date || title.length < 12) continue;
    dated += 1;
    if (OUTSIDE_SCOPE.some(value => title.toLowerCase().includes(value)) || entries.has(url)) continue;
    if (!RADIO_TOPIC.test(title) && !(RADIO_CONTEXT.test(title) && RADIO_TOPIC.test(summary))) continue;
    entries.set(url,{title:title.slice(0,260),summary:excerpt(summary),url,date});
  }
  if (!dated) throw new Error('No dated entries in source document');
  return {examined:candidates.length,entries:[...entries.values()].sort((a,b) => b.date.localeCompare(a.date)).slice(0,MAX_ITEMS)};
}

export function extractNews(body,source,now) {
  const parse = {rss:rssCandidates,zte:zteCandidates,html:htmlCandidates}[source.type];
  return selectNews(parse(body,source),source,now);
}

async function readBody(response) {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty response');
  const decoder = new TextDecoder();
  let sum = 0;
  let content = '';
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) return content + decoder.decode();
      sum += value.length;
      if (sum > MAX_DOCUMENT) throw new Error('Source document too large');
      content += decoder.decode(value,{stream:true});
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function linkCandidates(body, source) {
  const candidates = new Map();
  if (source.type === 'sitemap') {
    const ordered = [...body.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url\s*>/giu)].map(([,block]) => ({url:element(block,'loc'),date:element(block,'lastmod')}));
    ordered.sort((a,b) => b.date.localeCompare(a.date));
    for (const {url:raw} of ordered) {
      const url = canonicalUrl(raw,source);
      if (url) candidates.set(url,new URL(url).pathname.split('/').at(-1).replaceAll('-',' '));
    }
  } else {
    for (const [,tag,label] of body.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a\s*>/giu)) {
      const url = canonicalUrl(attribute(tag,'href'),source);
      const title = plainText(label);
      if (url && title.length >= 15 && !candidates.has(url)) candidates.set(url,title);
    }
  }
  const qualified = [...candidates].filter(([,label]) => RADIO_TOPIC.test(label));
  return [...new Set([...candidates.keys()].slice(0,2).concat(qualified.map(([url]) => url)))].slice(0,7);
}

function articleMetadata(body,url,source) {
  const meta = new Map([...body.matchAll(/<meta\b[^>]*>/giu)].map(([tag]) => [attribute(tag,'property') || attribute(tag,'name'),attribute(tag,'content')]));
  if (source.publisher && meta.get('author') !== source.publisher) {
    throw new Error('Article publisher did not match the official source');
  }
  for (const [,tag,value] of body.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script\s*>/giu)) {
    if (attribute(tag,'type') !== 'application/ld+json') continue;
    let parsed;
    try { parsed = JSON.parse(value); } catch { continue; }
    const news = (Array.isArray(parsed) ? parsed : parsed?.['@graph'] ?? [parsed]).find(item => item?.datePublished && (item.headline || item.name));
    if (news) return {url,date:news.datePublished,title:news.headline || news.name,summary:news.description};
  }
  const time = body.match(/<time\b[^>]*\bdatetime\s*=\s*["'][^"']+["'][^>]*>/iu)?.[0];
  return {url,date:meta.get('article:published_time') || meta.get('og:article:published_time') || meta.get('datePublished') || attribute(time ?? '','datetime'),title:meta.get('og:title') || element(body,'h1'),summary:meta.get('description')};
}

async function fetchSource(url, fetcher, options, timeout) {
  const request = () => fetcher(url,{...options,signal:AbortSignal.timeout(timeout)});
  try {
    return await request();
  } catch (error) {
    const transient = error?.name === 'TimeoutError' ||
      ['ETIMEDOUT','EAI_AGAIN','ECONNRESET','UND_ERR_CONNECT_TIMEOUT'].includes(error?.cause?.code);
    if (!transient) throw error;
    return request();
  }
}

async function fetchArticle(url, source, fetcher) {
  const options = {redirect:'manual',headers:{Accept:'text/html'}};
  let response = await fetchSource(url,fetcher,options,4200);
  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location');
    if (location) {
      const redirected = new URL(location,url).href;
      if (canonicalUrl(redirected,source)) response = await fetchSource(redirected,fetcher,options,4200);
    }
  }
  return articleMetadata(await readBody(response),url,source);
}

async function sourceResult(source, fetcher, now) {
  try {
    const response = await fetchSource(source.url, fetcher, {
      redirect:'follow',
      headers:{Accept:{rss:'application/rss+xml, application/xml, text/xml, */*',sitemap:'application/xml, text/xml',zte:'application/json'}[source.type] ?? 'text/html'},
    },8500);
    const body = await readBody(response);
    let parsed;
    if (source.type === 'linked' || source.type === 'sitemap') {
      const articles = await Promise.allSettled(linkCandidates(body,source).map(url => fetchArticle(url,source,fetcher)));
      const dated = articles.filter(article => article.status === 'fulfilled' && articleDate(article.value.date,now)).map(article => article.value);
      parsed = selectNews(dated,source,now);
    } else parsed = extractNews(body,source,now);
    return {source,entries:parsed.entries,error:null};
  } catch (error) { return {source,entries:[],error:String(error?.message ?? error).slice(0,130)}; }
}

async function fingerprint(url) {
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));
  return `live-${Array.from(new Uint8Array(hash).subarray(0,16), byte => byte.toString(16).padStart(2,'0')).join('')}`;
}

export async function readRadar(db, sourceList) {
  const [storedSources, rows, totals] = await Promise.all([
    db.prepare('SELECT * FROM radar_sources').all(),
    db.prepare(`SELECT id, source_id, company, published_date AS date, title, summary, url FROM radar_events ${visibleNewsWhere} ORDER BY published_date DESC, collected_at DESC LIMIT 250`).bind(...OUTSIDE_SCOPE).all(),
    db.prepare(`SELECT count(*) AS total FROM radar_events ${visibleNewsWhere}`).bind(...OUTSIDE_SCOPE).first(),
  ]);
  const index = new Map(storedSources.results.map(row => [row.id,row]));
  const config = new Map(sourceList.map(source => [source.id,source]));
  const latest = dates => dates.filter(Boolean).sort().at(-1) ?? null;
  return {
    entries:rows.results.map(({source_id,...article}) => ({...article,sourceName:config.get(source_id)?.name ?? '官网公告'})),
    sources:sourceList.map(({id,company,name,url}) => {
      const row = index.get(id);
      return {id,company,name,url,status:row ? row.error ? 'error' : 'ok' : 'waiting',lastChecked:row?.last_checked ?? null,lastSuccess:row?.last_success ?? null,count:row?.item_count ?? 0,error:row?.error ?? null};
    }),
    lastChecked:latest(storedSources.results.map(row => row.last_checked)),
    lastSuccess:latest(storedSources.results.map(row => row.last_success)),
    total:totals.total,
  };
}

export async function refresh(db, sourceList, fetcher = fetch, now = new Date().toISOString(), knownUrls = []) {
  const holder = crypto.randomUUID();
  const leaseUntil = new Date(Date.parse(now) + 90000).toISOString();
  const lock = await db.prepare(`INSERT INTO radar_refresh_lock (id,holder,lease_until) VALUES (1,?,?)
    ON CONFLICT(id) DO UPDATE SET holder=excluded.holder, lease_until=excluded.lease_until WHERE radar_refresh_lock.lease_until <= ?`)
    .bind(holder,leaseUntil,now).run();
  if (!lock.meta.changes) return {busy:true};
  const alreadyCurated = new Set(knownUrls);
  let newCount = 0;
  try {
    const results = await Promise.all(sourceList.map(source => sourceResult(source,fetcher,now)));
    for (const {source,entries,error} of results) {
      const upsert = db.prepare(`INSERT INTO radar_sources (id,last_checked,last_success,item_count,error) VALUES (?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET last_checked=excluded.last_checked,last_success=COALESCE(excluded.last_success,radar_sources.last_success),
        item_count=CASE WHEN excluded.error IS NULL THEN excluded.item_count ELSE radar_sources.item_count END,error=excluded.error`)
        .bind(source.id,now,error ? null : now,entries.length,error);
      const articleSql = 'INSERT OR IGNORE INTO radar_events (id,source_id,company,published_date,title,summary,url,collected_at) SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM radar_events WHERE source_id=? AND published_date=? AND title=? COLLATE NOCASE)';
      const statements = await Promise.all(entries.filter(article => !alreadyCurated.has(article.url)).map(async article =>
        db.prepare(articleSql).bind(await fingerprint(article.url),source.id,source.company,article.date,article.title,article.summary,article.url,now,source.id,article.date,article.title)));
      const writes = await db.batch([...statements,upsert]);
      newCount += writes.slice(0,-1).reduce((sum,write) => sum + write.meta.changes,0);
    }
    const {entries:_,...state} = await readRadar(db, sourceList);
    return {newCount,...state};
  } finally {
    await db.prepare('DELETE FROM radar_refresh_lock WHERE id=1 AND holder=?').bind(holder).run();
  }
}
