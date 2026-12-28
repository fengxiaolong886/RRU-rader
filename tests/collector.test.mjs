import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { extractNews, refresh, readRadar } from '../worker/monitor.mjs';

const feed = {
  id: 'test', company: 'nokia', name: 'Official network feed', url: 'https://example.net/feed',
  hosts: ['example.net'], path: /^\/news\//u, type: 'rss',
};
const dated = 'Wed, 18 Nov 2026 09:00:00 GMT';
const sameDate = '2026-11-22T12:00:00.000Z';
const item = (title, link, date = dated, description = '') => `<item><title><![CDATA[${title}]]></title><link>${link}</link><pubDate>${date}</pubDate><description><![CDATA[${description}]]></description></item>`;
const contents = `<rss><channel>${item('Open RAN &amp; 4T4R trial', 'https://example.net/news/radio/?utm_source=rss', dated, '<p>A remote radio unit pilot.</p>')}${item('Open RAN duplicate', 'https://example.net/news/radio')}${item('Financial results', 'https://example.net/news/results')}${item('Radio Unit deployment', 'https://other.example/news/notice')}${item('Massive MIMO demo', 'https://example.net/news/bad-date','not a date')}${item('RRU event at MWC', 'https://example.net/news/future', 'Fri, 18 Dec 2026 09:00:00 GMT')}</channel></rss>`;

test('uses source dates, restricts article URLs, filters RF-related items, and ignores tracking duplicates', () => {
  const result = extractNews(contents, feed, sameDate);
  assert.equal(result.examined,6);
  assert.deepEqual(result.entries.map(({title,date,url}) => [title,date,url]), [['Open RAN & 4T4R trial','2026-11-18','https://example.net/news/radio']]);
});

test('parses RSS document structure without confusing namespaced links with article URLs', () => {
  const source = { ...feed, type: 'html' };
  const html = '<article><time datetime="2026-11-20">Nov 20</time><h3><a href="/news/radio">New Massive MIMO radio</a></h3></article>';
  assert.equal(extractNews(html, source, sameDate).entries[0]?.date,'2026-11-20');
  assert.throws(() => extractNews('<html>temporary error</html>', feed, sameDate), /document/u);
  const malformed = `<rss><channel>${item('Massive MIMO demo','https://example.net/news/invalid','unknown')}</channel></rss>`;
  assert.throws(() => extractNews(malformed,feed,sameDate), /No dated entries/u);
  const offTopic = `<rss><channel>${item('Quarterly financial results','https://example.net/news/finance')}</channel></rss>`;
  assert.deepEqual(extractNews(offTopic,feed,sameDate).entries,[]);
});

test('general defense and patent announcements stay out of the radio feed even when boilerplate mentions RAN', async () => {
  const db = database();
  const title = 'Nokia Federal Solutions awarded Department of War contract';
  const boilerplate = 'Our portfolio includes AirScale, radio access networks and massive MIMO.';
  const raw = `<rss><channel>${item(title,'https://example.net/news/defense',dated,boilerplate)}${item('New Open RAN radio','https://example.net/news/radio')}</channel></rss>`;
  await db.prepare('INSERT INTO radar_events VALUES (?,?,?,?,?,?,?,?)').bind('legacy',feed.id,feed.company,'2026-11-18',title,boilerplate,'https://example.net/news/defense',sameDate).run();
  const result = await refresh(db,[feed],async () => new Response(raw),sameDate);
  assert.equal(result.total,1);
  assert.deepEqual((await readRadar(db,[feed])).entries.map(article => article.title),['New Open RAN radio']);
});

test('maps the ZTE newsroom JSON to its public article URL and preserves the local publication date', () => {
  const source = {...feed, type:'zte', path:/^\/global\/about\/news\//u};
  const body = JSON.stringify({records:[{path:'/content/zte-site/www-zte-com-cn/global/about/news/radio',properties:{'jcr:title':'Multi-band radio equipment','jcr:description':'A radio unit.','createDate':'2026-11-17T00:00:00.000+08:00'}}]});
  const [article] = extractNews(body,source,sameDate).entries;
  assert.equal(article.date,'2026-11-17');
  assert.equal(article.url,'https://example.net/global/about/news/radio.html');
});

test('prefers the true published timestamp found in official linked article metadata', async () => {
  const db = database();
  const source = {...feed,type:'sitemap'};
  const entry = '<urlset><url><loc>https://example.net/news/open-ran-radio</loc><lastmod>2026-11-21</lastmod></url></urlset>';
  const html = `<script type="application/ld+json">{"@type":"NewsArticle","headline":"Open RAN radio pilot","datePublished":"2026-11-19"}</script>`;
  const response = await refresh(db,[source],async url => new Response(url === source.url ? entry : html),sameDate);
  assert.equal(response.newCount,1);
  assert.equal((await readRadar(db,[source])).entries[0].date,'2026-11-19');
});

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_radar_monitor.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql) {
      const prepare = (...params) => {
        const query = sqlite.prepare(sql);
        return {
          run: async () => ({meta:query.run(...params)}),
          all: async () => ({results:query.all(...params)}),
          first: async () => query.get(...params) ?? null,
        };
      };
      return {...prepare(),bind:prepare};
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
}

