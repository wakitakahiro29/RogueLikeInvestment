// 分かれ道の map。1 段 ＝ 1 年。節目の段は必ず 1 つの node にまとまる。
import type { Db, GameMap, MapNode } from './types.ts';
import { ACT_YEARS, MARKET_YEARS, NODE_TYPES, START_AGE } from './rules.ts';
import { stream, weighted } from './rng.ts';

export const milestoneAt = (db: Db, age: number) => db.events.find((e) => e.pile === 'milestone' && e.age === age) ?? null;

/** 大きな出費が来る年か。何が来るかは、着いてから決まる */
export const isTrial = (db: Db, age: number) => db.events.some((e) => e.pile === 'trial' && e.age === age);

/** 必ず取引所を通る年。時代が変わったすぐあとと、期の終わりが近づいたころ */
function marketRows(db: Db, act: number): number[] {
  const busy = (i: number) => { const age = START_AGE + (act - 1) * ACT_YEARS + i; return !!milestoneAt(db, age) || isTrial(db, age); };
  return MARKET_YEARS.map((i) => { const step = i === 0 ? 1 : -1; while (busy(i)) i += step; return i; });
}

export function makeMap(db: Db, seed: number, act: number): GameMap {
  const r = stream(seed, 'map', act);
  const rows: MapNode[][] = [];
  let wide = true;
  const fixed = marketRows(db, act);
  for (let i = 0; i < ACT_YEARS; i++) {
    const age = START_AGE + (act - 1) * ACT_YEARS + i;
    if (milestoneAt(db, age)) { rows.push([{ type: 'milestone', next: [] }]); wide = true; continue; }
    if (isTrial(db, age)) { rows.push([{ type: 'trial', next: [] }]); wide = true; continue; }
    if (fixed.includes(i)) { rows.push([{ type: 'market', next: [] }]); wide = true; continue; }
    const decade = Math.floor(age / 10) - 2;
    const types = Object.keys(NODE_TYPES);
    const row: MapNode[] = [];
    for (let k = 0; k < (wide ? 3 : 2); k++) {
      const type = weighted(r, types.filter((t) => !row.some((n) => n.type === t)), (t) => NODE_TYPES[t].weights[decade])!;
      row.push({ type, next: [] });
    }
    rows.push(row);
    wide = !wide;
  }
  link(rows);
  return { act, rows };
}

/** AI が中身を作る版の map。期の 1 年目と 6 年目は取引所、9 年目は夢の event（1 マス）。ほかの年は、作った event を 2 つまで並べる */
export const DREAM_ROW = 8;
export function makeActMap(act: number, road: string[], dreamEvent: string | null): GameMap {
  const rows: MapNode[][] = [];
  const free = [...Array(ACT_YEARS).keys()].filter((i) => !MARKET_YEARS.includes(i) && !(dreamEvent && i === DREAM_ROW));
  // まず 1 年に 1 つずつ、余れば前の年から 2 つ目を置く
  const count = new Map(free.map((i, k) => [i, (k < road.length ? 1 : 0) + (k < road.length - free.length ? 1 : 0)]));
  let next = 0;
  for (let i = 0; i < ACT_YEARS; i++) {
    if (MARKET_YEARS.includes(i)) rows.push([{ type: 'market', next: [] }]);
    else if (dreamEvent && i === DREAM_ROW) rows.push([{ type: 'dream', event: dreamEvent, next: [] }]);
    else {
      const n = count.get(i)!;
      rows.push(n ? road.slice(next, next + n).map((event) => ({ type: 'made', event, next: [] })) : [{ type: 'rest', next: [] }]);
      next += n;
    }
  }
  link(rows);
  return { act, rows };
}
function link(rows: MapNode[][]) {
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = rows[i].length, b = rows[i + 1].length;
    rows[i].forEach((n, k) => {
      if (a === 1 || b === 1) n.next = rows[i + 1].map((_, j) => j);
      else n.next = (a > b ? [k - 1, k] : [k, k + 1]).filter((j) => j >= 0 && j < b);
    });
  }
}
