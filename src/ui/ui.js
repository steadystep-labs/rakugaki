// 画面の部品（文字・ボタン・紙の背景）。すべて手描き風にそろえる。

import { wobblyRect } from '../fx/doodle.js';
import { sfx, unlockAudio } from '../fx/audio.js';

export const FONT = 'Rakugaki, "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif';
// 画面の大きさ。縦は 720×1280 で固定。横（PC・横持ちのスマホ）は高さ 720・幅は窓に合わせる（main.js が決める）
// W・H は今の画面の大きさ（let なので、読む側にも変更が届く）。メニュー画面は縦の座標（PAGE_W×PAGE_H）で作る
export const PAGE_W = 720;
export const PAGE_H = 1280;
export let W = PAGE_W;
export let H = PAGE_H;
export function setScreen(w, h) { W = w; H = h; }
export const isLandscape = () => W > H;

// 窓の大きさから、ゲームの画面の大きさを決める
// 横の画面は、窓の1px（CSS）あたりの大きさを縦持ちのスマホ（390px幅に720）とそろえる。
// → 横持ちのスマホは高さ720のまま、PCは窓が大きいぶん引きの画面になり、引き伸ばしで絵が粗くならない
const PER_CSS_PX = 720 / 390;
export function screenSizeFor(vw, vh) {
  if (!vw || !vh || vw <= vh) return { w: PAGE_W, h: PAGE_H };
  const h = Math.round(Math.min(1200, Math.max(720, vh * PER_CSS_PX)));
  const w = Math.round(Math.min(h * 2.22, Math.max((h * 4) / 3, (h * vw) / vh)));
  return { w, h };
}

// 文字は画面の画素の細かさに合わせて描く（拡大して映しても粗くならないように）
const TEXT_RES = Math.min(2, Math.max(1, Math.ceil(globalThis.devicePixelRatio || 1)));

export function label(scene, x, y, str, size = 36, opts = {}) {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color: opts.color || '#2E3138',
    align: opts.align || 'center',
    lineSpacing: opts.lineSpacing ?? Math.round(size * 0.25),
    wordWrap: opts.wrap ? { width: opts.wrap, useAdvancedWrap: true } : undefined,
    padding: { top: 6, bottom: 6 },
    resolution: TEXT_RES,
  });
  t.setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
  return t;
}

// ボタン：指を離したときに反応する。押した瞬間に少し縮む。
export function button(scene, x, y, w, h, text, onTap, opts = {}) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (fill) => { g.clear(); wobblyRect(g, -w / 2, -h / 2, w, h, { fill, width: opts.width ?? 4, seed: opts.seed ?? text.length * 13 }); };
  draw(opts.fill ?? 0xffffff);
  const t = label(scene, 0, opts.sub ? -h * 0.13 : 0, text, opts.size || 38);
  c.add([g, t]);
  if (opts.sub) c.add(label(scene, 0, h * 0.24, opts.sub, opts.subSize || 24, { color: '#5A5F69' }));
  const zone = scene.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
  c.add(zone);
  let pressed = false;
  zone.on('pointerdown', (pointer) => {
    unlockAudio();
    // fireOnDown：押した瞬間に決定する（レベルアップの選択で、そのまま指を動かせるように）
    if (opts.fireOnDown) { if (!opts.disabled) { sfx.select(); onTap(pointer); } return; }
    pressed = true;
    scene.tweens.add({ targets: c, scale: 0.95, duration: 60 });
  });
  zone.on('pointerout', () => { if (pressed) { pressed = false; scene.tweens.add({ targets: c, scale: 1, duration: 90 }); } });
  zone.on('pointerup', () => {
    if (!pressed) return;
    pressed = false;
    scene.tweens.add({ targets: c, scale: 1, duration: 120, ease: 'Back.Out' });
    if (opts.disabled) return;
    sfx.select();
    onTap();
  });
  c.setDisabled = (d) => { opts.disabled = d; c.setAlpha(d ? 0.45 : 1); };
  if (opts.disabled) c.setAlpha(0.45);
  c.zone = zone;
  c.redraw = draw;
  return c;
}

// 方眼ノートの背景（画面に固定）。横の画面では、まわりの方眼（style.css）がそのまま見えるので隠す
export function paper(scene) {
  const t = scene.add.tileSprite(PAGE_W / 2, PAGE_H / 2, PAGE_W, PAGE_H, 'grid').setScrollFactor(0).setDepth(-10);
  scene.paperObj = t;
  return t;
}

// メニュー画面の並べ方。画面は縦の座標（720×1280）で作り、横のときだけ、縦の帯を左右の列に並べて映す。
// columns：列ごとの帯の一覧。例 [[[0, 640]], [[660, 1280]]] → 左の列に y0〜640、右の列に y660〜1280
// 列の中で帯は上から順に積む。列の高さが画面に入らなければ縮める（縦の画面では何もしない）
export function pageLayout(scene, columns, opts = {}) {
  if (opts.base) scene.basePage = columns;
  for (const cam of scene.pageCams || []) scene.cameras.remove(cam);
  scene.pageCams = [];
  const main = scene.cameras.main;
  if (!isLandscape()) {
    main.setViewport(0, 0, W, H).setZoom(1).setScroll(0, 0);
    if (scene.paperObj) scene.paperObj.setVisible(true);
    return;
  }
  if (scene.paperObj) scene.paperObj.setVisible(false);
  const colW = W / columns.length;
  columns.forEach((ranges, ci) => {
    const total = ranges.reduce((a, [y0, y1]) => a + (y1 - y0), 0);
    const zoom = Math.min(1.3, (colW - 24) / PAGE_W, (H - 24) / total);
    const x = colW * (ci + 0.5) - (PAGE_W * zoom) / 2;
    let y = (H - total * zoom) / 2;
    ranges.forEach(([y0, y1], ri) => {
      const vh = (y1 - y0) * zoom;
      const cam = ci === 0 && ri === 0 ? main : scene.cameras.add();
      cam.setViewport(Math.round(x), Math.round(y), Math.ceil(PAGE_W * zoom), Math.ceil(vh)).setZoom(zoom);
      cam.centerOn(PAGE_W / 2, (y0 + y1) / 2);
      if (cam !== main) scene.pageCams.push(cam);
      if (opts.fade) cam.fadeIn(160, 253, 254, 255);
      y += vh;
    });
  });
}

// 上に重ねる画面（パネル）を開いている間だけ、並べ方を変える。閉じたら元にもどす
export function overlayLayout(scene, container, columns) {
  pageLayout(scene, columns);
  container.once('destroy', () => { if (scene.sys.isActive()) pageLayout(scene, scene.basePage || [[[0, PAGE_H]]]); });
}

// 手描きの横線（見出しの下線など）
export function underline(scene, x, y, w, color = 0x2e3138, width = 4) {
  const g = scene.add.graphics();
  g.lineStyle(width, color, 1);
  g.beginPath();
  g.moveTo(x - w / 2, y + 1);
  g.lineTo(x - w / 6, y - 2);
  g.lineTo(x + w / 6, y + 2);
  g.lineTo(x + w / 2, y - 1);
  g.strokePath();
  return g;
}

// 画面に固定する（コンテナの中身も含めて）。中身がずれたまま固定されると、押せる位置がずれるため。
export function pin(obj) {
  obj.setScrollFactor(0);
  if (obj.list) obj.list.forEach(pin);
  return obj;
}

export function fadeTo(scene, key, data) {
  for (const cam of scene.cameras.cameras) if (cam !== scene.cameras.main) cam.fadeOut(160, 253, 254, 255);
  scene.cameras.main.fadeOut(160, 253, 254, 255);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}
