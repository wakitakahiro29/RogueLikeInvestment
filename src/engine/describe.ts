// 効果を、画面に出す短い札（chip）にする。選ぶ前の見込みと、選んだあとの結果の両方で使う。
import type { Chip, Ctx, Effect, Holding, Tone } from './types.ts';
import { assetTotal, debtOf, defOf } from './derive.ts';
import { check } from './cond.ts';
import { money, number } from './expr.ts';
import { cashAmount, downMult, newProp, salaryPct, salaryTargets, sellAmount, stressChange, targets } from './effects.ts';
import { FACTOR_NAMES } from './rules.ts';
import { assetChips, outlookNow, sample } from './outlook.ts';
import { pct, signed, num } from './format.ts';

const tone = (n: number): Tone => (n > 0 ? 'good' : n < 0 ? 'bad' : 'plain');
const years = (y?: number) => (!y || y >= 60 ? '毎年 ' : y === 1 ? '今年 ' : `${y} 年間 毎年 `);

export function propText(c: Ctx, key: string, v: any): string {
  const named = c.db.propValues[key]?.[String(v)];
  if (named) return named;
  if (typeof v === 'number') return key === 'share' || key === 'occupancy' ? `${Math.round(v * 100)}%` : num(c.db.propMoney.includes(key) ? v * c.s.price : v);
  return String(v);
}
const isRandom = (x: any) => !!x && typeof x === 'object' && ('random_choice' in x || 'random' in x);

type D = (c: Ctx, e: Effect, self: Holding | null) => Chip[];
const one = (text: string, t: Tone): Chip[] => [{ text, tone: t }];
const each = (c: Ctx, t: any, self: Holding | null, f: (h: Holding) => Chip[]) => targets(c, t, self).flatMap(f);
const hidden: D = () => [];
/** 手放すと、毎年の何がなくなるか */
const lost = (c: Ctx, h: Holding): Chip[] => assetChips(c, defOf(c, h), h).filter((x) => x.group !== 'capital').map((x) => ({ text: `なくなる：${x.text}`, tone: 'plain' }));
/** いくつかの札を 1 つの文にまとめる。良いか悪いかは、ほかの色と混ざらなければ引き継ぐ */
function join(list: Chip[], head: string): Chip {
  const tones = [...new Set(list.map((x) => x.tone).filter((t) => t === 'good' || t === 'bad'))];
  return { text: `${head}${list.map((x) => x.text).join('、') || '何もなし'}`, tone: tones.length === 1 ? tones[0] : 'plain' };
}
/** 確率。割り切れないときは「約」を付けず、整数に丸める */
const chanceText = (p: number) => `${p < 0.1 ? Math.round(p * 1000) / 10 : Math.round(p * 100)}%`;

/** エンジンが読む flag（schema 12 章）の説明 */
const FLAG_TEXT: Record<string, (v: any) => string> = { work_until: (v) => `${v} 歳まで salary が出る`, auto_invest_paused: (v) => (v ? '積立が止まる' : '積立をまた始める') };

