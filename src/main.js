import * as Phaser from '../vendor/phaser.esm.min.js';
import { BootScene } from './scenes/BootScene.js';
import { TitleScene } from './scenes/TitleScene.js';
import { GameScene } from './scenes/GameScene.js';
import { ResultScene } from './scenes/ResultScene.js';
import { ShopScene } from './scenes/ShopScene.js';
import { NoteScene } from './scenes/NoteScene.js';
import { SettingsScene } from './scenes/SettingsScene.js';
import { installTestHooks } from './test/hooks.js';

// 画面の外（ゲームのまわりの余白）にドラッグしても操作が切れないよう、入力は #game 全体で受け取る
const host = document.getElementById('game');

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 720,
  height: 1280,
  backgroundColor: '#FDFEFF',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true },
  input: { activePointers: 3, mouse: { target: host }, touch: { target: host } },
  disableContextMenu: true,
  banner: false,
  scene: [BootScene, TitleScene, GameScene, ResultScene, ShopScene, NoteScene, SettingsScene],
});

// まわりの余白にも方眼をつづける（ゲームの方眼と同じ大きさのマスにする）
const fitPaper = () => {
  const rect = game.canvas?.getBoundingClientRect();
  if (!rect || !rect.width) return;
  const cell = (48 * rect.width) / 720;
  host.style.setProperty('--cell', `${cell}px`);
  host.style.setProperty('--line', `${Math.max(1, cell / 24)}px`);
  host.style.setProperty('--thin', `${Math.max(0.5, cell / 48)}px`);
  host.style.setProperty('--ox', `${rect.left + rect.width / 2}px`);
  host.style.setProperty('--oy', `${rect.top}px`);
};
game.events.once('ready', fitPaper);
game.scale.on('resize', fitPaper);
window.addEventListener('resize', () => requestAnimationFrame(fitPaper));

installTestHooks(game);
