// その場で作る資産・スキルの「部品」（schema 14 章）。部品を、ふつうの資産・スキルの語彙に直す。札と、おおよその値打ちもここで出す。
import type { AssetDef, Chip, ChipGroup, Cond, Ctx, Factor, Luck, Modifier, Range, SkillDef } from './types.ts';
import { END_AGE, FACTOR_NAMES, LIVING_COST, PENSION_AGE } from './rules.ts';
import { salary } from './derive.ts';
import { check } from './cond.ts';
import { pct, signed } from './format.ts';

/** 部品 1 つ。when があれば、その条件の年だけ効く。金額は 20 歳の物価、割合は % */
export interface Part {
  cash?: number; grow?: number; // 毎年の cash と、その 1 年ごとの増え方
  stress?: number; living?: number; salary?: number; // 毎年のストレス、生活費と salary の %
  gain?: number; loss?: number; tough?: number; // value の上がり幅・下がり幅の %、体を壊すストレスの値
  luck?: { p: number; text: string; cash?: number; stress?: number; happy?: number; value?: number }; // 毎年 p で起きること
  when?: Cond;
}
export interface Market { x: Partial<Record<Factor, number>>; fixed: number; swing: number; yield: number; lock: number } // 値動きする資産の性質
export interface Thing {
  key: string; kind: 'asset' | 'stock' | 'skill'; name: string; text: string;
  parts: Part[]; years?: number; end?: number; market?: Market; // years：なくなるまでの年数、end：なくなる年の cash
}

/** 伸びが止まるまでの年数 */
const GROW_YEARS = 10;
/** 値打ちを数える年数と、ストレス・幸福度 1 の重さ（20 歳の物価） */
const COUNT_YEARS = 12;
export const WEIGHT = { stress: 110, stressYear: 80, happy: 60, tough: 250, value: 2000 };

// ---------- 条件 ----------
const span = (r: Range, unit: string) => r.min !== undefined && r.max !== undefined ? `${r.min}〜${r.max}${unit}` : r.min !== undefined ? `${r.min}${unit}以上` : `${r.max}${unit}以下`;
const LIVES: Record<string, (c: Ctx, v: any) => string[]> = {
  era: (_c, v) => [`${v.join('・')}の時代`],
  last_factor: (_c, v) => Object.entries(v).map(([f, r]) => `去年の${FACTOR_NAMES[f as Factor]}が ${span(r as Range, '%').replaceAll('-', '−')}`),
  age: (_c, v) => [span(v, ' 歳')],
  stress: (_c, v) => [`ストレス ${span(v, '')}`],
  happy: (_c, v) => [`幸福度 ${span(v, '')}`],
  has: (c, v) => [`「${c.db.asset.get(v.asset)!.name}」がある`],
  not: (c, v) => [`「${c.db.asset.get(v.has.asset)!.name}」がない`],
};
export const condText = (c: Ctx, w: Cond) => Object.entries(w).flatMap(([k, v]) => LIVES[k](c, v)).join('、');

/** この条件が当てはまる年の、おおよその割合 */
function often(c: Ctx, w: Cond | undefined): number {
  let p = 1;
  for (const [k, v] of Object.entries(w ?? {})) {
    const now = check(c, { [k]: v }, null);
    if (k === 'age') {
      const from = Math.max(c.s.age, v.min ?? 0), to = Math.min(c.s.age + COUNT_YEARS, v.max ?? END_AGE);
      p *= Math.min(1, Math.max(0.2, (to - from) / COUNT_YEARS)); // 先の話でも、少しは数える
    } else p *= k === 'era' ? (now ? 0.8 : 0.3) : k === 'last_factor' ? 0.3 : now ? 0.8 : 0.4;
  }
  return p;
}

// ---------- 札 ----------
type Put = (group: ChipGroup, text: string, n: number) => void;
const luckText = (x: NonNullable<Part['luck']>, price: number) => [
  x.cash && `cash ${signed(x.cash * price)}`, x.value && `value ${pct(x.value / 100)}`, x.stress && `ストレス ${signed(x.stress)}`, x.happy && `幸福度 ${signed(x.happy)}`,
].filter(Boolean).join('、');
const luckWorth = (x: NonNullable<Part['luck']>) => (x.cash ?? 0) - (x.stress ?? 0) * WEIGHT.stress + (x.happy ?? 0) * WEIGHT.happy + (x.value ?? 0) * 10;

/** 部品の札。条件つきのものも、運しだいのものも、全部出す。grown は、もう何年育ったか */
export function partChips(c: Ctx, t: { parts: Part[]; end?: number }, grown = 0, years?: number): Chip[] {
  const out: Chip[] = [], { price } = c.s;
  for (const p of t.parts) {
    const head = p.when ? `${condText(c, p.when)}なら　` : '';
    const put: Put = (group, text, n) => out.push({ text: head + text, tone: n > 0 ? 'good' : n < 0 ? 'bad' : 'plain', group });
    if (p.cash !== undefined) put('income', `毎年 cash ${signed((p.cash + (p.grow ?? 0) * grown) * price)}`, p.cash + (p.grow ?? 0) * grown);
    if (p.grow) put('income', `年ごとに ${signed(p.grow * price)} ずつ${p.grow > 0 ? '増える' : '減る'}（${GROW_YEARS} 年まで）`, p.grow);
    if (p.living) put('rule', `生活費 ${pct(p.living / 100)}`, -p.living);
    if (p.salary) put('rule', `salary ${pct(p.salary / 100)}`, p.salary);
    if (p.stress) put('rule', `毎年ストレス ${signed(p.stress)}`, -p.stress);
    if (p.tough) put('rule', `体を壊すストレスの値 ${signed(p.tough)}`, p.tough);
    if (p.gain) put('rule', `value の上がり幅 ${pct(p.gain / 100)}`, p.gain);
    if (p.loss) put('rule', `value の下がり幅 ${pct(p.loss / 100)}`, -p.loss);
    if (p.luck) put('rule', `毎年 ${Math.round(p.luck.p * 100)}% で　${luckText(p.luck, price)}`, luckWorth(p.luck));
  }
  if (years) out.push({ text: `あと ${years} 年でなくなる`, tone: 'plain', group: 'rule' });
  if (t.end) out.push({ text: `なくなる年に cash ${signed(t.end * price)}`, tone: t.end > 0 ? 'good' : 'bad', group: 'income' });
  return out;
}

