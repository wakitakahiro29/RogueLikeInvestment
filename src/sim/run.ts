// 画面なしで何度も遊ばせて、バランスを測る：npm run sim -- runs=2000 seed=1（player=預金だけ,分散 で選んだ人だけ。made=1 で、でたらめに作った event・資産・スキルを期ごとに混ぜる。ai=1 で、中身を全部 AI が作る版を、でたらめな中身で遊ぶ）
import { POLICIES } from './policies.ts';
import { play } from './play.ts';
import { readDb } from './load.ts';

const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`${k}=`))?.split('=')[1] ?? d);
const runs = arg('runs', 1000), seed = arg('seed', 1), made = arg('made', 0), ai = arg('ai', 0) > 0;
const only = process.argv.find((a) => a.startsWith('player='))?.split('=')[1];
const db = readDb();
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

console.log(`runs=${runs} seed=${seed}${made ? ` made=${made}` : ''}${ai ? ' ai' : ''}`);
console.log(['player', ai ? '夢がかなう' : '1 億に届く', '届いた年齢（早い 1/4・まん中・遅い 1/4）', '破産', '破産の年齢の中央値', 'スコアの中央値'].join('\t'));
for (const p of POLICIES.filter((x) => !only || only.split(',').includes(x.name))) {
  const ends = Array.from({ length: runs }, (_, i) => play(db, seed + i, p, undefined, made, ai).s.ending!);
  const won = ends.filter((e) => e.reached).map((e) => e.age).sort((a, b) => a - b), dead = ends.filter((e) => e.bankrupt).map((e) => e.age);
  console.log([p.name, pct(won.length / runs), [0.25, 0.5, 0.75].map((q) => won[Math.floor(won.length * q)] ?? '—').join('・'), pct(dead.length / runs), median(dead), median(ends.map((e) => e.score))].join('\t'));
}
