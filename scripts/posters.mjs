// Renders each island's tile poster (src/assets/posters/<id>.webp) from the dev server.
// usage: npm run dev, then: node scripts/posters.mjs [http://localhost:5173/] [ids...]
// Needs Google Chrome (set CHROME to its binary elsewhere than macOS).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:5173/';
const ALL = ['capstone', 'delta', 'gfs', 'smalldb', 'kalshi', 'pokemon', 'gt'];
const ids = process.argv.length > 3 ? process.argv.slice(3) : ALL;
/* the moment of each island's loop to catch (seconds) */
const AT = { capstone: 7, delta: 7.3, gfs: 9, smalldb: 7, kalshi: 7, pokemon: 2, gt: 7 };
const chromeBin = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), 'posters-'));
const chrome = spawn(chromeBin, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1100,800', 'about:blank'], { stdio: 'ignore' });
let list;
for (let i = 0; i < 50 && !list; i++) {
  try {
    list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  } catch {
    await sleep(200);
  }
}
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let n = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) (pending.get(d.id)(d), pending.delete(d.id));
};
const send = (method, params = {}) => new Promise((r) => (pending.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));

for (const id of ids) {
  await send('Page.navigate', { url: `${base}?poster=${id}&at=${AT[id]}` });
  let got;
  for (let i = 0; i < 240 && !got; i++) {
    await sleep(500);
    const r = await send('Runtime.evaluate', { returnByValue: true, expression: 'window.__poster ?? null' });
    got = r.result?.result?.value;
  }
  if (!got) throw new Error(`no poster for ${id}`);
  const file = new URL(`../src/assets/posters/${id}.webp`, import.meta.url);
  const bytes = Buffer.from(got.data.split(',')[1], 'base64');
  writeFileSync(file, bytes);
  console.log(`${id}: reach x ${got.x.toFixed(3)} y ${got.y.toFixed(3)}, ${(bytes.length / 1024).toFixed(0)} KB`);
}
ws.close();
chrome.kill();
await new Promise((r) => chrome.once('exit', r));
rmSync(profile, { recursive: true, force: true });
process.exit(0);