test('retries are idempotent and a failed source retains its last success and stored articles', async () => {
  const db = database();
  const available = async () => new Response(contents);
  assert.equal((await refresh(db,[feed],available,sameDate)).newCount,1);
  assert.equal((await refresh(db,[feed],available,sameDate)).newCount,0);
  const failedAt = '2026-11-22T18:00:00.000Z';
  await refresh(db,[feed],async () => new Response('',{status:503}),failedAt);
  const radar = await readRadar(db,[feed]);
  assert.equal(radar.total,1);
  assert.equal(radar.entries[0].sourceName,feed.name);
  assert.equal(radar.sources[0].status,'error');
  assert.equal(radar.sources[0].lastSuccess,sameDate);
  assert.equal(radar.lastChecked,failedAt);
  assert.equal(radar.lastSuccess,sameDate);
});

test('a concurrent refresh exits without collecting until the current lease is released', async () => {
  const db = database();
  let complete;
  let fetching;
  const began = new Promise(resolve => { fetching = resolve; });
  const fetcher = () => new Promise(resolve => { complete = resolve; fetching(); });
  const first = refresh(db,[feed],fetcher,sameDate);
  await began;
  assert.deepEqual(await refresh(db,[feed],fetcher,sameDate), {busy:true});
  complete(new Response(contents));
  assert.equal((await first).newCount,1);
});

test('collects the two official distribution channels and checks Nokia publisher identity', async () => {
  const {sourceList} = await import('../worker/sources.mjs');
  const providers = sourceList.filter(source => ['ericsson','nokia'].includes(source.id));
  const cision = 'https://news.cision.com/ericsson/r/ericsson-open-ran-radio,c123';
  const archive = 'https://rss.globenewswire.com/en/search/organization/Nokia%20Oyj';
  const release = '/news-release/2026/11/18/1/0/en/nokia-open-ran-radio.html';
  const foreign = '/news-release/2026/11/18/2/0/en/foreign-open-ran-radio.html';
  const db = database();
  const html = publisher => `<meta name="author" content="${publisher}"><meta property="og:article:published_time" content="2026-11-18T09:00:00Z"><meta property="og:title" content="Nokia Open RAN radio field trial">`;
  const original = 'https://www.ericsson.com/en/news/2026/11/open-ran-radio';
  const title = 'Ericsson announces an Open RAN radio';
  await db.prepare('INSERT INTO radar_events VALUES (?,?,?,?,?,?,?,?)')
    .bind('original','ericsson','ericsson','2026-11-18',title,'',original,sameDate).run();
  let nokiaAttempts = 0;
  const fetcher = async url => {
    if (url === archive && nokiaAttempts++ === 0) {
      throw new TypeError('fetch failed', { cause: { code: 'ETIMEDOUT' } });
    }
    if (url === 'https://news.cision.com/ericsson/ListItems?format=rss') return new Response(`<rss><channel>${item('Ericsson announces an Open RAN radio',cision)}</channel></rss>`);
    if (url === archive) return new Response(`<a href="${release}">Nokia Open RAN radio field trial</a><a href="${foreign}">Foreign Open RAN radio trial</a>`);
    if (url.endsWith(release)) return new Response(html('Nokia Oyj'));
    if (url.endsWith(foreign)) return new Response(html('Another organization'));
    throw new Error('Unexpected URL');
  };
  const result = await refresh(db,providers,fetcher,sameDate);
  assert.equal(result.newCount,1);
  assert.equal(nokiaAttempts,2);
  assert.ok(result.sources.every(source => source.status === 'ok'));
  const entries = (await readRadar(db,providers)).entries;
  assert.ok(entries.some(entry => entry.url === original));
  assert.ok(!entries.some(entry => entry.url === cision));
  assert.ok(entries.some(entry => entry.url.endsWith(release)));
  assert.ok(!entries.some(entry => entry.url.endsWith(foreign)));
  assert.equal((await refresh(db,providers,fetcher,sameDate)).newCount,0);
});
