// Serves dist-e2e with the production security headers from public/_headers,
// with the Supabase host swapped for the local test gateway, to prove the CSP
// does not break the app. Usage: node e2e/csp-server.mjs  (port 4174)
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
const root = path.resolve(new URL('../dist-e2e', import.meta.url).pathname);
const headers = Object.fromEntries(
  readFileSync(new URL('../public/_headers', import.meta.url), 'utf8').split('\n').slice(1)
    .filter((l) => l.startsWith('  ') && l.includes(': ')).map((l) => l.trim()).filter((l) => !l.startsWith('Cache-Control'))
    .map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 2)]),
);
headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace('https://*.supabase.co wss://*.supabase.co', 'http://127.0.0.1:54321');
delete headers['Strict-Transport-Security'];
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !existsSync(p) || statSync(p).isDirectory()) p = path.join(root, 'index.html');
  res.writeHead(200, { ...headers, 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(4174, () => console.log('csp server on 4174'));
