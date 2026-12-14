// 画面なしで何度も遊ばせて、バランスを測る：npm run sim -- runs=2000 seed=1（player=預金だけ,分散 で選んだ人だけ）
import { POLICIES } from './policies.ts';
import { play } from './play.ts';
import { readDb } from './load.ts';

const arg = (k: string, d: number) => Number(process.argv.find((a) => a.startsWith(`${k}=`))?.split('=')[1] ?? d);
const runs = arg('runs', 1000), seed = arg('seed', 1);
const only = process.argv.find((a) => a.startsWith('player='))?.split('=')[1];
const db = readDb();
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

console.log(`runs=${runs} seed=${seed}`);
console.log(['player', '80歳まで', '破産の中央値', '20代', '30代', '40代', '50代', '60代', '70代', '余裕の中央値', 'スコアの中央値'].join('\t'));
for (const p of POLICIES.filter((x) => !only || only.split(',').includes(x.name))) {
  const ends = Array.from({ length: runs }, (_, i) => play(db, seed + i, p).s.ending!);
  const alive = ends.filter((e) => e.survived), dead = ends.filter((e) => !e.survived).map((e) => e.age);
  const decade = (d: number) => pct(dead.filter((a) => Math.floor(a / 10) === d).length / runs);
  console.log([p.name, pct(alive.length / runs), median(dead), ...[2, 3, 4, 5, 6, 7].map(decade),
    `${median(alive.map((e) => e.yoyu)).toFixed(0)}年`, median(ends.map((e) => e.score)).toFixed(0)].join('\t'));
}
