// 1 つの人生を年ごとに書き出す：node src/sim/trace.ts seed=1 player=適当
import { POLICIES } from './policies.ts';
import { play } from './play.ts';
import { readDb } from './load.ts';
import { num, signed } from '../engine/format.ts';

const arg = (k: string) => process.argv.find((a) => a.startsWith(`${k}=`))?.split('=')[1];
const p = POLICIES.find((x) => x.name === (arg('player') ?? '適当'))!;
let last = -1;
const g = play(readDb(), Number(arg('seed') ?? 1), p, (x) => {
  const { report: r } = x.s;
  if (x.s.phase !== 'settlement' || !r || r.age === last) return;
  last = r.age;
  const ev = x.s.log.filter((l) => l.age === r.age).map((l) => x.db.event.get(l.event)!.name + (l.option ? `→${l.option}` : '')).join(' / ');
  console.log(`${r.age}歳 cash ${num(r.cashBefore)} → ${num(r.cashAfter)} 資産額 ${num(r.assetAfter)} ストレス ${x.s.stress} 生活費 ${num(r.livingCost)}${r.crash ? ' 大暴落' : ''}`);
  console.log(`   ${ev}`);
  console.log(`   ${r.items.map((i) => `${i.label}${signed(i.amount)}`).join(' ')}`);
});
console.log(g.s.ending);
