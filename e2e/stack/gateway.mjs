// Minimal stand-in for Supabase's API gateway: /auth/v1 -> GoTrue, /rest/v1 -> PostgREST, /storage/v1 -> Storage.
import http from 'node:http';

const PORT = Number(process.env.GATEWAY_PORT ?? 54321);
const routes = [
  ['/auth/v1', 'http://127.0.0.1:9999'],
  ['/rest/v1', 'http://127.0.0.1:3000'],
  ['/storage/v1', 'http://127.0.0.1:5000'],
];
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'access-control-allow-headers': 'authorization,apikey,content-type,x-client-info,prefer,range,accept-profile,content-profile,x-supabase-api-version,accept,x-upsert,cache-control',
  'access-control-expose-headers': 'content-range,content-location,x-supabase-api-version',
  'access-control-max-age': '86400',
};

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const route = routes.find(([prefix]) => req.url.startsWith(prefix + '/') || req.url === prefix);
  if (!route) { res.writeHead(404, cors); return res.end('{"message":"no route"}'); }
  const target = new URL(route[1] + (req.url.slice(route[0].length) || '/'));
  const headers = { ...req.headers, host: target.host };
  const up = http.request(target, { method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, { ...r.headers, ...cors });
    r.pipe(res);
  });
  up.on('error', (e) => { res.writeHead(502, cors); res.end(JSON.stringify({ message: e.message })); });
  req.pipe(up);
}).listen(PORT, '127.0.0.1', () => console.log(`gateway on http://127.0.0.1:${PORT}`));
