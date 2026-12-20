// ホーム画面用のアイコン（PNG）を assets/icon.svg から作る。
// 使い方：node tools/make_app_icons.mjs（Playwright で描くだけ。追加の依存なし）
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const svg = readFileSync(join(ROOT, 'assets/icon.svg'), 'utf8')
  .replace('<rect width="64" height="64" rx="12" fill="#FDFEFF"/>', ''); // 背景は下で全面に敷く
const page = (size, pad) => `<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;background:#FDFEFF;
  background-image:linear-gradient(#d6e4f3 ${size / 96}px,transparent ${size / 96}px),linear-gradient(90deg,#d6e4f3 ${size / 96}px,transparent ${size / 96}px);
  background-size:${size / 8}px ${size / 8}px;display:flex;align-items:center;justify-content:center">
  <div style="width:${size * (1 - pad * 2)}px;height:${size * (1 - pad * 2)}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
</div></body></html>`;

const browser = await chromium.launch();
const p = await browser.newPage({ deviceScaleFactor: 1 });
// pad：まわりの余白の割合。maskable は端末ごとに丸や角丸に切り抜かれるので、大きめに余白をとる
for (const [name, size, pad] of [['icon-192.png', 192, 0.1], ['icon-512.png', 512, 0.1], ['icon-maskable-512.png', 512, 0.2], ['apple-touch-icon.png', 180, 0.12]]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(page(size, pad));
  await p.screenshot({ path: join(ROOT, 'assets/app', name), omitBackground: false });
  console.log('wrote', name);
}
await browser.close();
