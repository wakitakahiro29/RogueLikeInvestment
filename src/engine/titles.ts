// スコアと称号
import type { Ctx, Ending } from './types.ts';
import { check } from './cond.ts';
import { GOAL, scoreOf } from './rules.ts';
import { reached as goalReached } from './dream.ts';

/** 「一度でも当てはまれば取れる」称号を、毎年見る */
export function watchTitles(c: Ctx) {
  for (const t of c.db.lives) if (t.timing === 'ever' && !c.s.everTitles.includes(t.id) && check(c, t.cond, null)) c.s.everTitles.push(t.id);
}

export function makeEnding(c: Ctx): Ending {
  const { s, db } = c;
  const bankrupt = s.report!.bankrupt, reached = !bankrupt && goalReached(c, s.report!.goalAfter);
  const best = Math.max(0, s.report!.goalAfter, ...s.history.map((h) => h.cash + h.assets - h.debt));
  const won = db.lives.filter((t) => (t.timing === 'ever' ? s.everTitles.includes(t.id) : check(c, t.cond, null)));
  const real = won.filter((t) => t.rarity > 0);
  const titles = (real.length ? real : won).sort((a, b) => b.rarity - a.rarity);
  return {
    age: reached ? s.report!.age : s.age, reached, bankrupt, best, score: scoreOf(reached, s.report!.age, s.dream ? s.best ?? 0 : best / GOAL),
    endingName: db.endings.find((t) => check(c, t.cond, null))?.name ?? '', lifeName: titles[0]?.name ?? '', titles: titles.map((t) => t.id),
  };
}
