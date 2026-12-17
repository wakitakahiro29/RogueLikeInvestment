// AI が作る中身（schema 14 章）。下書き（AI の答え）を調べ、はみ出しを直し、ふつうの event・資産・スキル・時代にする。
// だれが下書きを書くかは、ここでは知らない。話は下書きのまま使い、強さはここで「入口の値段」にして合わせる。
import type { AssetDef, Cond, Ctx, Db, Dream, EraDef, EraPhase, Effect, EventDef, Factor, Factors, Made, OptionDef, SkillDef } from './types.ts';
import { ACT_YEARS, CRASH_KEIKI, FACTORS, MANAGED } from './rules.ts';
import { factorOutlook } from './outlook.ts';
import { thingWorth, toAsset, toSkill, WEIGHT, type Market, type Part, type Thing } from './parts.ts';
import { actOf, salary } from './derive.ts';

/** 数の幅。はみ出した数は、端に寄せる。金額は 20 歳の物価、割合は % */
const LIMIT: Record<string, [number, number]> = {
  cash: [-200, 300], grow: [-40, 40], stress: [-2, 2], living: [-25, 15], salary: [-20, 20], gain: [-20, 20], loss: [-20, 20], tough: [-2, 2],
  years: [2, 25], end: [-600, 1500],
  x: [-3, 3], fixed: [-20, 15], swing: [0, 35], yield: [0, 8], lock: [0, 20],
  p: [0.03, 0.5], luck_cash: [-500, 1500], luck_stress: [-3, 3], luck_value: [-60, 100],
  o_cash: [-1500, 600], o_bet: [-1500, 2500], o_stress: [-3, 3], o_living: [-100, 100], o_living_years: [1, 10], o_salary: [-15, 15], o_p: [0.05, 0.95], o_change: [-150, 200], wait: [1, 10],
  dream_cost: [-40000, 0], dream_price: [100, 40000], dream_amount: [2000, 50000], hold: [0, 10], job_salary: [450, 1200], job_x: [-2, 2], bias: [-10, 10], turn: [3, 8], deposit: [0, 3],
};
const STEP10 = new Set(['cash', 'grow', 'end', 'luck_cash', 'o_cash', 'o_bet', 'o_living', 'o_change', 'dream_cost', 'dream_price', 'dream_amount', 'job_salary']);
/** 金額。AI は今の物価の万円で書くので、20 歳の物価に直してから幅に寄せる */
const MONEY_KEYS = new Set(['cash', 'grow', 'end', 'luck_cash', 'o_cash', 'o_bet', 'o_living', 'o_change', 'dream_cost', 'dream_price', 'job_salary']);
const LENGTH = { name: 18, text: 140, story: 220, label: 18, scene: 80 };
const MAX = { things: 6, events: 8, parts: 4, effects: 5, options: 3 };
/** 1 期分の数の上限 */
const ACT_MAX = { things: 14, events: 24 };
/** 買うロックは 10 年から。値動きする資産の、全部の時代をならした 1 年の増え方の上限（%） */
const LOCK_MIN = 10, RETURN_MAX = { free: 8, locked: 10 };
/** 手に入るものの値打ちのうち、入口で払う割合の下限。何ももらわない選択肢の得の上限。入口で払う額の上限 */
const ENTRY = 0.25, FREE_GIFT = 350, ENTRY_MAX = 3000;
/** 損の下限。これより損な選択肢には、見返りの cash をつける。損なだけの資産は、この年数でなくなる */
const LOSS_MAX = 500, BURDEN_YEARS = 5;

class Bad extends Error {}
type Raw = any;
interface Work {
  c: Ctx; things: Map<string, Thing>; ids: Map<string, string>; events: Map<string, string>; skills: Set<string>; fixes: string[];
  unit: number; // 金額に掛ける数（AI の万円 → 20 歳の物価）
  old: Set<string>; // 前に作った資産（名指しできるが、作り直さない）
  dream?: string; // 夢の資産の key。これを手に入れる選択肢は、値段を AI のままにする
  salary?: number; // これからもらう salary（まだ仕事についていないときは、いっしょに作る仕事の額）
  paying?: boolean;
  pieces: Set<string>; // 夢のかけらの key。なくならず、やめられない
}

