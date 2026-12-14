// 決算：ファクター → value → 決算の event → cash → 破産の判定 → 年を進める
import type { Ctx, EraPhase, Factor, Factors, Holding, MtmPart, Report } from './types.ts';
import {
  ACT_YEARS, CRASH_KEIKI, DROP_STRESS, diceTable, FACTOR_LIMIT,
  FACTOR_NAMES, FACTORS, MANAGED, MIN_VALUE_RATE,
} from './rules.ts';
import { d6, gauss, stream } from './rng.ts';
import {
  assetTotal, autoInvest, bankLimit, debtTotal, defOf, eraNow, eraPhase, exposures, goalTotal, isLocked, isSalaried, liquidTotal, livingCost, loanBalance, mtmOf, pendingItems, workMode, yearInAct,
} from './derive.ts';
import { check } from './cond.ts';
import { forAsset, sources, stat } from './stats.ts';
import { addStress, run, silent } from './effects.ts';
import { byUid, markSeen, pairs, possible, rested, rolls } from './events.ts';
import { why } from './why.ts';
import { happyStress } from './ongoing.ts';
import { isLiquid } from './market.ts';
import { buyAsset, bump, removeHolding, sellPart } from './holdings.ts';

/** 今年の 2d6 の目 */
const diceOf = (c: Ctx) => { const r = stream(c.s.seed, 'dice', c.s.age); return d6(r) + d6(r); };

/** 今年、大暴落が起きる確率。データの段階に crash があるときだけ */
export const crashP = (c: Ctx, phase: EraPhase = eraPhase(c)) => phase.crash ?? 0;

/** 今年のファクター。seed と年齢だけで決まるので、決算の前に呼んでも同じ（`preview_factor` が取引所で見せる） */
export function rollFactors(c: Ctx): { factors: Factors; crash: boolean } {
  const r = stream(c.s.seed, 'factor', c.s.age);
  const factors = { ...diceTable(diceOf(c)) };
  const phase = eraPhase(c);
  const add = (x: Partial<Factors>) => { for (const f of FACTORS) factors[f] += x[f] ?? 0; };
  add(phase.bias); // 時代の偏りは毎年かならず出る
  for (const x of c.s.shifts) if (c.s.age < x.until) add(x.add);
  for (const f of FACTORS) factors[f] = Math.max(-FACTOR_LIMIT, Math.min(FACTOR_LIMIT, factors[f]));
  const crash = r() < crashP(c);
  if (crash) factors.keiki += CRASH_KEIKI; // ふだんの下限より、さらに落ちる
  return { factors, crash };
}

/** value の変化率と、その内訳 */
function valueRate(c: Ctx, h: Holding, factors: Factors): { rate: number; parts: MtmPart[] } {
  const parts: MtmPart[] = [];
  const put = (label: string, pct: number, factor?: Factor) => { if (Math.abs(pct) >= 5e-4) parts.push({ label, pct, factor }); return pct; };
  const m = mtmOf(c, h);
  if (!m) return { rate: 0, parts };
  let r = 0;
  for (const [f, x] of Object.entries(exposures(c, h))) {
    if (x) r += put(`${FACTOR_NAMES[f as 'keiki']}${x === 1 ? '' : `×${String(x).replace('-', '−')}`}`, (x * factors[f as Factor]) / 100, f as Factor);
  }
  r += put('固定', m.mu - (defOf(c, h).fee ?? 0));
  if (m.vol) r += put('ぶれ', m.vol * gauss(stream(c.s.seed, 'vol', c.s.age, h.id)));
  if (h.boughtThisYear > 0) {
    const bonus = stat(c, 'new_buy_bonus', 0) * Math.min(1, h.boughtThisYear / h.value);
    r += put('スキル', bonus);
  }
  if (r > 0) {
    const before = r;
    for (const { mod } of sources(c, 'gain_mult_per_held_year', forAsset(h.id))) {
      r *= 1 + Number(mod.value) * Math.min(h.heldYears, mod.filter?.cap_years ?? Infinity);
    }
    r *= stat(c, 'gain_mult', 1, forAsset(h.id));
    put('スキル', r - before);
  }
  const before = r;
  if (r < 0) r *= stat(c, 'loss_mult', 1, forAsset(h.id));
  r *= stat(c, 'value_change_mult', 1, forAsset(h.id));
  put('スキル', r - before);
  return { rate: Math.max(MIN_VALUE_RATE, r), parts };
}

