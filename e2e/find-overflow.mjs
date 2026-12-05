// Dev utility: prints elements wider than the viewport on a given route.
// Usage: node e2e/find-overflow.mjs <role:owner|student> <path> [width]
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const [who = 'owner', route = '/admin', width = '390'] = process.argv.slice(2);
const st = JSON.parse(readFileSync(new URL('./.state.json', import.meta.url), 'utf8'));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: Number(width), height: 844 } });
await p.goto('http://localhost:4173/login');
await p.getByLabel('E-mail address').fill(st[who].email);
await p.getByLabel(/^Password/).fill('Testpass123');
await p.getByRole('button', { name: 'Sign in' }).click();
await p.waitForURL((u) => !u.pathname.startsWith('/login'));
await p.goto('http://localhost:4173' + route, { waitUntil: 'networkidle' });
console.log(await p.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  return [...document.querySelectorAll('body *')]
    .filter((e) => e.getBoundingClientRect().right > vw + 1)
    .filter((e) => ![...e.children].some((c) => c.getBoundingClientRect().right > vw + 1))
    .slice(0, 8)
    .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 90)} right=${Math.round(e.getBoundingClientRect().right)} :: ${(e.textContent || '').trim().slice(0, 50)}`);
}));
await b.close();