const list = (v: Raw): Raw[] => (Array.isArray(v) ? v : []);
function num(w: Work, v: Raw, key: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  if (MONEY_KEYS.has(key)) v *= w.unit;
  const [lo, hi] = LIMIT[key], cut = Math.min(hi, Math.max(lo, v));
  if (cut !== v) w.fixes.push(`${key} ${v} → ${cut}`);
  if (STEP10.has(key)) return Math.round(cut / 10) * 10;
  return key === 'p' || key === 'o_p' ? Math.round(cut * 100) / 100 : Math.round(cut);
}
function str(v: Raw, max: number, what: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new Bad(`${what}がない`);
  const s = v.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  return [...s].length > max ? `${[...s].slice(0, max - 1).join('')}…` : s;
}

/** 条件。知らないものは外す。player に見えて、自分で読めるものだけ */
function cond(w: Work, raw: Raw): Cond | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Cond = {}, { db } = w.c;
  const range = (r: Raw) => { const o: Record<string, number> = {}; for (const k of ['min', 'max']) if (typeof r?.[k] === 'number') o[k] = r[k]; return Object.keys(o).length && !((o.min ?? -Infinity) > (o.max ?? Infinity)) ? o : null; };
  const eras = list(raw.era).filter((x) => db.era.has(x));
  if (eras.length) out.era = eras;
  const f: Cond = {};
  for (const k of FACTORS) { const r = range(raw.last_factor?.[k]); if (r) f[k] = r; }
  if (Object.keys(f).length) out.last_factor = f;
  for (const k of ['age', 'stress']) { const r = range(raw[k]); if (r) out[k] = r; }
  const asset = (k: Raw) => (w.skills.has(k) ? null : w.ids.get(k)) ?? (db.asset.has(k) && k !== MANAGED.bank && k !== MANAGED.card ? k : null);
  const has = asset(raw.has), lacks = asset(raw.lacks);
  if (has) out.has = { asset: has };
  if (lacks) out.not = { has: { asset: lacks } };
  if (!Object.keys(out).length) { w.fixes.push('読めない条件を外した'); return undefined; }
  return out;
}

function part(w: Work, raw: Raw, kind: Thing['kind']): Part | null {
  const p: Part = {}, set = (k: 'cash' | 'grow' | 'stress' | 'living' | 'salary' | 'gain' | 'loss' | 'tough') => { const n = num(w, raw?.[k], k); if (n) p[k] = n; };
  if (kind === 'asset') { set('cash'); set('grow'); if (p.grow) p.cash ??= 0; }
  if (kind !== 'stock') for (const k of ['stress', 'living', 'salary', 'gain', 'loss', 'tough'] as const) set(k);
  if (raw?.luck && kind !== 'skill') {
    const l = raw.luck, x: NonNullable<Part['luck']> = { p: num(w, l.p, 'p') || LIMIT.p[0], text: str(l.text, LENGTH.text, '運だめしの文') };
    for (const k of ['cash', 'stress', ...(kind === 'stock' ? ['value'] : [])] as const) { const n = num(w, l[k as 'cash'], `luck_${k}`); if (n) x[k as 'cash'] = n; }
    if (x.cash || x.stress || x.value) p.luck = x;
  }
  if (!Object.keys(p).length) return null;
  const when = raw.when && cond(w, raw.when);
  return when ? { ...p, when } : p;
}

/** 全部の時代をならした、1 年の増え方（%） */
function meanReturn(db: Db, m: Market, parts: Part[]): number {
  const per = db.eras.map((e) => e.phases.reduce((a, ph, i) => {
    const look = factorOutlook(ph), years = (e.phases[i + 1]?.from ?? ACT_YEARS) - ph.from;
    return a + (years / ACT_YEARS) * (FACTORS.reduce((b, f) => b + (m.x[f] ?? 0) * look[f].mean, 0) + (ph.crash ?? 0) * CRASH_KEIKI * (m.x.keiki ?? 0));
  }, 0));
  return per.reduce((a, b) => a + b, 0) / per.length + m.fixed + m.yield + parts.reduce((a, p) => a + (p.luck ? p.luck.p * (p.luck.value ?? 0) * (p.when ? 0.4 : 1) : 0), 0);
}

