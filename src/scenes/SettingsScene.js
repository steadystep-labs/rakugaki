import * as Phaser from '../../vendor/phaser.esm.min.js';
import { label, button, paper, underline, fadeTo, pageLayout, PAGE_W as W } from '../ui/ui.js';
import { app, persist } from '../state.js';
import { defaultSave } from '../core/save.js';
import { setSoundEnabled } from '../fx/audio.js';
import { isInstalled, tryInstall } from '../core/install.js';

export class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }

  create() {
    this.cameras.main.fadeIn(160, 253, 254, 255);
    paper(this);
    label(this, W / 2, 130, 'せってい', 80);
    underline(this, W / 2, 190, 300, 0x2f6fe4, 6);
    this.layer = this.add.container(0, 0);
    this.confirmReset = false;
    this.draw();
    // 全画面のオン・オフが変わったら表示を直す（窓の形が同じだと画面は組み直されないため）
    const redraw = () => this.draw();
    this.scale.on('enterfullscreen', redraw);
    this.scale.on('leavefullscreen', redraw);
    this.events.once('shutdown', () => { this.scale.off('enterfullscreen', redraw); this.scale.off('leavefullscreen', redraw); });
    // ホーム画面に追加（ブラウザの枠なしの全画面で遊べる）。すでにホーム画面から開いていれば出さない
    if (!isInstalled()) {
      const hint = label(this, W / 2, 975, '', 22, { color: '#2F6FE4' });
      button(this, W / 2, 905, 560, 86, 'ホーム画面に追加（全画面で遊べる）', async () => {
        const r = await tryInstall();
        if (typeof r === 'string') hint.setText(r);
      }, { size: 28, fill: 0xeef4fd, seed: 95 });
    }
    label(this, W / 2, 1035, '実況・配信・動画の投稿は自由です（連絡不要・収益化OK）', 24, { color: '#2F6FE4' });
    label(this, W / 2, 1100, 'セーブはこの端末の中だけに保存されます。\n名前などの個人情報は一切あつかいません。', 24, { color: '#8A8F98' });
    button(this, W / 2, 1195, 380, 90, 'もどる', () => fadeTo(this, 'Title'), { size: 36 });
    // 横の画面：左に見出し・ホーム画面に追加・説明・もどる、右に切りかえ
    pageLayout(this, [[[0, 240], [855, 1245]], [[240, 852]]], { base: true, fade: true });
  }

  draw() {
    this.layer.removeAll(true);
    const st = app.save.settings;
    const rows = [
      ['sound', '音', st.sound],
      ['shake', '画面のゆれ', st.shake],
      ['flash', '光る演出', st.flash],
    ];
    // 全画面（ブラウザの全画面機能。使えない端末＝iPhoneのSafariなどでは出さない）
    if (this.scale.fullscreen.available) rows.push(['fullscreen', '全画面', this.scale.isFullscreen]);
    rows.forEach(([key, name, on], i) => {
      const y = 310 + i * (rows.length > 3 ? 125 : 150);
      this.layer.add(label(this, 90, y, name, 40, { originX: 0 }));
      this.layer.add(button(this, W - 190, y, 220, 100, on ? 'オン' : 'オフ', () => this.toggle(key), { size: 36, fill: on ? 0xeef4fd : 0xffffff, seed: 60 + i }));
    });
    const resetText = this.confirmReset ? 'ほんとうに消す？（もう一度押す）' : 'セーブデータを消す';
    this.layer.add(button(this, W / 2, 795, 560, 90, resetText, () => this.reset(), { size: 30, seed: 90 }));
  }

  toggle(key) {
    if (key === 'fullscreen') { this.scale.toggleFullscreen(); return; } // 画面の大きさが変わると、この画面は組み直される
    app.save.settings[key] = !app.save.settings[key];
    if (key === 'sound') setSoundEnabled(app.save.settings.sound);
    persist();
    this.draw();
  }

  reset() {
    if (!this.confirmReset) { this.confirmReset = true; this.draw(); return; }
    const settings = app.save.settings;
    app.save = defaultSave();
    app.save.settings = settings;
    persist();
    this.confirmReset = false;
    this.draw();
  }
}
