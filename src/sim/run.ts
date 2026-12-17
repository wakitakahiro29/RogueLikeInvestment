// 画面なしで何度も遊ばせて、止まらずに終わるかを見る：npm run sim -- runs=300 seed=1（player=おまかせ で選んだ人だけ）
// 中身は AI の代わりに、でたらめな下書きで作る。数字はバランスの目安にはならない
import { POLICIES } from './policies.ts';
import { play } from './play.ts';
import { readDb } from './load.ts';

const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`${k}=`))?.split('=')[1] ?? d);
const runs = arg('runs', 300), seed = arg('seed', 1);
const only = process.argv.find((a) => a.startsWith('player='))?.split('=')[1];
const db = readDb();
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

console.log(`runs=${runs} seed=${seed}`);
console.log(['player', '夢がかなう', 'かなった年齢（早い 1/4・まん中・遅い 1/4）', '破産', 'スコアの中央値'].join('\t'));
for (const p of POLICIES.filter((x) => !only || only.split(',').includes(x.name))) {
  const ends = Array.from({ length: runs }, (_, i) => play(db, seed + i, p).s.ending!);
  const won = ends.filter((e) => e.reached).map((e) => e.age).sort((a, b) => a - b);
  console.log([p.name, pct(won.length / runs), [0.25, 0.5, 0.75].map((q) => won[Math.floor(won.length * q)] ?? '—').join('・'), pct(ends.filter((e) => e.bankrupt).length / runs), median(ends.map((e) => e.score))].join('\t'));
}