function thing(w: Work, raw: Raw, key: string): Thing {
  const kind = ['asset', 'stock', 'skill'].includes(raw?.kind) ? raw.kind as Thing['kind'] : 'asset';
  const t: Thing = { key, kind, name: str(raw?.name, LENGTH.name, '名前'), text: str(raw?.text, LENGTH.text, '説明'), parts: list(raw.parts).slice(0, MAX.parts).flatMap((p) => part(w, p, kind) ?? []) };
  if (kind === 'stock') {
    const x: Market['x'] = {};
    for (const f of FACTORS) { const n = num(w, raw.market?.x?.[f], 'x'); if (n) x[f as Factor] = n; }
    const lock = num(w, raw.market?.lock, 'lock');
    const m: Market = t.market = { x, fixed: num(w, raw.market?.fixed, 'fixed'), swing: num(w, raw.market?.swing, 'swing'), yield: num(w, raw.market?.yield, 'yield'), lock: lock ? Math.max(LOCK_MIN, lock) : 0 };
    // 強すぎる値動きは、毎年の固定の分を下げて合わせる
    const over = meanReturn(w.c.db, m, t.parts) - (lock ? RETURN_MAX.locked : RETURN_MAX.free);
    if (over > 0) { m.fixed = Math.round((m.fixed - over) * 10) / 10; w.fixes.push(`${t.name}の固定の値動き −${over.toFixed(1)}%`); }
  } else if (!t.parts.length && key !== 'dream') { t.parts = [{ stress: -1 }]; w.fixes.push(`「${t.name}」に効果がないので、ストレス −1 にした`); } // 夢の資産は、持つだけでもいい
  if (kind === 'asset' && raw.years) { t.years = num(w, raw.years, 'years'); const end = num(w, raw.end, 'end'); if (end) t.end = end; }
  return t;
}

/** 損なだけのものを直す。スキルは一生続くので、損な部品を外す。資産は、何年かでなくなるようにする */
function fixWeak(w: Work, look: Ctx, t: Thing) {
  if (t.kind === 'stock' || t.key === w.dream || w.pieces.has(t.key) || thingWorth(look, t) >= 0) return; // 夢とかけらは、損でもそのまま
  if (t.kind === 'asset') { if (!t.years || t.years > BURDEN_YEARS) { t.years = BURDEN_YEARS; w.fixes.push(`${t.name}は ${BURDEN_YEARS} 年でなくなる`); } return; }
  t.parts = t.parts.filter((p) => thingWorth(look, { ...t, parts: [p] }) > 0);
  if (t.parts.length) { w.fixes.push(`${t.name}の損な部品を外した`); return; }
  t.parts = [{ stress: -1 }]; // 良いところがひとつもなければ、捨てずに小さな良いところをつける
  w.fixes.push(`${t.name}に良いところがないので、ストレス −1 にした`);
}

// ---------- 選択肢 ----------
/** もののやりとりのほかの得（平均）と、手に入るものの値打ち */
interface Sum { cash: number; calm: number; rest: number; things: number }
const zero = (): Sum => ({ cash: 0, calm: 0, rest: 0, things: 0 });
const mix = (a: Sum, b: Sum, p = 1) => { for (const k in a) a[k as keyof Sum] += b[k as keyof Sum] * p; return a; };
const others = (s: Sum) => s.cash + s.calm + s.rest;

/** 効果。source は、この event を連れてくる資産（なくす・変える の相手）。sum に、おおよその得を足していく */
/** 1 つの効果に、いくつもの種類が書かれていたら、種類ごとに分ける（JSON スキーマでは、全部の種類が書ける形になるため） */
const KINDS = ['cash', 'stress', 'living', 'salary', 'gain', 'lose', 'change', 'chance', 'next'];
function split(e: Raw): Raw[] {
  if (!e || typeof e !== 'object') return [e];
  const out = KINDS.filter((k) => e[k] !== undefined && e[k] !== null && e[k] !== false && e[k] !== 0 && e[k] !== '')
    .map((k) => ({ [k]: e[k], ...(k === 'living' && e.years !== undefined && { years: e.years }), ...(k === 'next' && e.in !== undefined && { in: e.in }) }));
  // 0 だけの効果（{ stress: 0 } など）は、何もしないので黙って外す
  return out.length || Object.keys(e).every((k) => KINDS.includes(k) || k === 'years' || k === 'in') ? out : [e];
}

