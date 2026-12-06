import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { events, sources } from '../dist/assets/data.mjs';

const root = new URL('../',import.meta.url);
const dist = new URL('dist/',root);
const mimeTypes = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.png':'image/png','.webp':'image/webp'};
const files = ['index.html',...(await readdir(new URL('assets/',dist))).map(file => `assets/${file}`)];
const assets = Object.fromEntries(await Promise.all(files.map(async file => {
  const type = mimeTypes[extname(file)];
  if (!type) throw new Error(`Unknown asset media type: ${file}`);
  const content = (await readFile(new URL(file,dist))).toString('base64');
  return [`/${file}`,{type,content}];
})));
const curated = [...new Set(events.map(event => {
  const url = new URL(sources[event.source][1]);
  url.pathname = url.pathname.replace(/\/+$/u,'');
  url.search = '';
  url.hash = '';
  return url.href;
}))];
const modules = await Promise.all(['sources.mjs','monitor.mjs','index.mjs'].map(file => readFile(new URL(`worker/${file}`,root),'utf8')));
const worker = modules.join('\n').replace(/^import .*?;\r?$/gmu,'').replace(/^export (?!default)/gmu,'');
const assembled = `const embeddedAssets = ${JSON.stringify(assets)};\nconst curatedUrls = ${JSON.stringify(curated)};\n${worker}`;
await mkdir(new URL('server/',dist),{recursive:true});
await writeFile(new URL('server/index.js',dist),assembled);
console.log(`Worker bundle built with ${files.length} assets (${Buffer.byteLength(assembled)} bytes).`);