export function settle(c: Ctx): Report {
  const { s } = c;
  const items = pendingItems(c); // value が動く前に決まっている
  const living = livingCost(c);
  const cashBefore = s.cash;
  const goalBefore = goalTotal(c), assetBefore = assetTotal(c), liquidBefore = liquidTotal(c), stressBefore = s.stress;

  const { factors, crash } = rollFactors(c);
  s.thisFactors = factors;

  if (loanBalance(c, MANAGED.bank) > 1 && loanBalance(c, MANAGED.bank) >= 0.95 * bankLimit(c)) bump(c, 'loan_max_years');

  // 積立は、この年の値動きの前に買う
  const auto = autoInvest(c);
  if (auto) buyAsset(c, auto.asset, auto.amount, { free: true });

  // 1. value が動く
  const rows: Report['rows'] = [];
  for (const h of s.holdings) {
    const d = defOf(c, h);
    if (d.class !== 'tradable' || d.value_fixed || h.value <= 0) { h.downStreak = 0; continue; }
    const { rate, parts } = valueRate(c, h, factors);
    const diff = h.value * rate, base = h.value;
    h.value += diff;
    h.downStreak = rate < 0 ? h.downStreak + 1 : 0;
    rows.push({ locked: isLocked(c, h), uid: h.uid, name: d.name, pct: rate, diff, base, parts });
  }
  const movedBase = assetBefore + (auto?.amount ?? 0);

  // 2. 決算の event（cash は動かない）
  const news: Report['news'] = s.notes;
  s.notes = [];
  for (const e of c.db.events) {
    if (e.pile !== 'auto' || e.timing !== 'settlement') continue;
    for (const self of pairs(c, e)) {
      if (!possible(c, e, self) || !rolls(c, e, self?.uid ?? null) || (e.chance !== undefined && !rested(c, e))) continue;
      const reason = why(c, e, self);
      markSeen(c, e);
      const r = silent(self, e.name);
      run(c, e.effects ?? [], r);
      news.push({ title: e.name, text: [e.text, e.after, ...r.texts].filter(Boolean).join(''), why: reason, chips: r.chips });
    }
  }
  if (yearInAct(c) === ACT_YEARS - 1) {
    for (const h of [...s.holdings]) {
      const end = defOf(c, h).on_era_end;
      if (end?.era !== eraNow(c)) continue;
      const r = silent(h, defOf(c, h).name);
      run(c, end.effects, r);
      news.push({ title: `${end.era}の時代が終わる`, text: `${defOf(c, h).name}の値段が変わった。`, why: `${end.era}の時代が終わったから`, chips: r.chips });
    }
  }
  const assetAfterMove = assetTotal(c);

  // 3. cash の出入り
  for (const b of s.bets) items.push({ label: `${FACTOR_NAMES[b.factor]}に賭けた結果`, amount: Math.max(0, b.stake * (1 + (b.leverage * factors[b.factor]) / 100)) });
  for (const x of s.contests) {
    if (movedBase > 0 && assetAfterMove / movedBase - 1 >= x.min) items.push({ label: '投資コンテストの賞金', amount: x.prize });
  }
  s.bets = [];
  s.contests = [];
  for (const it of items) {
    s.cash += it.amount;
    const h = byUid(c, it.uid ?? null);
    if (!h) continue;
    h.net += it.amount;
    if (it.kind === 'adds_value') { h.value -= it.amount; h.bought -= it.amount; }
    if (it.kind === 'reduces_value') h.value = Math.max(0, h.value - it.amount);
    if (!it.kind || !['adds_value', 'reduces_value', 'repay'].includes(it.kind)) h.income += it.amount;
    if (it.kind === 'repay') h.props.balance = Number(h.props.balance) + it.amount;
  }

  const sold = s.cash < 0 ? cover(c) : [];

  const report: Report = {
    age: s.age, factors, crash, cashBefore, cashAfter: s.cash, items, rows, news, sold,
    assetBefore, assetAfter: assetTotal(c), liquidBefore, liquidAfter: liquidTotal(c), lockedBefore: assetBefore - liquidBefore, lockedAfter: assetTotal(c) - liquidTotal(c), unlocked: [], stressBefore, stressAfter: s.stress, livingCost: living, bankrupt: s.cash < -1e-6, goalBefore, goalAfter: goalTotal(c),
  };
  s.history.push({ age: s.age, cash: s.cash, assets: report.assetAfter, debt: debtTotal(c) });
  s.report = report;
  if (report.bankrupt) return report;

  // 4. ストレス
  if (movedBase > 0 && assetAfterMove <= movedBase * (1 - DROP_STRESS.drop)) addStress(c, DROP_STRESS.stress, 'crash');
  const perYear = stat(c, 'stress_per_year', 0) + happyStress(s.happy) + (s.holdings.some((h) => isSalaried(defOf(c, h))) ? workMode(c).after?.stress_per_year ?? 0 : 0);
  if (perYear) addStress(c, perYear);

  report.stressAfter = s.stress;
  // ロックが解けた資産は、ここで流動資産額にまとめて加える
  const held = s.holdings.filter((h) => defOf(c, h).class === 'tradable' && isLocked(c, h));
  passYear(c, factors);
  report.unlocked = held.filter((h) => s.holdings.includes(h) && !isLocked(c, h)).map((h) => ({ name: defOf(c, h).name, value: h.value, gain: h.value + h.net - h.income }));
  report.liquidAfter = liquidTotal(c);
  report.lockedAfter = assetTotal(c) - report.liquidAfter;
  merge(c);
  report.goalAfter = goalTotal(c); // 年の終わりの値。画面のゲージと、届いたかの判定に使う
  return report;
}

