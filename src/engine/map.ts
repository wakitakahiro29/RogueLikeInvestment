// map。1 段 ＝ 1 年。ほぼ 1 本道で、ところどころ 2 つに分かれて、次の年にすぐ合流する。中身（event）は AI が期ごとに作る
import type { GameMap, MapNode } from './types.ts';
import { ACT_YEARS, MARKET_YEARS } from './rules.ts';

/** 期の map。期の 1 年目と 6 年目は取引所、9 年目は夢の event。ほかの年は、作った event を 1 つずつ置く（足りなければ休み）。
 * 余った event は、1 年おきの年に 2 つ目として置く（その年が分かれ道になり、次の年に合流する） */
export const DREAM_ROW = 8;
export function makeActMap(act: number, road: string[], dreamEvent: string | null): GameMap {
  const rows: MapNode[][] = [];
  const free = [...Array(ACT_YEARS).keys()].filter((i) => !MARKET_YEARS.includes(i) && !(dreamEvent && i === DREAM_ROW));
  const extra = Math.max(0, road.length - free.length);
  const twice = [...free.filter((_, k) => k % 2 === 0), ...free.filter((_, k) => k % 2 === 1)].slice(0, extra); // 分かれ道は、まず 1 年おきに
  const count = new Map(free.map((i, k) => [i, (k < road.length ? 1 : 0) + (twice.includes(i) ? 1 : 0)]));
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
/** AI が使えなかった期の map。取引所と休みだけ */
export const quietMap = (act: number): GameMap => makeActMap(act, [], null);

function link(rows: MapNode[][]) {
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = rows[i].length, b = rows[i + 1].length;
    rows[i].forEach((n, k) => {
      if (a === 1 || b === 1) n.next = rows[i + 1].map((_, j) => j);
      else n.next = (a > b ? [k - 1, k] : [k, k + 1]).filter((j) => j >= 0 && j < b);
    });
  }
}