const DESCRIBE: Record<string, D> = {
  cash: (c, e, s) => { const v = cashAmount(c, e, s); return one(`cash ${signed(v)}`, tone(v)); },
  cash_pct: (c, e) => { const v = (Math.max(0, c.s.cash) * e.cash_pct) / 100; return one(`cash ${signed(v)}`, tone(v)); },
  stress: (c, e) => { const v = stressChange(c, e.stress, e.src); return v ? one(`ストレス ${signed(v)}`, tone(-v)) : []; },
  happy: (_c, e) => one(`幸福度 ${signed(e.happy)}`, tone(e.happy)),
  stress_set: (_c, e) => one(`ストレスが ${e.stress_set} になる`, 'plain'),
  living_cost: (c, e, s) => { const v = downMult(c, number(c, e.living_cost, s)) * c.s.price; return one(`${years(e.years)}生活費 ${signed(v)}`, tone(-v)); },
  living_cost_pct: (c, e) => { const v = downMult(c, e.living_cost_pct); return one(`生活費 ${pct(v / 100)}`, tone(-v)); },
  flow: (c, e, s) => { const v = money(c, e.flow, s); return one(`${years(e.years)}cash ${signed(v)}`, tone(v)); },
  salary_pct: (c, e, s) => salaryTargets(c, e, s).flatMap((h) => { const v = salaryPct(c, e, h); return v ? one(`salary ${pct(v / 100)}`, tone(v)) : []; }),
  salary_mult: (_c, e) => one(`${years(e.years)}salary が ${e.salary_mult === 0 ? '0' : `${e.salary_mult * 100}%`}`, e.salary_mult < 1 ? 'bad' : 'good'),
  gain_asset: (c, e, s) => {
    const g = e.gain_asset, d = c.db.asset.get(g.asset)!;
    const props: Record<string, any> = g.props ?? {}, ind = d.industries?.[String(props.industry)];
    if (d.industries && !ind) return one(`仕事につく：salary ${num(number(c, props.salary, s))}（業界はくじ引き）`, 'good');
    if (ind) {
      const moves = Object.entries(ind.x).map(([f, v]) => `${FACTOR_NAMES[f as 'keiki']}×${v}`).join(' ');
      return one(`仕事につく：salary ${num(number(c, props.salary, s))}（${moves || '景気で動かない'}）`, 'good')
        .concat((ind.promotion_mult ?? 1) > 1 ? one(`昇進の伸び ×${ind.promotion_mult}`, 'good') : []);
    }
    const out = one(d.class === 'liability' ? `「${d.name}」を背負う` : `資産「${d.name}」を得る`, d.class === 'liability' ? 'bad' : 'good');
    // どんな資産か：毎年の cash・ストレス・性質
    const h = sample(c, d, Object.fromEntries(Object.entries(props).filter(([, x]) => !isRandom(x)).map(([k, x]) => [k, typeof x === 'object' ? number(c, x, s) : x])));
    const info = assetChips(c, d, h).filter((x) => x.group !== 'capital' || x.tone === 'factor');
    if (g.value) { const v = money(c, g.value, s); if (v) out.push({ text: `value ${num(v)}`, tone: 'good' }); }
    if (!info.length) out.push({ text: d.text, tone: 'plain' });
    return [...out, ...info];
  },
  lose_asset: (c, e, s) => each(c, e.lose_asset, s, (h) => { const d = defOf(c, h); return [...one(`「${d.name}」がなくなる`, d.class === 'liability' ? 'good' : 'bad'), ...lost(c, h)]; }),
  replace_asset: (c, e, s) => each(c, e.replace_asset.target, s, (h) => {
    const next = c.db.asset.get(e.replace_asset.asset)!, info = assetChips(c, next).filter((x) => x.group !== 'capital');
    return [...one(`${defOf(c, h).name} → ${next.name}`, 'good'), ...lost(c, h), ...(info.length ? info : one(next.text, 'plain'))];
  }),
  prop: (c, e, s) => each(c, e.prop.target, s, (h) => {
    const label = c.db.propLabels[e.prop.key];
    if (!label) return [];
    if (isRandom(e.prop.set)) return one(`${label}が変わる`, 'plain');
    const old = h.props[e.prop.key];
    const next = newProp(c, h, e.prop, s);
    if (old === next) return [];
    const up = typeof old === 'number' && typeof next === 'number' ? next - old : 0;
    if (typeof next !== 'number') {
      // 性質の切り替え。毎年の cash やストレスがどう変わるかを出す
      const text = (x: Holding) => assetChips(c, defOf(c, h), x), a = text(h), b = text({ ...h, props: { ...h.props, [e.prop.key]: next } });
      const gone = a.filter((x) => !b.some((y) => y.text === x.text)), come = b.filter((x) => !a.some((y) => y.text === x.text));
      return [...one(`${label} → ${propText(c, e.prop.key, next)}`, 'plain'), ...gone.map((x) => ({ text: `なくなる：${x.text}`, tone: 'plain' as const })), ...come];
    }
    const costs = e.prop.key === 'payment' || e.prop.key === 'edu_cost' || e.prop.key === 'years_left';
    return one(`${label} ${propText(c, e.prop.key, old)} → ${propText(c, e.prop.key, next)}`, tone(costs ? -up : up));
  }),
  value_pct: (c, e, s) => each(c, e.value_pct.target, s, (h) => one(`${defOf(c, h).name}の value ${pct(e.value_pct.pct / 100)}（${signed((h.value * e.value_pct.pct) / 100)}）`, tone(e.value_pct.pct))),
  value_add: hidden,
  lock: (c, e, s) => each(c, e.lock.target, s, (h) => one(`${defOf(c, h).name}を${e.lock.years >= 99 ? 'ずっと' : ` ${e.lock.years} 年`}ロック`, 'bad')),
  unlock_chance: (_c, e) => one(`毎年 ${chanceText(e.unlock_chance.p)} でロックが解ける`, 'plain'),
  sell: (c, e, s) => each(c, e.sell.target, s, (h) => {
    const d = defOf(c, h);
    return [...one(`${d.name}を手放す cash ${signed(sellAmount(h, e.sell))}`, 'good'), ...lost(c, h)];
  }),
  buy: (c, e, s) => { const v = money(c, e.buy.amount, s); return v > 0 ? one(`${c.db.asset.get(e.buy.asset)!.name}を ${num(v)} 買う`, 'plain') : []; },
  settle: (c, e, s) => each(c, e.settle, s, (h) => one(`${defOf(c, h).name}を返す cash ${signed(-debtOf(c, h))}`, 'bad')),
  chance: (c, e, s) => {
    const { p, then, else: other } = e.chance;
    return [join(describe(c, then, s), `${chanceText(p)} で　`), join(describe(c, other ?? [], s), `${chanceText(1 - p)} で　`)];
  },
  if: (c, e, s) => describe(c, check(c, e.if.cond, s) ? e.if.then : e.if.else ?? [], s),
  later: (c, e, s) => describe(c, e.later.effects, s).map((x) => ({ ...x, text: `${e.later.in} 年後　${x.text}` })),
  repeat: (c, e, s) => describe(c, e.repeat.effects, s).map((x) => ({ ...x, text: `${e.repeat.years >= 60 ? 'ずっと' : `${e.repeat.years} 年間`} 毎年 ${x.text}` })),
  modifier: (_c, e) => one(`${e.modifier.years ? `${e.modifier.years} 年間　` : e.modifier.until ? '期の終わりまで　' : ''}${e.modifier.text}`, 'plain'),
  market_offer: (c, e) => one(`次の取引所に「${c.db.asset.get(e.market_offer.asset)!.name}」が必ず並ぶ`, 'plain'),
  gain_skill: (c, e) => { const k = c.db.skill.get(e.gain_skill)!; return c.s.skills.includes(k.id) ? [] : one(`スキル「${k.name}」をもらう：${k.text}`, 'good'); },
  offer_skill: (c, e) => one(`次のスキルの候補に「${c.db.skill.get(e.offer_skill)!.name}」が出る`, 'plain'),
  queue_event: (c, e) => one(`続き：${c.db.event.get(e.queue_event.event)!.name}`, 'plain'),
  // 記録は、それで取れる称号を見せる
  counter: () => [],
  flag: (_c, e) => (FLAG_TEXT[e.flag.key] ? one(FLAG_TEXT[e.flag.key](e.flag.value), 'plain') : []),
  yield_mult: (_c, e) => one(`${e.yield_mult.years === 1 ? '今年の' : ''}配当・利子が ${e.yield_mult.mult * 100}%`, 'bad'),
  yield_add: (_c, e) => one(`配当 ${pct(e.yield_add.add)}`, 'good'),
  cashflow_add: (c, e, s) => { const v = money(c, e.cashflow_add.amount, s); return one(`毎年 cash ${signed(v)}`, tone(v)); },
  factor_shift: (_c, e) => Object.entries(e.factor_shift.add as Record<string, number>).map(([f, v]) => ({ text: `${e.factor_shift.years} 年間 ${FACTOR_NAMES[f as 'keiki']} ${pct(v / 100)}`, tone: 'factor' as const })),
  // 円安がいくらなら、いくら戻るか。今の時代の平均も出す
  fx_bet: (c, e) => {
    const b = e.fx_bet, name = FACTOR_NAMES[b.factor as 'enyasu'], mean = outlookNow(c)[b.factor as 'enyasu'].mean;
    const back = (v: number) => num(Math.max(0, b.stake * c.s.price * (1 + (b.leverage * v) / 100)));
    return [
      ...[10, 5, 0, -5].map((v): Chip => ({ text: `${name} ${v === -5 ? '−5% 以下' : v ? `＋${v}%` : '0%'} なら ${back(v)} が戻る`, tone: v > 0 ? 'good' : v < 0 ? 'bad' : 'plain' })),
      { text: `今の時代の${name}は平均 ${pct(Math.round(mean) / 100)}`, tone: 'factor' }];
  },
  contest: (c, e) => one(`総資産 ${num(assetTotal(c))} から ${pct(e.contest.min)}で賞金 ${num(e.contest.prize * c.s.price)}`, 'plain'),
};

export function describe(c: Ctx, effects: Effect[], self: Holding | null): Chip[] {
  return effects.flatMap((e) => {
    const key = Object.keys(e).find((k) => k in DESCRIBE)!;
    return DESCRIBE[key](c, e, self);
  });
}
