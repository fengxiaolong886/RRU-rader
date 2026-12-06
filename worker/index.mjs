import { refresh, readRadar } from './monitor.mjs';

function json(value, status = 200) {
  return Response.json(value,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
}

function staticAsset(path, method) {
  const key = path === '/' ? '/index.html' : path;
  if (!Object.hasOwn(embeddedAssets,key)) return new Response('Not found',{status:404});
  const {content,type} = embeddedAssets[key];
  const headers = {'content-type':type,'cache-control':key.endsWith('.html') || key.endsWith('.mjs') ? 'private, no-cache' : 'private, max-age=300','x-content-type-options':'nosniff'};
  const body = method === 'HEAD' ? null : Uint8Array.from(atob(content),char => char.charCodeAt(0));
  return new Response(body,{headers});
}

export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    const {method} = request;
    if (!url.pathname.startsWith('/api/')) {
      return ['GET','HEAD'].includes(method) ? staticAsset(url.pathname,method) : json({error:'Method not allowed'},405);
    }
    try {
      if (url.pathname === '/api/events' && method === 'GET') return json(await readRadar(env.DB,sourceList));
      if (url.pathname === '/api/refresh' && method === 'POST') {
        const origin = request.headers.get('origin');
        if (origin && origin !== url.origin) return json({error:'Cross-origin writes are disabled'},403);
        if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return json({error:'Use application/json'},415);
        // The private Site gateway authenticates browser and unattended service requests before invoking the Worker.
        const result = await refresh(env.DB,sourceList,fetch,new Date().toISOString(),curatedUrls);
        return json(result,result.busy ? 409 : 200);
      }
      return json({error:'Unknown API path or method'},404);
    } catch (error) {
      console.error('RRU Radar API', error?.message);
      return json({error:'Data service temporarily unavailable'},503);
    }
  },
};