function effects(w: Work, raw: Raw, source: Thing | null, sum: Sum, deep = false): Effect[] {
  const { c } = w;
  return list(raw).flatMap(split).slice(0, MAX.effects + 2).flatMap((e): Effect[] => {
    const n = (k: string, key: string) => num(w, e?.[k], key);
    const got = (k: Raw) => w.things.get(k) ?? [...w.things.values()].find((t) => t.name === k) ?? null; // key でも名前でも呼べる
    if (e?.cash) { const v = n('cash', w.paying && e.cash < 0 ? 'dream_cost' : deep ? 'o_bet' : 'o_cash'); sum.cash += v; return v ? [{ cash: v }] : []; }
    if (e?.stress) { const v = n('stress', 'o_stress'); sum.calm -= v * WEIGHT.stress; return [{ stress: v }]; }
    if (e?.living) { const v = n('living', 'o_living'), years = num(w, e.years ?? 3, 'o_living_years'); sum.rest -= v * years; return v ? [{ living_cost: v, years }] : []; }
    if (e?.salary) { const v = n('salary', 'o_salary'); sum.rest += (v / 100) * ((w.salary ?? salary(c)) / c.s.price) * 12; return v ? [{ salary_pct: v }] : []; }
    if (e?.gain) {
      const t = got(e.gain);
      if (!t) { w.fixes.push(`知らないもの「${e.gain}」を外した`); return []; }
      const id = w.ids.get(t.key)!;
      if (t.kind === 'stock') return [{ market_offer: { asset: id } }];
      if (t.key !== w.dream) sum.things += thingWorth(c, t);
      return [t.kind === 'skill' ? { gain_skill: id } : { gain_asset: { asset: id } }];
    }
    if (e?.lose && source?.kind === 'asset') { sum.things -= thingWorth(c, source) * 0.7; return [{ lose_asset: 'self' }]; }
    if (e?.change && source?.kind === 'asset') { const v = n('change', 'o_change'); sum.things += v * Math.min(12, source.years ?? 12); return v ? [{ cashflow_add: { target: 'self', amount: v } }] : []; }
    if (e?.chance && !deep) {
      const p = num(w, e.chance.p, 'o_p') || 0.5, a = zero(), b = zero(), x = { ...e.chance };
      // 平らに書いた当たり・外れ（then_cash など）も読む
      for (const side of ['then', 'else']) if (!Array.isArray(x[side])) x[side] = [{ cash: x[`${side}_cash`] }, { stress: x[`${side}_stress`] }].filter((y) => typeof Object.values(y)[0] === 'number' && Object.values(y)[0]);
      const then = effects(w, x.then, source, a, true), other = effects(w, x.else, source, b, true);
      mix(mix(sum, a, p), b, 1 - p);
      return [{ chance: { p, then, then_text: str(x.then_text, LENGTH.text, '当たりの文'), else: other, else_text: str(x.else_text, LENGTH.text, '外れの文') } }];
    }
    if (e?.next) {
      const id = w.events.get(e.next);
      if (!id) { w.fixes.push(`知らない続き「${e.next}」を外した`); return []; }
      return [{ queue_event: { event: id, in: num(w, e.in ?? 3, 'wait') } }];
    }
    w.fixes.push(`使えない効果を外した（${Object.keys(e ?? {}).join('・')}）`);
    return [];
  });
}

function option(w: Work, raw: Raw, source: Thing | null): { o: OptionDef; sum: Sum; dream?: boolean } {
  w.paying = !!w.dream && list(raw?.effects).some((e) => e?.gain === w.dream);
  const sum = zero(), o: OptionDef = { label: str(raw?.label, LENGTH.label, '選択肢の名前'), text: str(raw?.text, LENGTH.text, '選んだあとの文'), effects: effects(w, raw?.effects, source, sum) };
  if (w.paying) { w.paying = false; return { o, sum, dream: true }; } // 夢の値段は、AI が決めたまま
  // 損が大きすぎるものには、見返りをつける
  const gift = Math.round(Math.min(-LOSS_MAX - others(sum) - sum.things, ENTRY_MAX) / 10) * 10;
  if (gift > 0) { o.effects.unshift({ cash: gift }); sum.cash += gift; w.fixes.push(`「${o.label}」の見返り ＋${gift}`); }
  // 強いものほど高い。値打ちに見合うまで、入口で払う cash を上げる
  const limit = sum.things > 0 ? -ENTRY * sum.things : FREE_GIFT - sum.things;
  const more = Math.round(Math.min(others(sum) - limit, ENTRY_MAX) / 10) * 10;
  if (more > 0) {
    const pay = o.effects.find((e) => 'cash' in e);
    if (pay) pay.cash -= more; else o.effects.unshift({ cash: -more });
    if (pay?.cash === 0) o.effects = o.effects.filter((e) => e !== pay);
    sum.cash -= more;
    w.fixes.push(`「${o.label}」の値段 ＋${more}`);
  }
  return { o, sum };
}
/** a が、どの点でも b 以上か（続きや取引所に並ぶものは、得か損か決められないので比べない） */
function beats(a: { o: OptionDef; sum: Sum; dream?: boolean }, b: { o: OptionDef; sum: Sum; dream?: boolean }) {
  if (a.dream || b.dream || [a, b].some((x) => x.o.effects.some((e) => 'queue_event' in e || 'market_offer' in e))) return false;
  return (Object.keys(a.sum) as (keyof Sum)[]).every((k) => a.sum[k] >= b.sum[k] - 1e-9);
}

