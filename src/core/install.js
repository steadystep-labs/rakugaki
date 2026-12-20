// ホーム画面に追加（PWA）。ブラウザが出す「インストール」の合図を取っておき、せってい画面のボタンで使う。
// 何も送らない・集めない（ブラウザ標準の機能を呼ぶだけ）。

let deferred = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { deferred = null; });
}

// ホーム画面から開いている（ブラウザの枠なし）か
export function isInstalled() {
  if (typeof window === 'undefined') return false;
  return !!(window.navigator.standalone || window.matchMedia?.('(display-mode: fullscreen), (display-mode: standalone)').matches);
}

// 追加を試す。ブラウザが追加の画面を出せたら true。出せなければ、手順の文を返す
export async function tryInstall() {
  if (deferred) {
    const e = deferred;
    deferred = null;
    e.prompt();
    const r = await e.userChoice.catch(() => null);
    return r && r.outcome === 'accepted' ? 'ありがとう！ホーム画面から開くと全画面になるよ' : true;
  }
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const inApp = /Line\/|FBAN|FBAV|Instagram|Twitter/i.test(ua);
  if (inApp) return 'いまはアプリの中のブラウザ。右上のメニューから\nSafariやChromeで開いてから追加してね';
  if (ios) return 'Safariの共有ボタン（□に↑）から\n「ホーム画面に追加」をえらんでね';
  return 'ブラウザのメニューから\n「ホーム画面に追加」（アプリをインストール）をえらんでね';
}
