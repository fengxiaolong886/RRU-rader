import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openRadarStore } from '../deploy/store.mjs';
import { canonicalUrl, readRadar, refresh } from '../worker/monitor.mjs';
import { sourceList } from '../worker/sources.mjs';

const output = new URL('../_site/', import.meta.url);
const source = new URL('../dist/', import.meta.url);
await mkdir(output, { recursive: true });
await cp(new URL('assets/', source), new URL('assets/', output), { recursive: true });
await cp(new URL('index.html', source), new URL('index.html', output));

const app = new URL('assets/app.mjs', output);
const original = (await readFile(app, 'utf8')).replaceAll('\r\n', '\n');
if (!original.includes("fetch('./api/events'")) throw new Error('The radar event endpoint changed');
const published = original
  .replace("fetch('./api/events'", "fetch('./events.json'")
  .replace("refresh.textContent = live.refreshing ? '正在检查…' : '立即更新';", "refresh.textContent = live.refreshing ? '正在读取…' : '查看最新快照';")
  .replace("live.refreshing ? '正在检查…' : '立即更新'", "live.refreshing ? '正在读取…' : '查看最新快照'")
  .replace(/    const response = await fetch\('\.\/api\/refresh'[\s\S]*?  } catch \{\n    toast\('暂时无法发起官网检查，请稍后重试'\);/, 
    "    const updated = await loadLiveEvents();\n    toast(updated ? '已读取官网采集快照 · 公开站每日自动检查' : '暂时无法读取最新快照');\n  } catch {\n    toast('暂时无法读取最新快照');");
if (published.includes('./api/refresh')) throw new Error('Unexpected write API in public build');
await writeFile(app, published);

const scratch = await mkdtemp(join(tmpdir(), 'rru-pages-'));
const db = openRadarStore(join(scratch, 'radar.sqlite'));
try {
  if (!process.argv.includes('--offline')) {
    const previous = await fetch('https://fengxiaolong886.github.io/RRU-rader/events.json',
      { signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (previous?.ok) {
      const snapshot = await previous.json();
      if (Array.isArray(snapshot.entries) && Array.isArray(snapshot.sources) &&
          snapshot.entries.every(entry => sourceList.some(item =>
            item.company === entry.company && canonicalUrl(entry.url, item)))) {
        // The public feed retains the same recent-event window as the radar frontend.
        db.importSnapshot({ ...snapshot, total: snapshot.entries.length });
      }
    }
    await refresh(db, sourceList);
  }
  const snapshot = await readRadar(db, sourceList);
  snapshot.total = snapshot.entries.length;
  for (const item of snapshot.sources) {
    if (item.error) item.error = '本轮官网检查未成功';
  }
  await writeFile(new URL('events.json', output), JSON.stringify(snapshot));
  console.log(`Published ${snapshot.entries.length} official events from ${snapshot.sources.length} configured sources.`);
} finally {
  db.close();
  await rm(scratch, { recursive: true });
}
