// 「今 効いていること」の一覧と、ストレスの内訳。裏で動いているものを、全部 player に見せる。
import type { Chip, Ctx } from './types.ts';
import { salaryTargets } from './effects.ts';
import { FACTOR_NAMES, FOREVER, HAPPY } from './rules.ts';
import { describe } from './describe.ts';
import { pct, signed } from './format.ts';
import { sources } from './stats.ts';

export interface Ongoing { label: string; chips: Chip[]; left: number | null } // left：あと何年（null はずっと）

export function ongoing(c: Ctx): Ongoing[] {
  const { s } = c, out: Ongoing[] = [];
  const left = (until: number) => (until >= FOREVER ? null : until - s.age);
  const put = (label: string, until: number, text: string, good: boolean | null) => {
    if (s.age < until) out.push({ label, left: left(until), chips: [{ text, tone: good === null ? 'plain' : good ? 'good' : 'bad' }] });
  };
  for (const x of s.shifts) put(x.label, x.until, Object.entries(x.add).map(([f, v]) => `${FACTOR_NAMES[f as 'keiki']} ${pct(v! / 100)}`).join('　'), null);
  for (const x of s.modifiers) put(x.label, x.until, (x.mod as { text?: string }).text ?? '', null);
  for (const x of s.salaryMults) if (salaryTargets(c, {}, null).length) put(x.label, x.until, `salary が ${Math.round(x.mult * 100)}%`, x.mult >= 1);
  for (const x of s.repeats) if (s.age < x.until - 1) out.push({ label: x.label, left: left(x.until)! - 1, chips: describe(c, x.effects, null).map((k) => ({ ...k, text: `毎年 ${k.text}` })) });
  for (const x of s.flows) put(x.label, x.until, `毎年 cash ${signed(x.amount * (x.indexed ? s.price : 1))}`, x.amount > 0);
  for (const x of s.livingAdds) put(x.label, x.until, `生活費 ${signed(x.amount * s.price)}`, x.amount < 0);
  for (const x of s.livingMults) put(x.label, x.until, `生活費 ${pct(x.mult - 1)}`, x.mult < 1);
  return out;
}

/** 幸福度が高い・低いと、毎年のストレスが動く */
export const happyStress = (happy: number) => (happy >= HAPPY.high ? -1 : happy <= HAPPY.low ? 1 : 0);

/** 毎年のストレスの増減と、その元 */
export function stressPerYear(c: Ctx): { name: string; n: number }[] {
  const list = sources(c, 'stress_per_year').map((x) => ({ name: x.name, n: Number(x.mod.value) }));
  for (const x of c.s.repeats) if (c.s.age < x.until - 1) for (const e of x.effects) if ('stress' in e) list.push({ name: x.label, n: e.stress });
  const n = happyStress(c.s.happy);
  if (n) list.push({ name: `幸福度 ${c.s.happy}`, n });
  return list;
}
