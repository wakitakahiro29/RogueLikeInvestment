// スコアと称号
import type { Ctx, Ending } from './types.ts';
import { check, netWorth, yoyuYears } from './cond.ts';
import { yoyuBonus } from './rules.ts';

/** 「一度でも当てはまれば取れる」称号を、毎年見る */
export function watchTitles(c: Ctx) {
  for (const t of c.db.lives) if (t.timing === 'ever' && !c.s.everTitles.includes(t.id) && check(c, t.cond, null)) c.s.everTitles.push(t.id);
}

export function makeEnding(c: Ctx, survived: boolean): Ending {
  const { s, db } = c;
  const yoyu = survived ? yoyuYears(c) : 0;
  const bonus = yoyuBonus(yoyu);
  const won = db.lives.filter((t) => (t.timing === 'ever' ? s.everTitles.includes(t.id) : check(c, t.cond, null)));
  const real = won.filter((t) => t.rarity > 0);
  const titles = (real.length ? real : won).sort((a, b) => b.rarity - a.rarity);
  return {
    age: s.age, survived, net: netWorth(c), livingCost: s.report!.livingCost, yoyu, bonus, score: s.age + bonus,
    endingName: db.endings.find((t) => check(c, t.cond, null))?.name ?? '', lifeName: titles[0]?.name ?? '', titles: titles.map((t) => t.id),
  };
}
