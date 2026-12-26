// ゲームの中身（sim）の単体テスト。ブラウザ不要で速い。
import { createSim, STEP } from '../src/core/sim.js';

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); console.log(`${cond ? 'OK ' : 'NG '} ${msg}`); };

function run(seed, seconds, { invincible = false, meta = {}, input = (f) => ({ x: Math.cos(f / 120), y: Math.sin(f / 150) }), onStep } = {}) {
  const sim = createSim({ seed, meta, collectEvents: true });
  const s = sim.state;
  for (let f = 0; f < seconds / STEP && (s.status === 'playing' || s.status === 'levelup'); f++) {
    if (s.status === 'levelup') { sim.choose(0); continue; }
    if (invincible) s.hero.hp = s.hero.maxHp;
    sim.step(input(f));
    const ev = sim.drainEvents();
    if (onStep) onStep(s, ev);
  }
  return s;
}

// 1. 同じシードなら同じ展開
const a = run(77, 60), b = run(77, 60);
check(a.hero.kills === b.hero.kills && Math.round(a.hero.x) === Math.round(b.hero.x), '同じシードなら同じ展開になる');

// 2. 終盤でも、倒した場所にしずくが出る（上限・取り逃しのバグの再発防止）
// 強化最大・広く動き回る＝倒すペースが速く、取り逃しも多い（しずくが上限に届く状況）
let lateKills = 0, lateDropsNearKills = 0, maxDrops = 0;
run(11, 300, {
  invincible: true,
  meta: { hp: 5, dmg: 5, spd: 5, range: 0, revive: 0 },
  input: (f) => ({ x: Math.cos(f / 50), y: Math.sin(f / 37) }),
  onStep: (s, ev) => {
    maxDrops = Math.max(maxDrops, s.drops.length);
    if (s.t < 200) return;
    for (const e of ev) {
      if (e.type !== 'kill' || e.enemy === 'boss') continue;
      lateKills++;
      if (s.drops.some((d) => (d.x - e.x) ** 2 + (d.y - e.y) ** 2 < 170 * 170)) lateDropsNearKills++;
    }
  },
});
const rate = lateKills ? lateDropsNearKills / lateKills : 0;
check(lateKills > 100 && rate > 0.95, `終盤（200秒〜）でも倒した場所にしずくが出る（${lateDropsNearKills}/${lateKills}、しずくの最大数 ${maxDrops}）`);

// 2b. しずくは出てすぐ吸われない（見える時間がある）
// 1本のシードだと Node の版による計算のわずかな差で展開が変わり、割合が大きく揺れるため、複数シードの平均で見る
const INSTANT_SEEDS = [21, 22, 23, 24, 25, 26, 27, 28];
const instantRates = INSTANT_SEEDS.map((seed) => {
  const lifetimes = [], born = new Map();
  run(seed, 260, {
    invincible: true,
    onStep: (s) => {
      if (s.t < 200) return;
      const ids = new Set();
      for (const d of s.drops) if (d.kind === 'xp') { ids.add(d.id); if (!born.has(d.id)) born.set(d.id, s.t); }
      for (const [id, t0] of born) if (!ids.has(id)) { lifetimes.push(s.t - t0); born.delete(id); }
    },
  });
  return { n: lifetimes.length, rate: lifetimes.filter((x) => x < 0.2).length / Math.max(1, lifetimes.length) };
});
const instant = instantRates.reduce((sum, r) => sum + r.rate, 0) / instantRates.length;
check(instantRates.every((r) => r.n > 50) && instant < 0.1, `終盤のしずくが出た瞬間に吸われない（0.2秒未満で消えた割合 平均${(instant * 100).toFixed(1)}%、10%未満。シードごと ${instantRates.map((r) => (r.rate * 100).toFixed(0)).join('/')}%）`);

// 3. 最初のレベルアップは10秒以内（動かなくても）
let firstLv = null;
run(5, 30, { input: () => ({ x: 0, y: 0 }), onStep: (s, ev) => { if (firstLv === null && ev.some((e) => e.type === 'levelup')) firstLv = s.t; } });
check(firstLv !== null && firstLv < 10, `最初のレベルアップが10秒以内（${firstLv?.toFixed(1)}秒）`);

// 4. ボスは5:00に出る
let bossAt = null;
run(9, 305, { invincible: true, onStep: (s, ev) => { if (bossAt === null && ev.some((e) => e.type === 'boss')) bossAt = s.t; } });
check(bossAt !== null && Math.abs(bossAt - 300) < 1, `ボスが5:00に出る（${bossAt?.toFixed(1)}秒）`);

// 5. わゴム：当たったあと、次の敵へはねる（同じ1本が2体以上に当たる）。はねる回数の上限は超えない
{
  const sim = createSim({ seed: 31 });
  const st = sim.state;
  st.weapons = [{ id: 'rubberBand', lv: 1, cd: 0, angle: 0 }];
  const hits = new Map();
  for (let f = 0; f < 60 / STEP; f++) {
    if (st.status === 'levelup') { sim.choose(0); continue; }
    st.hero.hp = st.hero.maxHp;
    for (const p of st.projectiles) if (p.weapon === 'rubberBand' && !hits.has(p.id)) hits.set(p.id, p.hit);
    sim.step({ x: 0, y: 0 });
  }
  const n = [...hits.values()].map((h) => h.size);
  const multi = n.filter((x) => x >= 2).length;
  check(n.length > 20 && multi > n.length * 0.3 && Math.max(...n) <= 5, `わゴムが次の敵へはねる（${multi}/${n.length}本が2体以上、最大${Math.max(...n)}体）`);
}

// 6. くるくるケシカス：まっすぐではなく回りこみ、それでも勇者のところに届く
{
  let reached = 0, minTurn = Infinity;
  for (let seed = 41; seed < 49; seed++) {
    const sim = createSim({ seed });
    const st = sim.state;
    st.weapons = [];
    let e = null, turn = 0, prev = 0;
    for (let f = 0; f < 12 / STEP; f++) {
      if (st.status === 'levelup') { sim.choose(0); st.weapons = []; continue; }
      st.hero.hp = st.hero.maxHp;
      if (!e && st.enemies.length) { e = st.enemies[0]; e.type = 'curl'; e.speed = 135; e.hp = 1e6; prev = Math.atan2(e.y, e.x); }
      st.enemies = e ? [e] : [];
      sim.step({ x: 0, y: 0 });
      if (!e) continue;
      if (Math.hypot(e.x - st.hero.x, e.y - st.hero.y) < 60) { reached++; break; }
      const a = Math.atan2(e.y - st.hero.y, e.x - st.hero.x);
      turn += Math.atan2(Math.sin(a - prev), Math.cos(a - prev)); prev = a;
    }
    minTurn = Math.min(minTurn, Math.abs(turn));
  }
  check(reached === 8 && minTurn > 0.5, `くるくるケシカスが回りこんで届く（${reached}/8、回りこみ最小${(minTurn * 57.3).toFixed(0)}度）`);
}

console.log(failures.length ? `SIM TEST NG (${failures.length})` : 'SIM TEST OK');
process.exit(failures.length ? 1 : 0);