// ---------- 資産・スキルにする ----------
const modifiers = (parts: Part[]): Modifier[] => parts.flatMap((p) => {
  const out: Modifier[] = [], add = (stat: string, op: 'add' | 'mul', value: number) => out.push({ stat, op, value, ...(p.when && { when: p.when }) });
  if (p.stress) add('stress_per_year', 'add', p.stress);
  if (p.living) add('living_cost_mult', 'mul', 1 + p.living / 100);
  if (p.salary) add('salary_mult', 'mul', 1 + p.salary / 100);
  if (p.gain) add('gain_mult', 'mul', 1 + p.gain / 100);
  if (p.loss) add('loss_mult', 'mul', 1 + p.loss / 100);
  if (p.tough) add('health_break_threshold', 'add', p.tough);
  return out;
});

export function toSkill(c: Ctx, t: Thing, id: string): SkillDef {
  return { id, name: t.name, group: '物語', boss: false, source: 'made', text: `${partChips(c, t).map((x) => x.text).join('。')}。${t.text}`, modifiers: modifiers(t.parts) };
}

export function toAsset(t: Thing, id: string): AssetDef {
  const luck: Luck[] = t.parts.flatMap(({ luck: x, when }) => (x ? [{
    p: x.p, text: x.text, ...(when && { when }),
    effects: [...(x.cash ? [{ cash: x.cash }] : []), ...(x.stress ? [{ stress: x.stress }] : []), ...(x.happy ? [{ happy: x.happy }] : []), ...(x.value ? [{ value_pct: { target: 'self', pct: x.value } }] : [])],
  }] : []));
  const base = { id, name: t.name, tags: ['made'], text: t.text, modifiers: modifiers(t.parts), luck, parts: t.parts };
  if (t.kind === 'stock') {
    const m = t.market!;
    return {
      ...base, class: 'tradable', appear: { acts: [1, 2, 3, 4] }, mtm: { mu: m.fixed / 100, x: m.x, vol: m.swing / 100 }, yield: m.yield / 100,
      ...(m.lock && { lock_on_acquire: { years: m.lock } }),
    };
  }
  const props: AssetDef['props'] = { grown: 0 }, tick: AssetDef['tick'] = [{ prop: { target: 'self', key: 'grown', add: 1 } }], cashflow: NonNullable<AssetDef['cashflow']> = [];
  for (const p of t.parts) if (p.cash !== undefined) {
    const amount = p.grow ? { mul: [{ add: [p.cash, { mul: [{ prop: 'grown' }, p.grow] }] }, { var: 'price_index' }] } : p.cash;
    cashflow.push({ amount, ...(p.when && { when: p.when }) });
  }
  if (t.years) {
    props.years_left = t.years;
    tick.push({ prop: { target: 'self', key: 'years_left', add: -1 } });
    if (t.end) cashflow.push({ when: { self: { years_left: { max: 1 } } }, amount: t.end });
  }
  return {
    ...base, class: 'non_tradable', appear: { source: 'made' }, quit: true, props, prop_range: { grown: [0, GROW_YEARS] }, tick, cashflow,
    ...(t.end !== undefined && { end: t.end }), ...(t.years && { expire_when: { self: { years_left: { max: 0 } } } }),
  };
}

// ---------- 値打ち ----------
/** 持っていると、これから全部でいくら得か（20 歳の物価）。値段をつけるためのおおよその数 */
export function thingWorth(c: Ctx, t: Thing): number {
  if (t.kind === 'stock') return 0; // 値打ちは値動きの側で整える
  const left = END_AGE - c.s.age, n = Math.min(COUNT_YEARS, left, t.years ?? Infinity), work = Math.min(n, Math.max(0, PENSION_AGE - c.s.age));
  let sum = (t.end ?? 0) * 0.7;
  for (const p of t.parts) {
    let v = (p.cash ?? 0) * n - (p.stress ?? 0) * WEIGHT.stressYear * n - ((p.living ?? 0) / 100) * LIVING_COST * n + ((p.salary ?? 0) / 100) * (salary(c) / c.s.price) * work
      + (p.tough ?? 0) * WEIGHT.tough + (((p.gain ?? 0) - (p.loss ?? 0)) / 100) * WEIGHT.value * (n / COUNT_YEARS);
    if (p.grow) for (let y = 0; y < n; y++) v += p.grow * Math.min(y, GROW_YEARS);
    if (p.luck) v += p.luck.p * luckWorth(p.luck) * n;
    sum += v * often(c, p.when);
  }
  return sum;
}
