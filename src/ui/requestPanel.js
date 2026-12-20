// 「あしたのゲームに足すものを送る」パネル。タイトルと結果画面から開く。
// 送るかどうかはプレイヤーが決める（Xの投稿画面を開くだけ。ゲームは何も集めない・送らない）。

import { label, button, overlayLayout, PAGE_W as W, PAGE_H as H } from './ui.js';
import { PALETTE } from '../content/colors.js';
import { REQUEST_KINDS, buildRequestText, xIntentUrl } from '../core/share.js';

export function openRequestPanel(scene) {
  const c = scene.add.container(0, 0).setDepth(60);
  const bg = scene.add.graphics();
  bg.fillStyle(PALETTE.paper, 0.98); bg.fillRect(0, 0, W, H);
  // 下の画面のボタンを押せないように、全面でタッチを受け止める
  const block = scene.add.zone(W / 2, H / 2, W, H).setInteractive();
  c.add([bg, block]);
  c.add(label(scene, W / 2, 170, 'あしたのゲームに\nなにを足す？', 54));
  c.add(label(scene, W / 2, 330,
    'えらぶと、Xの投稿画面がひらくよ。\nくろ（AI）が毎日読んで、ひとつ選んでゲームに足す。\n年表に名前（XのID）をのせてよければ「名前OK」と書いてね',
    22, { color: '#5A5F69' }));
  const status = label(scene, W / 2, 1050, '', 26, { color: '#2F6FE4' });
  const send = async (kind) => {
    const text = buildRequestText(kind);
    const w = window.open(xIntentUrl(text), '_blank', 'noopener');
    if (w) { status.setText('ありがとう！ Xの画面で書いて送ってね'); return; }
    try { await navigator.clipboard.writeText(text); status.setText('文字をコピーしたよ。Xに貼って送ってね'); } catch (e) { status.setText('うまく開けなかった'); }
  };
  REQUEST_KINDS.forEach((k, i) => {
    c.add(button(scene, W / 2, 500 + i * 128, 600, 110, k.label, () => send(k.id), { size: 36, sub: k.sub, subSize: 20, seed: 120 + i }));
  });
  c.add(status);
  c.add(button(scene, W / 2, 1160, 320, 90, 'とじる', () => c.destroy(), { size: 32, seed: 129 }));
  // 横の画面：左に見出しと説明、右に送るボタン
  overlayLayout(scene, c, [[[0, 430]], [[430, 1220]]]);
  return c;
}
