// event が起きた理由を、条件から文にする。個々の event のことは知らない。
import type { Cond, Ctx, EventDef, Holding } from './types.ts';
import { check } from './cond.ts';
import { defOf } from './derive.ts';
import { weightMult } from './events.ts';
import { pct } from './format.ts';
import { FACTOR_NAMES, HEALTH_BREAK } from './rules.ts';
import { stat } from './stats.ts';

const CHOSEN = new Set(['work', 'family', 'life', 'money', 'chance']);
const REASON: Record<string, (c: Ctx, v: any, self: Holding | null) => string[]> = {
  stress: (c, v) => [v.min !== undefined ? `ストレスが ${c.s.stress} あるから（${v.min} 以上で起きる）` : `ストレスが ${c.s.stress} と低いから`],
  happy: (c) => [`幸福度が ${c.s.happy} だから`],
  stress_at_least_threshold: (c, v) => [`ストレスが ${c.s.stress} まで上がったから（${stat(c, v, HEALTH_BREAK)} 以上で起きる）`],
  last_factor: (c, v) => Object.keys(v).map((f) => `去年の${FACTOR_NAMES[f as 'keiki']}が ${pct((c.s.lastFactors?.[f as 'keiki'] ?? 0) / 100)} だったから`),
  factor_this_year: (c, v) => Object.keys(v).map((f) => `今年の${FACTOR_NAMES[f as 'keiki']}が ${pct((c.s.thisFactors?.[f as 'keiki'] ?? 0) / 100)} だったから`),
  era: (_c, v) => [v.length === 1 ? `${v[0]}の時代だから` : `${v.join('・')}の時代に来る話だから`],
  has: (c, v, self) => (v.asset === self?.id || v.count?.max !== undefined ? [] : [`「${c.db.asset.get(v.asset)!.name}」があるから`]),
  has_skill: (c, v) => [`スキル「${c.db.skill.get(v)!.name}」があるから`],
  asset_worth: (c, v) => [`「${c.db.asset.get(v.asset)!.name}」をたくさん持っているから`],
  cash: (_c, v) => [v.max !== undefined ? 'cash が少ないから' : 'cash に余裕があるから'],
  age: (c, v) => (v.min !== undefined && v.min === v.max ? [`${c.s.age} 歳になったから`] : []),
  // 役職で年齢が変わるような「どれか」は、当てはまったものだけを見る
  any: (c, v, self) => { const hit = v.find((x: Cond) => check(c, x, self)); return hit ? reasons(c, hit, self) : []; },
  all: (c, v, self) => v.flatMap((x: Cond) => reasons(c, x, self)),
};
const reasons = (c: Ctx, cond: Cond | undefined, self: Holding | null): string[] =>
  Object.entries(cond ?? {}).flatMap(([k, v]) => REASON[k]?.(c, v, self) ?? []);

export function why(c: Ctx, e: EventDef, self: Holding | null): string {
  const holds = self ? `「${defOf(c, self).name}」` : '', found = reasons(c, e.cond, self);
  const owner = self && !found.some((x) => x.startsWith(holds)) ? [`${holds}を持っているから`] : [];
  // 自分で選んだ道の event は、「仕事があるから」のような当たり前の前提を理由に出さない
  const list = [...new Set([...owner, ...found.filter((x) => !CHOSEN.has(e.pile) || self || !x.startsWith('「'))])].slice(0, 3);
  const p = e.chance === undefined ? '' : `毎年 ${Math.round(Math.min(1, e.chance * weightMult(c, e)) * 1000) / 10}% の確率`;
  if (e.pile === 'trial') return `${c.s.age} 歳は「大きな出費」の年だから`;
  if (e.pile === 'world') return `だれにでも起きる（${p}）`;
  if (!list.length) return p && `たまたま（${p}）`;
  return list.join('、') + (p && `（${p}）`);
}
