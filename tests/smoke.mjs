// スモークテスト：実際のブラウザ（Playwright・Chromium）でゲームを遊んで確かめる。
// 起動 → タイトル → 自由帳（移動・レベルアップ）→ 結果 → 今日のページ → 全画面の表示 → セーブ（保存・再読み込み・壊れたセーブ）
// スクショは test-output/ に保存する。コンソールのエラーが1つでもあれば失敗。
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const OUT = join(ROOT, 'test-output');
mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.png': 'image/png', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let p = normalize(join(ROOT, url === '/' ? 'index.html' : url));
  if (!p.startsWith(normalize(ROOT)) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' });
  res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); console.log(`${cond ? 'OK ' : 'NG '} ${msg}`); };

const browser = await chromium.launch();
async function newPage(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) page.errors.push(`外部への通信: ${r.url()}`); });
  return page;
}
const waitScene = (page, key) => page.waitForFunction((k) => window.__test && window.__test.scene() === k, key, { timeout: 15000 });
const state = async (page) => JSON.parse(await page.evaluate(() => window.render_game_to_text()));

try {
  // ---------- スマホ縦 ----------
  const page = await newPage({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/?test=1&date=2026-10-13`);
  await waitScene(page, 'Title');
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, '01_title.png') });
  check(true, 'タイトル画面が表示される');

  // 自由帳：円を描くように動きながら90秒
  await page.evaluate(() => window.__test.start('free', 12345));
  await waitScene(page, 'Game');
  let s = await state(page);
  check(s.status === 'playing' && s.hero.hp === s.hero.maxHp, '自由帳が始まる');
  let levelUps = 0, sawLevelUpUi = false;
  for (let i = 0; i < 225; i++) {
    await page.evaluate((a) => { window.__test.input(Math.cos(a) * 0.85, Math.sin(a) * 0.85); window.advanceTime(400); }, i * 0.07);
    s = await state(page);
    if (s.status === 'levelup') {
      if (!sawLevelUpUi) {
        await page.waitForTimeout(350);
        await page.screenshot({ path: join(OUT, '02_levelup.png') });
        sawLevelUpUi = (await state(page)).ui.levelUpOpen;
      }
      if (levelUps === 0) {
        const joyId = await page.evaluate(() => window.__test.chooseHolding(0));
        check(joyId === 99, 'レベルアップで選んだ指が、そのままスティックになる');
      } else {
        await page.evaluate(() => window.__test.choose(0));
      }
      levelUps++;
    }
    if (s.status === 'dead' || s.status === 'clear') break;
    if (i === 110) { await page.waitForTimeout(200); await page.screenshot({ path: join(OUT, '03_play_45s.png') }); }
  }
  check(levelUps >= 3, `レベルアップが起きて選べる（${levelUps}回）`);
  check(sawLevelUpUi, 'レベルアップの選択画面が開く');
  check(s.weapons.length >= 2 || s.passives.length >= 1, `武器か能力が増える（${s.weapons.join(',')} / ${s.passives.join(',')}）`);
  check(s.counts.enemies > 0, `敵が出ている（${s.counts.enemies}体）`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(OUT, '04_play_late.png') });

  // やられる → 結果画面
  const inkBefore = (await page.evaluate(() => window.__test.save())).ink;
  await page.evaluate(() => window.__test.finish('dead'));
  await waitScene(page, 'Result');
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, '05_result.png') });
  const saveAfter = await page.evaluate(() => window.__test.save());
  check(saveAfter.stats.runs === 1, '結果がセーブに記録される');
  check(saveAfter.ink >= inkBefore, `インクが持ち帰られる（${inkBefore} → ${saveAfter.ink}）`);

  // 今日のページ（異変つき）
  await page.evaluate(() => window.__test.start('daily', 999, 'dark'));
  await waitScene(page, 'Game');
  for (let i = 0; i < 25; i++) await page.evaluate((a) => { window.__test.input(Math.cos(a), Math.sin(a)); window.advanceTime(400); const o = JSON.parse(window.render_game_to_text()); if (o.status === 'levelup') window.__test.choose(1); }, i * 0.2);
  s = await state(page);
  check(s.mode === 'daily' && s.anomaly === 'dark', '今日のページ（まっくら）が動く');
  const leftover = await page.evaluate(() => { const g = window.__gameScene; return !!(g.gapWarn && g.s.t < g.gapWarn.until && g.s.t < 50); });
  check(!leftover, '前の回の群れの予告（矢印）が残っていない');
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(OUT, '06_daily_dark.png') });
  await page.evaluate(() => window.__test.finish('dead'));
  await waitScene(page, 'Result');
  const daily = (await page.evaluate(() => window.__test.save())).daily;
  check(daily.date === '2026-10-13' && daily.result, '今日のページの本番結果が記録される');

  // クリアした場合：「クリアのあと、どうなってほしい？」が出る
  await page.evaluate(() => window.__test.start('free', 4321));
  await waitScene(page, 'Game');
  await page.evaluate(() => window.__test.finish('clear'));
  await waitScene(page, 'Result');
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, '05b_result_clear.png') });
  const box2 = await page.locator('canvas').boundingBox();
  await page.mouse.click(box2.x + 360 * (box2.width / 720), box2.y + 905 * (box2.height / 1280));
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, '05c_after_clear_ask.png') });
  check(true, 'クリア後に「どうなってほしい？」の画面が開く（スクショで確認）');

  // ほかの画面
  for (const [key, file] of [['Shop', '07_shop'], ['Note', '08_note'], ['Settings', '09_settings'], ['Title', '10_title_after']]) {
    await page.evaluate((k) => window.__test.goto(k), key);
    await waitScene(page, key);
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(OUT, `${file}.png`) });
  }
  check(true, 'ふでばこ・ノート・せってい・タイトルが開く');

  // アクセス計測（GoatCounter）：テスト・自動操作・localhost・追跡拒否では送らない。送る中身に個人の情報がない
  {
    const r = await page.evaluate(async () => {
      const m = await import('./src/core/count.js');
      const base = { test: false, protocol: 'https:', hostname: 'steadystep-labs.github.io', webdriver: false, dnt: null, gpc: undefined };
      const url = new URL(m.buildCountUrl({ path: 'start-free', event: true, title: '自由帳を始めた' }));
      return {
        pub: m.shouldCount(base),
        test: m.shouldCount({ ...base, test: true }),
        local: m.shouldCount({ ...base, hostname: 'localhost' }),
        bot: m.shouldCount({ ...base, webdriver: true }),
        dnt: m.shouldCount({ ...base, dnt: '1' }),
        gpc: m.shouldCount({ ...base, gpc: true }),
        file: m.shouldCount({ ...base, protocol: 'file:' }),
        host: url.origin + url.pathname,
        keys: [...url.searchParams.keys()].sort().join(','),
        other: m.pagePath('html-classic.itch.zone'),
      };
    });
    check(r.pub && !r.test && !r.local && !r.bot && !r.dnt && !r.gpc && !r.file, '計測を送るのは公開版の普通のブラウザだけ（テスト・localhost・自動操作・追跡拒否では送らない）');
    check(r.host === 'https://rakugaki-yusha.goatcounter.com/count' && r.keys === 'e,p,rnd,t' && r.other === '/rakugaki/(other)', '計測で送るのはイベント名などだけ（' + r.keys + '）');
  }

  // 「あしたのゲームに足すものを送る」：Xの投稿画面（宛先つき・種類つき）が開く。通信はしない
  {
    const bx = await page.locator('canvas').boundingBox();
    const tap = (x, y) => page.mouse.click(bx.x + x * (bx.width / 720), bx.y + y * (bx.height / 1280));
    await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return {}; }; });
    await tap(360, 1190);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, '16_request_panel.png') });
    await tap(360, 500);
    await page.waitForTimeout(200);
    const opened = await page.evaluate(() => window.__opened);
    const text = opened[0] ? decodeURIComponent(new URL(opened[0]).searchParams.get('text') || '') : '';
    check(opened.length === 1 && opened[0].startsWith('https://x.com/intent/post?') && text.startsWith('@rakugaki_yusha ') && text.includes('【ぶき】'), '要望の送信でXの投稿画面（宛先・種類つき）が開く');
    await tap(360, 1160);
    await page.waitForTimeout(200);
    const share = await page.evaluate(async () => {
      const m = await import('./src/core/share.js');
      return m.buildShareText({ status: 'clear', time: 300, level: 12, mode: 'daily' }, { day: 1, anomalyName: 'まっくら', url: m.GAME_URL });
    });
    check(share.includes('あしたのゲームに増える') && share.includes('https://steadystep-labs.github.io/rakugaki/'), 'シェア文に売り（フック）と公開URLが入る');
  }

  // 再読み込みでセーブが残る
  const beforeReload = await page.evaluate(() => window.__test.save());
  await page.reload();
  await waitScene(page, 'Title');
  const reloaded = await page.evaluate(() => window.__test.save());
  check(reloaded.stats.runs === beforeReload.stats.runs && reloaded.stats.runs >= 3 && reloaded.ink === beforeReload.ink, `再読み込みしてもセーブが残る（${reloaded.stats.runs}回・インク${reloaded.ink}）`);

  // 壊れたセーブ → 前回の正常なセーブに戻る／なければ初期状態で起動
  await page.evaluate(() => localStorage.setItem('rakugaki.save', '{broken'));
  await page.reload();
  await waitScene(page, 'Title');
  const recovered = await page.evaluate(() => window.__test.save());
  check(recovered.version === 1, '壊れたセーブでも起動する（バックアップから復旧）');

  // 古い形式（version 0）の読み込み：今は移行処理がないので初期状態にフォールバックすること
  await page.evaluate(() => { localStorage.setItem('rakugaki.save', JSON.stringify({ version: 0, ink: 5 })); localStorage.removeItem('rakugaki.save.bak'); });
  await page.reload();
  await waitScene(page, 'Title');
  check((await page.evaluate(() => window.__test.save())).version === 1, '移行できない古いセーブでも起動する');

  check(page.errors.length === 0, `コンソールにエラーがない${page.errors.length ? '：' + page.errors.slice(0, 3).join(' / ') : ''}`);

  // ---------- PC横 ----------
  const pc = await newPage({ width: 1280, height: 800 });
  await pc.goto(`${BASE}/?test=1`);
  await waitScene(pc, 'Title');
  await pc.waitForTimeout(400);
  await pc.screenshot({ path: join(OUT, '11_pc_title.png') });
  // PCは窓いっぱいの横長になる
  const pcBox = await pc.locator('canvas').boundingBox();
  check(Math.round(pcBox.width) === 1280 && Math.round(pcBox.height) === 800, `PC：窓いっぱいの横長で表示される（${Math.round(pcBox.width)}×${Math.round(pcBox.height)}）`);

  // 画面の外（まわりの余白）までドラッグしても操作が切れない（とても横長の窓は、まわりに余白が出る）
  const wide = await newPage({ width: 2200, height: 800 });
  await wide.goto(`${BASE}/?test=1`);
  await waitScene(wide, 'Title');
  await wide.evaluate(() => window.__test.start('free', 7));
  await waitScene(wide, 'Game');
  const cb = await wide.locator('canvas').boundingBox();
  check(cb.x > 100, `とても横長の窓では、まわりに余白が出る（左 ${Math.round(cb.x)}px）`);
  const pcx = cb.x + cb.width / 2, pcy = cb.y + cb.height * 0.6;
  await wide.mouse.move(pcx, pcy);
  await wide.mouse.down();
  await wide.mouse.move(cb.x - 200, pcy, { steps: 10 });
  const joyOut = await wide.evaluate(() => window.__test.joy());
  await wide.mouse.move(cb.x - 200, cb.y + 5, { steps: 6 }); // 左の余白の上の方へ（窓の外にはイベントが来ない）
  const joyOut2 = await wide.evaluate(() => window.__test.joy());
  await wide.screenshot({ path: join(OUT, '11b_pc_drag_outside.png') });
  await wide.mouse.up();
  const joyUp = await wide.evaluate(() => window.__test.joy());
  check(joyOut && joyOut.id !== null && joyOut.x < -0.9, `PC：画面の外まで引っぱっても左へ進む（x=${joyOut?.x?.toFixed(2)}）`);
  check(joyOut2 && joyOut2.y < -0.3, `PC：画面の外で向きを変えても追いかける（y=${joyOut2?.y?.toFixed(2)}）`);
  check(joyUp && joyUp.id === null, 'PC：画面の外で離すとスティックが消える');
  // 押したまま大きく動かしても、中心がずれない（カーソルを勇者の上に戻すと止まる）
  const cx = cb.x + cb.width / 2, cy = cb.y + cb.height / 2;
  await wide.mouse.move(cx + 300, cy); await wide.mouse.down();
  await wide.mouse.move(cx + 600, cy + 250, { steps: 10 });
  await wide.mouse.move(cx - 500, cy - 200, { steps: 10 });
  await wide.mouse.move(cx, cy, { steps: 10 });
  const joyBack = await wide.evaluate(() => window.__test.joy());
  await wide.mouse.up();
  check(joyBack && Math.hypot(joyBack.x, joyBack.y) < 0.15, `PC：大きく動かしても中心がずれない（戻すと ${Math.hypot(joyBack?.x ?? 9, joyBack?.y ?? 9).toFixed(2)}）`);
  check(wide.errors.length === 0, `とても横長の窓でもエラーがない${wide.errors.length ? '：' + wide.errors.slice(0, 3).join(' / ') : ''}`);

  check(pc.errors.length === 0, `PCでもエラーがない${pc.errors.length ? '：' + pc.errors.slice(0, 3).join(' / ') : ''}`);

  // ---------- ホーム画面に追加（PWA） ----------
  // ページの中からは通信できない（CSP connect-src 'none'）ので、テスト側から読む
  const mfHref = await page.evaluate(() => document.querySelector('link[rel=manifest]')?.getAttribute('href'));
  const mfRes = await fetch(`${BASE}/${mfHref}`);
  const mf = { ok: mfRes.ok, json: await mfRes.json() };
  check(mf.ok && mf.json.display === 'fullscreen' && mf.json.start_url === './', 'ホーム画面用の設定（manifest）が読める・全画面で開く');
  const iconsOk = (await Promise.all([...mf.json.icons.map((i) => i.src), 'assets/app/apple-touch-icon.png'].map((src) => fetch(`${BASE}/${src}`).then((r) => r.ok)))).every(Boolean);
  check(iconsOk && mf.json.icons.some((i) => i.purpose === 'maskable'), 'ホーム画面用のアイコンがそろっている');
  await page.evaluate(() => window.__test.goto('Settings'));
  await waitScene(page, 'Settings');
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(OUT, '09b_settings_install.png') });

  // ---------- スマホ横・回転 ----------
  const land = await newPage({ width: 844, height: 390 }, { isMobile: true, hasTouch: true });
  await land.goto(`${BASE}/?test=1&date=2026-10-13`);
  await waitScene(land, 'Title');
  await land.waitForTimeout(400);
  await land.screenshot({ path: join(OUT, '17_land_title.png') });
  const landSize = await land.evaluate(() => [window.__gameScene ? 0 : 1, document.querySelector('canvas').width, document.querySelector('canvas').height]);
  check(landSize[1] > landSize[2], `スマホ横：横長の画面になる（${landSize[1]}×${landSize[2]}）`);
  await land.evaluate(() => window.__test.start('free', 3));
  await waitScene(land, 'Game');
  let landLv = false;
  for (let i = 0; i < 120 && !landLv; i++) {
    const st = JSON.parse(await land.evaluate((a) => { window.__test.input(Math.cos(a) * 0.85, Math.sin(a) * 0.85); window.advanceTime(400); return window.render_game_to_text(); }, i * 0.07));
    if (st.status === 'levelup') landLv = true;
  }
  await land.waitForTimeout(400);
  await land.screenshot({ path: join(OUT, '18_land_levelup.png') });
  const landUi = JSON.parse(await land.evaluate(() => window.render_game_to_text())).ui;
  check(landLv && landUi.levelUpOpen, 'スマホ横：レベルアップの選択画面が開く');
  await land.evaluate(() => window.__test.choose(0));
  // 遊んでいる途中で縦に回す → 組み直して、そのまま続けられる
  await land.setViewportSize({ width: 390, height: 844 });
  await land.waitForTimeout(600);
  const rot = await land.evaluate(() => { const c = document.querySelector('canvas'); return [c.width, c.height, window.__test.scene()]; });
  check(rot[0] === 720 && rot[1] === 1280 && rot[2] === 'Game', `回すと縦の画面に組み直される（${rot[0]}×${rot[1]}・${rot[2]}）`);
  for (let i = 0; i < 10; i++) await land.evaluate(() => { window.__test.input(-0.5, 0.5); window.advanceTime(400); const st = JSON.parse(window.render_game_to_text()); if (st.status === 'levelup') window.__test.choose(0); });
  await land.screenshot({ path: join(OUT, '19_rotated_game.png') });
  // もう一度横にして、結果画面・タイトルへ
  await land.setViewportSize({ width: 844, height: 390 });
  await land.waitForTimeout(600);
  await land.evaluate(() => window.__test.finish('dead'));
  await waitScene(land, 'Result');
  await land.waitForTimeout(500);
  await land.screenshot({ path: join(OUT, '20_land_result.png') });
  await land.setViewportSize({ width: 390, height: 844 });
  await land.waitForTimeout(600);
  check(await land.evaluate(() => window.__test.scene()) === 'Result', '結果画面で回しても結果画面のまま');
  check(land.errors.length === 0, `スマホ横・回転でもエラーがない${land.errors.length ? '：' + land.errors.slice(0, 3).join(' / ') : ''}`);

  // ---------- 実際のタップ操作（テスト用の差し込み口を使わない） ----------
  const real = await newPage({ width: 390, height: 844 }, { isMobile: true, hasTouch: true });
  await real.goto(`${BASE}/`);
  await real.waitForTimeout(3000);
  const box = await real.locator('canvas').boundingBox();
  const sx = box.width / 720, sy = box.height / 1280;
  await real.mouse.click(box.x + 360 * sx, box.y + 760 * sy); // 自由帳であそぶ
  await real.waitForTimeout(1200);
  await real.mouse.move(box.x + 360 * sx, box.y + 900 * sy);
  await real.mouse.down();
  await real.mouse.move(box.x + 430 * sx, box.y + 900 * sy, { steps: 5 });
  await real.waitForTimeout(1500);
  await real.mouse.up();
  await real.screenshot({ path: join(OUT, '12_real_input.png') });
  check(real.errors.length === 0, `実際の操作でもエラーがない${real.errors.length ? '：' + real.errors.slice(0, 3).join(' / ') : ''}`);
} catch (e) {
  failures.push(`例外: ${e.message}`);
  console.log('NG 例外', e);
} finally {
  await browser.close();
  server.close();
}

console.log(failures.length ? `SMOKE NG (${failures.length})` : 'SMOKE OK');
process.exit(failures.length ? 1 : 0);