function event(w: Work, raw: Raw, id: string): EventDef {
  const source = raw?.needs ? w.things.get(raw.needs) ?? null : null;
  let options = list(raw?.options).slice(0, MAX.options).map((o) => option(w, o, source));
  // 負けている選択肢は外す。ただし、選択肢が 2 つより少なくなるなら残す（バランスより、話を残す）
  for (const o of [...options]) if (options.length > 2 && options.some((x) => x !== o && beats(x, o))) { options = options.filter((x) => x !== o); w.fixes.push(`負けている「${o.o.label}」を外した`); }
  if (options.length === 1) { options.push({ o: { label: '見送る', text: '今回は見送った。少し心残りだ。', effects: [{ stress: 1 }] }, sum: zero() }); w.fixes.push(`「${raw.name}」に「見送る」を足した`); }
  if (options.length < 2) throw new Bad('選択肢がない');
  const scene = typeof raw.scene === 'string' ? raw.scene.slice(0, LENGTH.scene) : '';
  return {
    id, name: str(raw.name, LENGTH.name, '題'), pile: 'made', text: str(raw.text, LENGTH.story, '選ぶ前の文'), options: options.map((x) => x.o), ...(scene && { scene }),
    ...(source?.kind === 'asset' && { source_asset: w.ids.get(source.key) }), ...(source?.kind === 'skill' && { cond: { has_skill: w.ids.get(source.key) } }),
  };
}

/** もとの db に、この人生で作ったものを足した db。もとの db は変えない */
export function withMade(db: Db, m: Made | undefined): Db {
  if (!m) return db;
  const add = <T extends { id: string }>(old: T[], map: Map<string, T>, more: T[]) => { const fresh = more.filter((x) => !map.has(x.id)); return [[...old, ...fresh], new Map([...map, ...fresh.map((x) => [x.id, x] as const)])] as [T[], Map<string, T>]; };
  const [assets, asset] = add(db.assets, db.asset, m.assets), [skills, skill] = add(db.skills, db.skill, m.skills), [events, event] = add(db.events, db.event, m.events);
  const [eras, era] = add(db.eras, db.era, m.eras ?? []);
  return { ...db, assets, asset, skills, skill, events, event, eras, era };
}
export const joinMade = (a: Made | undefined, b: Made): Made => (a ? {
  count: b.count, assets: [...a.assets, ...b.assets], skills: [...a.skills, ...b.skills], events: [...a.events, ...b.events], eras: [...(a.eras ?? []), ...(b.eras ?? [])],
} : b);

// ---------- 1 期（10 年）分をまとめて読む ----------
/** 前に作った資産を、名指しできるように部品へ戻す */
function oldThing(c: Ctx, id: string, key = id): Thing | null {
  const d = c.db.asset.get(id);
  if (!d?.tags.includes('made') || !d.parts) return null;
  const t: Thing = { key, kind: d.class === 'tradable' ? 'stock' : 'asset', name: d.name, text: d.text, parts: d.parts, ...(d.end !== undefined && { end: d.end }) };
  if (d.mtm) t.market = { x: d.mtm.x, fixed: d.mtm.mu * 100, swing: d.mtm.vol * 100, yield: Number(d.yield ?? 0) * 100, lock: 0 };
  return t;
}

function readEra(w: Work, raw: Raw, taken: (id: string) => boolean): EraDef {
  const bias = (b: Raw): Factors => Object.fromEntries(FACTORS.map((f) => [f, Math.round(num(w, b?.[f], 'bias') / 5) * 5])) as Factors;
  let id = str(raw?.name, 14, '時代の名前');
  for (let i = 2; taken(id); i++) id = `${id.replace(/・\d+$/, '')}・${i}`;
  const turn = raw?.turn && typeof raw.turn === 'object' ? raw.turn : null;
  const phases: EraPhase[] = [{ from: 0, name: turn ? str(raw.phase_name ?? '前半', 14, '段階の名前') : 'ずっと', bias: bias(raw?.bias), good: false }];
  if (turn) phases.push({ from: num(w, turn.year, 'turn') || 5, name: str(turn.name, 14, '段階の名前'), bias: bias(turn.bias), ...(turn.crash === true && { crash: 0.25 }) });
  const loan = typeof raw?.loan === 'number' ? Math.min(2, Math.max(0.5, raw.loan)) : 1 + phases[0].bias.kinri / 20; // 書いていなければ、金利の偏りから
  const deposit = typeof raw?.deposit === 'number' ? num(w, raw.deposit, 'deposit') : Math.max(0, 1 + phases[0].bias.kinri / 10);
  return { id, text: str(raw?.text, LENGTH.text, '時代の説明'), hint: str(raw?.hint, LENGTH.text, '時代のヒント'), deposit: deposit / 100, loan: Math.round(loan * 10) / 10, phases };
}

