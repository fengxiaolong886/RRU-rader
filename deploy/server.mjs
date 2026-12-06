import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { readFile } from 'node:fs/promises';
import worker from '../dist/server/index.js';
import { openRadarStore } from './store.mjs';

const port = Number(process.env.RRU_RADAR_PORT ?? 4879);
const bind = process.env.RRU_RADAR_BIND ?? '127.0.0.1';
const db = openRadarStore(process.env.RRU_RADAR_DB ?? 'var/rru-radar.sqlite');
const [command, filename] = process.argv.slice(2);
if (command === 'import') {
  try {
    const snapshot = JSON.parse(await readFile(filename, 'utf8'));
    db.importSnapshot(snapshot);
    console.log('Imported visible event records:', snapshot.entries.length);
  } finally {
    db.close();
  }
} else {
  const server = createServer(async (incoming, outgoing) => {
    try {
      const method = incoming.method;
      const https = incoming.headers['x-forwarded-proto'] === 'https';
      const origin = (https ? 'https://' : 'http://') + incoming.headers.host;
      const url = new URL(origin + incoming.url);
      const headers = new Headers(incoming.headers);
      const body = method === 'GET' || method === 'HEAD' ? undefined : Readable.toWeb(incoming);
      const request = new Request(url, { method, headers, ...(body && { body, duplex: 'half' }) });
      const response = await worker.fetch(request, { DB: db });
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing);
      else outgoing.end();
    } catch (error) {
      console.error('Request failed:', error.message);
      if (!outgoing.headersSent) outgoing.writeHead(400);
      outgoing.end();
    }
  });

  server.listen(port, bind, () => console.log('RRU Radar ready on ' + bind + ':' + port));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => db.close()));
  }
}