/** 足りない cash を、流動資産を売って埋める。値動きの小さいものから売り、event でもらったものは最後にする */
function cover(c: Ctx): Report['sold'] {
  const risk = (h: Holding) => (defOf(c, h).appear.source ? 100 : 0) + (mtmOf(c, h)?.vol ?? 0) + Object.values(exposures(c, h)).reduce((a, x) => a + Math.abs(x) / 10, 0);
  const sold: Report['sold'] = [];
  for (const h of c.s.holdings.filter((x) => isLiquid(c, x)).sort((a, b) => risk(a) - risk(b))) {
    const amount = Math.min(h.value, -c.s.cash);
    if (amount <= 0) break;
    sold.push({ name: defOf(c, h).name, amount });
    sellPart(c, h, amount / h.value, amount);
  }
  return sold;
}

function passYear(c: Ctx, factors: Factors) {
  const { s } = c;
  for (const h of [...s.holdings]) {
    const d = defOf(c, h);
    if (d.tick) run(c, d.tick, silent(h, d.name));
    if (d.engine_managed && h.heldYears > 0 && (h.props.years_left = Number(h.props.years_left) - 1) <= 0) { removeHolding(c, h); continue; } // 返し終わった借金
    if (d.stages) advanceStage(c, h, d.stages);
    if (d.expire_when && check(c, d.expire_when, h)) removeHolding(c, h);
    if (typeof h.props.unlock_p === 'number' && isLocked(c, h) && stream(s.seed, 'unlock', s.age, h.uid)() < h.props.unlock_p) h.lockUntil = 0;
    h.heldYears++;
    h.boughtThisYear = 0;
  }
  s.lastFactors = factors;
  s.thisFactors = null;
  s.lockedSells = 0;
  s.ledger = [];
  s.assetTotalLast = assetTotal(c);
  s.price *= 1 + factors.inflation / 100;
  s.age++;
  const alive = <T extends { until: number }>(list: T[]) => list.filter((x) => s.age < x.until);
  s.livingAdds = alive(s.livingAdds);
  s.livingMults = alive(s.livingMults);
  s.flows = alive(s.flows);
  s.salaryMults = alive(s.salaryMults);
  s.modifiers = alive(s.modifiers);
  s.shifts = alive(s.shifts);
}

/** ロックが解けて同じものが 2 枚になったら 1 枚に戻す */
function merge(c: Ctx) {
  const first = new Map<string, Holding>();
  for (const h of [...c.s.holdings]) {
    const d = defOf(c, h);
    if (d.class !== 'tradable' || d.appear.source || d.maturity_years || isLocked(c, h)) continue;
    const key = h.id + JSON.stringify(h.props);
    const a = first.get(key);
    if (!a) { first.set(key, h); continue; }
    a.value += h.value; a.bought += h.bought; a.net += h.net; a.income += h.income; a.heldYears = Math.max(a.heldYears, h.heldYears);
    removeHolding(c, h);
  }
}

/** 会社のステージを進める。props は stage と years_in_stage */
function advanceStage(c: Ctx, h: Holding, st: { order: string[]; years: number }) {
  const need = st.years + stat(c, 'stage_years_add', 0, forAsset(h.id));
  const i = st.order.indexOf(String(h.props.stage));
  if (i >= st.order.length - 1 || Number(h.props.years_in_stage) < need) return;
  h.props.stage = st.order[i + 1];
  h.props.years_in_stage = 0;
}