/** 仕事。salary は 20 歳の物価で持ち、手に入れた年の物価で額にする */
function readJob(w: Work, raw: Raw, id: string): AssetDef {
  const x: Partial<Factors> = {};
  for (const f of FACTORS) { const n = num(w, raw?.x?.[f], 'job_x'); if (n) x[f] = n; }
  const name = str(raw?.name, LENGTH.name, '仕事の名前'), pay = num(w, raw?.salary, 'job_salary') || 680;
  return {
    id, name, class: 'non_tradable', tags: ['made', 'work'], text: str(raw?.text, LENGTH.text, '仕事の説明'), appear: { source: 'made' },
    props: { industry: 'made', rank: 1, salary: { mul: [pay, { var: 'price_index' }] } }, industries: { made: { name, x } },
    cashflow: [{ amount: { var: 'salary' }, kind: 'salary' }],
    tick: [{ if: { cond: { age: { max: 49 } }, then: [{ salary_pct: 0.45, target: 'self' }] } }, { salary_pct: { mul: [80, { var: 'factor_last.inflation' }] }, target: 'self' }],
  };
}

/** 夢。値段は 20 歳の物価に直す。30 代からの夢の event で払う */
function readDream(w: Work, raw: Raw): Dream {
  if (!w.things.has('dream')) throw new Bad('夢の資産がない');
  const pieces = [...w.pieces].filter((k) => w.things.has(k)).map((k) => w.ids.get(k)!);
  return { name: str(raw?.name, 24, '夢の名前'), text: str(raw?.text, LENGTH.text, '夢の説明'), asset: w.ids.get('dream')!, price: num(w, raw?.price, 'dream_price') || 3000, pieces };
}
/** 夢のかけらの数 */
const PIECES = 3;

export interface ActRead {
  made: Made; fixes: string[];
  road: string[]; // map の道に置く event（続きでないもの）
  dreamEvent: string | null;
  era: string; dream?: Dream; job?: string;
}

// ---------- AI の答えの形 ----------
/** 投資先の荒さ。AI は数を書かず、これを選ぶ。x：好きなファクターの倍率 */
const RISK: Record<string, { x: number; swing: number; fixed: number; yield: number }> = {
  safe: { x: 1, swing: 3, fixed: 0, yield: 2 }, normal: { x: 2, swing: 12, fixed: 1, yield: 2 }, wild: { x: 3, swing: 28, fixed: 2, yield: 0 },
};
/** 買うとロックされる投資先の、毎年の上乗せ（%） */
const LOCK_BONUS = 2;
const factorOf = (v: Raw) => (FACTORS.includes(v) ? v as Factor : null);
/** スキルの条件の簡単な書き方（factor・dir・stress_min）を、ふつうの条件に直す */
function plainWhen(raw: Raw): Raw {
  if (!raw || typeof raw !== 'object') return raw;
  const out: Raw = { ...raw }, f = factorOf(raw.factor);
  if (f) out.last_factor = { [f]: raw.dir === 'down' ? { max: -5 } : { min: 5 } };
  if (typeof raw.stress_min === 'number') out.stress = { min: raw.stress_min };
  return out;
}
/** AI の答え（stocks・assets・skills を分けて書く形）を、things にまとめる。things で書かれていれば、そのまま */
function plain(raw: Raw): Raw {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw.things)) return raw;
  const things = [
    ...list(raw.stocks).map((s) => {
      const r = RISK[s?.risk] ?? RISK.normal, like = factorOf(s?.likes), hate = factorOf(s?.hates), x: Raw = {};
      if (like) x[like] = r.x;
      if (hate && hate !== like) x[hate] = -1;
      return { key: s?.key, kind: 'stock', name: s?.name, text: s?.text, market: { x, swing: r.swing, fixed: r.fixed + (s?.lock ? LOCK_BONUS : 0), yield: r.yield, lock: s?.lock ? 10 : 0 } };
    }),
    ...list(raw.assets).map((a) => ({ key: a?.key, kind: 'asset', name: a?.name, text: a?.text, parts: [{ cash: a?.cash, stress: a?.stress }], years: a?.years })),
    ...list(raw.skills).map((k) => ({ ...k, kind: 'skill', parts: list(k?.parts).map((p) => ({ ...p, when: plainWhen(p?.when) })) })),
  ];
  return { ...raw, things };
}

