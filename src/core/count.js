// アクセスの計測（GoatCounter・Cookieなし）。遊んだ人数を数えるためだけに使う。
// - 外部スクリプトは読み込まない。公式の「計測用の画像（/count）」を1枚読むだけ（CSPは img-src に1か所だけ許可）
// - 送るのは「ページ・イベントの名前」「どこから来たか（リファラ）」「画面の大きさ」だけ。セーブの中身・名前・IDは送らない
// - GoatCounter側も IP と User-Agent を保存しない（8時間だけメモリで同じ人かを判定）https://www.goatcounter.com/help/sessions
// - 送らない場合：テスト（?test=1）・自分のPC（localhost など）・自動操作のブラウザ・「追跡しないで」の設定がある人

// 変えるときは index.html のCSP（img-src）と tools/check.mjs の許可URLもいっしょに変える
export const GC_CODE = 'rakugaki-yusha';
export const GC_ENDPOINT = 'https://rakugaki-yusha.goatcounter.com/count';
const FIRST_KEY = 'rakugaki.firstPlayCounted';

export function shouldCount(env) {
  if (!GC_CODE) return false;
  if (env.test) return false;
  if (!/^https?:$/.test(env.protocol)) return false;
  if (/^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost|.*\.test)$/.test(env.hostname)) return false;
  if (env.webdriver) return false;
  if (env.dnt === '1' || env.gpc === true) return false;
  return true;
}

// 公開版（GitHub Pages）以外で遊ばれたとき（itch.io など）は、場所を分けて数える
export function pagePath(hostname) {
  return hostname === 'steadystep-labs.github.io' ? '/rakugaki/' : '/rakugaki/(other)';
}

export function buildCountUrl({ path, event = false, title = '', referrer = '', screen = '' }) {
  const q = new URLSearchParams();
  q.set('p', path);
  if (event) q.set('e', 'true');
  if (title) q.set('t', title);
  if (referrer) q.set('r', referrer);
  if (screen) q.set('s', screen);
  q.set('rnd', Math.random().toString(36).slice(2, 8));
  return `${GC_ENDPOINT}?${q.toString()}`;
}

function env() {
  const params = new URLSearchParams(location.search);
  return {
    test: params.has('test'),
    protocol: location.protocol,
    hostname: location.hostname,
    webdriver: !!navigator.webdriver,
    dnt: navigator.doNotTrack || globalThis.doNotTrack,
    gpc: navigator.globalPrivacyControl,
  };
}

function send(opts) {
  try {
    if (!shouldCount(env())) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer-when-downgrade';
    img.src = buildCountUrl(opts);
  } catch (e) { /* 計測に失敗してもゲームには影響させない */ }
}

// ページを開いた
export function countPageview() {
  const sameSite = document.referrer && new URL(document.referrer).host === location.host;
  send({
    path: pagePath(location.hostname),
    title: 'らくがき勇者',
    referrer: sameSite ? '' : document.referrer,
    screen: `${screen.width},${screen.height},${devicePixelRatio || 1}`,
  });
}

// ゲームを始めた（mode：free / daily）。この端末で初めて始めたときは first-play も送る（通算の人数の目安）
export function countGameStart(mode, totalRuns) {
  send({ path: `start-${mode === 'daily' ? 'daily' : 'free'}`, event: true, title: mode === 'daily' ? '今日のページを始めた' : '自由帳を始めた' });
  try {
    if (localStorage.getItem(FIRST_KEY)) return;
    localStorage.setItem(FIRST_KEY, '1');
    if (totalRuns === 0) send({ path: 'first-play', event: true, title: 'この端末で初めて遊んだ' });
  } catch (e) { /* localStorage が使えない環境では数えない */ }
}
