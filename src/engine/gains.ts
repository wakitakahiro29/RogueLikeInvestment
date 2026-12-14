// 決算の値動きを「ファクターの分」と「個別の分」に分け、どの資産から来たかを集める
import type { Factor, MtmRow } from './types.ts';
import { FACTORS } from './rules.ts';

export interface Gain { net: number; from: { name: string; amount: number }[] }
export interface Gains { factors: Partial<Record<Factor, Gain>>; own: Gain; net: number }

function collect(list: { name: string; amount: number }[]): Gain {
  const m = new Map<string, number>();
  for (const x of list) m.set(x.name, (m.get(x.name) ?? 0) + x.amount);
  const from = [...m].map(([name, amount]) => ({ name, amount })).filter((x) => Math.abs(x.amount) >= 0.5)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  return { net: list.reduce((a, x) => a + x.amount, 0), from };
}

/** ファクターの分のほかは全部「個別」：固定の増減、ぶれ、スキル */
export function splitGains(rows: MtmRow[]): Gains {
  const by = (r: MtmRow, f: Factor) => r.parts.reduce((a, p) => a + (p.factor === f ? p.pct * r.base : 0), 0);
  const factors: Gains['factors'] = {};
  for (const f of FACTORS) {
    const g = collect(rows.map((r) => ({ name: r.name, amount: by(r, f) })));
    if (g.from.length) factors[f] = g;
  }
  const own = collect(rows.map((r) => ({ name: r.name, amount: r.diff - FACTORS.reduce((a, f) => a + by(r, f), 0) })));
  return { factors, own, net: rows.reduce((a, r) => a + r.diff, 0) };
}