/** 1 期（10 年）分の下書きを読む。大事なところ（時代）が読めなければ理由を返し、ほかの読めない event やものは外して進める */
export function readAct(c: Ctx, draft: Raw): ActRead | { error: string } {
  try {
    const raw = plain(draft);
    const n = (c.s.made?.count ?? 0) + 1, fixes: string[] = [];
    const things = list(raw?.things).slice(0, ACT_MAX.things).filter((t) => t && typeof t === 'object');
    // 最初の期は、夢の資産と夢のかけらを作る。夢の資産が書かれていなければ、夢の名前で作る
    const pieceKeys = new Set<string>();
    if (!c.s.dream && raw?.dream && typeof raw.dream === 'object') {
      if (!things.some((t) => t.key === 'dream')) { things.unshift({ key: 'dream', kind: 'asset', name: raw.dream.name, text: raw.dream.text, parts: [] }); fixes.push('夢の資産を、夢の名前で作った'); }
      for (const p of list(raw.dream.pieces).slice(0, PIECES)) {
        let key = String(p?.key ?? `piece${pieceKeys.size}`);
        while (key === 'dream' || things.some((t) => t.key === key)) key += '_';
        pieceKeys.add(key);
        things.push({ key, kind: 'asset', name: p?.name, text: p?.text, parts: [{ cash: p?.cash, stress: p?.stress }] });
      }
    }
    const events = list(raw?.events).slice(0, ACT_MAX.events).filter((e) => e && typeof e === 'object');
    const first = !c.s.dream;
    const newDream = first && things.some((t) => t.key === 'dream');
    const w: Work = {
      c, things: new Map(), fixes, unit: 1 / c.s.price, old: new Set(), pieces: pieceKeys, skills: new Set(things.filter((t) => t.kind === 'skill').map((t) => String(t.key))),
      ids: new Map(things.map((t, i) => [String(t.key), `made_${n}_t${i}`])), events: new Map(events.map((e, i) => [String(e.key), `made_${n}_e${i}`])),
    };
    // 前の期に作った資産も、id で名指しできる。夢の資産は 'dream' で呼べる
    for (const d of c.s.made?.assets ?? []) { const t = oldThing(c, d.id); if (t && !w.ids.has(d.id)) { w.things.set(d.id, t); w.ids.set(d.id, d.id); w.old.add(d.id); } }
    // 夢のかけらは piece1〜piece3 で呼べる（AI に渡す actContext と同じ名前）
    c.s.dream?.pieces.forEach((id, i) => { const t = oldThing(c, id, `piece${i + 1}`); if (t) { w.things.set(t.key, t); w.ids.set(t.key, id); w.old.add(t.key); } });
    if (c.s.dream?.asset) { const t = oldThing(c, c.s.dream.asset, 'dream'); if (t) { w.things.set('dream', t); w.ids.set('dream', c.s.dream.asset); w.old.add('dream'); } }
    if (newDream || c.s.dream) w.dream = 'dream';

    // もの。読めないものは外す。夢の資産は、売れないものにする
    for (const t of things) {
      const key = String(t.key);
      if (key === 'dream') t.kind = 'asset';
      try { w.things.set(key, thing(w, t, key)); } catch (e) { if (!(e instanceof Bad)) throw e; fixes.push(`もの「${key}」を外した：${e.message}`); w.ids.delete(key); w.skills.delete(key); }
    }
    const fresh = () => [...w.things.values()].filter((t) => !w.old.has(t.key));
    const skills: SkillDef[] = [], defs = () => fresh().filter((t) => t.kind !== 'skill').map((t) => toAsset(t, w.ids.get(t.key)!));
    const act = actOf(c.s.age);
    const view = (assets: AssetDef[]): Ctx => ({ s: c.s, db: withMade(c.db, { count: n, assets, skills: [], events: [] }) });
    for (const t of fresh()) fixWeak(w, view(defs()), t);
    const assets = defs();
    for (const a of assets) if (a.class === 'tradable') a.appear = { acts: [act] }; // その期の取引所に並ぶ
    const look = w.c = view(assets);
    for (const t of fresh()) if (t.kind === 'asset') look.db.asset.get(w.ids.get(t.key)!)!.quit = t.key !== 'dream' && !w.pieces.has(t.key) && thingWorth(look, t) > 0;
    for (const t of fresh()) if (t.kind === 'skill') skills.push(toSkill(look, t, w.ids.get(t.key)!));

    // 夢・時代・仕事
    const dream = first && newDream ? readDream(w, raw?.dream) : undefined;
    if (first && !dream) throw new Bad('夢がない');
    const eras: EraDef[] = [readEra(w, raw?.era, (id) => c.db.era.has(id))];
    const jobs: AssetDef[] = first && raw?.job ? [readJob(w, raw.job, `made_${n}_job`)] : [];
    if (jobs.length && !salary(c)) w.salary = Number((jobs[0].props!.salary as { mul: number[] }).mul[0]) * c.s.price;

    // 夢の event は 30 代から（2 期目から）。夢の資産をまだ持っていなければ、手に入れる選択肢をかならず入れる。値段は夢を決めたときのまま（今の物価で）
    const want = !!c.s.dream && !c.s.holdings.some((h) => h.id === c.s.dream!.asset);
    const de = act > 1 && raw?.dream_event && typeof raw.dream_event === 'object' ? { ...raw.dream_event, options: list(raw.dream_event.options) } : null;
    if (de && want) {
      const cost = { cash: -Math.round((c.s.dream!.price * c.s.price) / 10) * 10 }, buys = (o: Raw) => list(o?.effects).some((e) => e?.gain === 'dream');
      if (!de.options.some(buys)) { de.options.unshift({ label: '夢をかなえる', text: 'ついに、この日が来た。', effects: [{ gain: 'dream' }] }); fixes.push('夢の event に、夢を手に入れる選択肢を足した'); }
      de.options = de.options.map((o: Raw) => (buys(o) ? { ...o, effects: [cost, ...list(o.effects).filter((e) => !e?.cash)] } : o));
    }
    const made: EventDef[] = [];
    // 読めない event を外すと、それを続きに呼ぶ event も変わるので、外すものがなくなるまで読み直す
    for (let round = 0; round < 3; round++) {
      made.length = 0;
      let dropped = false;
      events.forEach((e, i) => {
        const id = `made_${n}_e${i}`;
        if (![...w.events.values()].includes(id)) return;
        try { made.push(event(w, e, id)); } catch (x) { if (!(x instanceof Bad)) throw x; fixes.push(`event「${e.name ?? e.key}」を外した：${x.message}`); w.events.delete(String(e.key)); dropped = true; }
      });
      if (!dropped) break;
    }
    let dreamEvent: string | null = null;
    if (de) { try { made.push({ ...event(w, de, `made_${n}_dream`), pile: 'dream' }); dreamEvent = `made_${n}_dream`; } catch (x) { if (!(x instanceof Bad)) throw x; fixes.push(`夢の event を外した：${x.message}`); } }

    // 夢をかなえる選択肢は、かけらが全部そろうまで出さない
    const goal = dream ?? c.s.dream!, buy = (o: OptionDef) => o.effects.some((e) => e.gain_asset?.asset === goal.asset);
    if (dreamEvent && goal.pieces.length) for (const o of made.at(-1)!.options!.filter(buy)) o.cond = { all: goal.pieces.map((id) => ({ has: { asset: id } })) };
    // まだ持っていないかけらは、この期のどこかで手に入るようにする。どの event にもなければ、道の event に選択肢を足す
    const missing = goal.pieces.filter((id) => !c.s.holdings.some((h) => h.id === id));
    const offers = (e: EventDef) => (e.options ?? []).some((o) => o.effects.some((x) => missing.includes(x.gain_asset?.asset ?? '')));
    const host = made.filter((e) => e.id !== dreamEvent && !e.source_asset && !e.cond).at(-1);
    if (missing.length && !made.some(offers) && host) {
      const id = missing[0], name = w.c.db.asset.get(id)!.name;
      host.options!.push({ label: '夢のかけらを取る', text: `${name}を手に入れた。夢に一歩近づいた。`, effects: [{ gain_asset: { asset: id } }] });
      fixes.push(`「${host.name}」に、夢のかけら「${name}」を手に入れる選択肢を足した`);
    }

    const called = new Set(made.flatMap((e) => (e.options ?? []).flatMap((o) => o.effects.flatMap((x) => x.queue_event?.event ?? []))));
    const road = made.filter((e) => e.id !== dreamEvent && !called.has(e.id)).map((e) => e.id);
    if (!road.length && !dreamEvent) throw new Bad('使える event がない');
    return {
      made: { count: n, assets: [...assets, ...jobs], skills, events: made, eras }, fixes, road, dreamEvent, era: eras[0].id,
      ...(dream && { dream }), ...(jobs.length && { job: jobs[0].id }),
    };
  } catch (e) {
    if (e instanceof Bad) return { error: e.message };
    throw e;
  }
}
