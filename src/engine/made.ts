// その場で作る中身（schema 14 章）。下書き（AI の答え）を調べ、はみ出しを直し、ふつうの event・資産・スキルにする。
// だれが下書きを書くかは、ここでは知らない。話は下書きのまま使い、強さはここで「入口の値段」にして合わせる。
import type { AssetDef, Cond, Ctx, Db, Effect, EventDef, Factor, Made, OptionDef, SkillDef } from './types.ts';
import { ACT_YEARS, CRASH_KEIKI, FACTORS, MANAGED } from './rules.ts';
import { factorOutlook } from './outlook.ts';
import { thingWorth, toAsset, toSkill, WEIGHT, type Market, type Part, type Thing } from './parts.ts';
import { salary } from './derive.ts';

/** 数の幅。はみ出した数は、端に寄せる。金額は 20 歳の物価、割合は % */
const LIMIT: Record<string, [number, number]> = {
  cash: [-200, 300], grow: [-40, 40], stress: [-2, 2], living: [-25, 15], salary: [-20, 20], gain: [-20, 20], loss: [-20, 20], tough: [-2, 2],
  years: [2, 25], end: [-600, 1500],
  x: [-3, 3], fixed: [-20, 15], swing: [0, 35], yield: [0, 8], lock: [0, 20],
  p: [0.03, 0.5], luck_cash: [-500, 1500], luck_stress: [-3, 3], luck_happy: [-3, 3], luck_value: [-60, 100],
  o_cash: [-1500, 600], o_bet: [-1500, 2500], o_stress: [-3, 3], o_happy: [-3, 3], o_living: [-100, 100], o_living_years: [1, 10], o_salary: [-15, 15], o_p: [0.05, 0.95], o_change: [-150, 200], wait: [1, 10],
};
const STEP10 = new Set(['cash', 'grow', 'end', 'luck_cash', 'o_cash', 'o_bet', 'o_living', 'o_change']);
const LENGTH = { name: 18, text: 140, label: 18 };
const MAX = { things: 6, events: 8, parts: 4, effects: 5, options: 3 };
/** 買うロックは 10 年から。値動きする資産の、全部の時代をならした 1 年の増え方の上限（%） */
const LOCK_MIN = 10, RETURN_MAX = { free: 8, locked: 10 };
/** 手に入るものの値打ちのうち、入口で払う割合の下限。何ももらわない選択肢の得の上限。入口で払う額の上限 */
const ENTRY = 0.25, FREE_GIFT = 350, ENTRY_MAX = 3000;
/** 損の下限。これより損な選択肢には、見返りの cash をつける。損なだけの資産は、この年数でなくなる */
const LOSS_MAX = 500, BURDEN_YEARS = 5;

class Bad extends Error {}
type Raw = any;
interface Work { c: Ctx; things: Map<string, Thing>; ids: Map<string, string>; events: Map<string, string>; skills: Set<string>; fixes: string[] }

const list = (v: Raw): Raw[] => (Array.isArray(v) ? v : []);
function num(w: Work, v: Raw, key: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  const [lo, hi] = LIMIT[key], cut = Math.min(hi, Math.max(lo, v));
  if (cut !== v) w.fixes.push(`${key} ${v} → ${cut}`);
  if (STEP10.has(key)) return Math.round(cut / 10) * 10;
  return key === 'p' || key === 'o_p' ? Math.round(cut * 100) / 100 : Math.round(cut);
}
function str(v: Raw, max: number, what: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new Bad(`${what}がない`);
  const s = v.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
  if ([...s].length > max) throw new Bad(`${what}が長い（${[...s].length} 文字）`);
  return s;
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
  for (const k of ['age', 'stress', 'happy']) { const r = range(raw[k]); if (r) out[k] = r; }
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
    for (const k of ['cash', 'stress', 'happy', ...(kind === 'stock' ? ['value'] : [])] as const) { const n = num(w, l[k as 'cash'], `luck_${k}`); if (n) x[k as 'cash'] = n; }
    if (x.cash || x.stress || x.happy || x.value) p.luck = x;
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
  } else if (!t.parts.length) throw new Bad(`「${t.name}」に効果がない`);
  if (kind === 'asset' && raw.years) { t.years = num(w, raw.years, 'years'); const end = num(w, raw.end, 'end'); if (end) t.end = end; }
  return t;
}

/** 損なだけのものを直す。スキルは一生続くので、損な部品を外す。資産は、何年かでなくなるようにする */
function fixWeak(w: Work, look: Ctx, t: Thing) {
  if (t.kind === 'stock' || thingWorth(look, t) >= 0) return;
  if (t.kind === 'asset') { if (!t.years || t.years > BURDEN_YEARS) { t.years = BURDEN_YEARS; w.fixes.push(`${t.name}は ${BURDEN_YEARS} 年でなくなる`); } return; }
  t.parts = t.parts.filter((p) => thingWorth(look, { ...t, parts: [p] }) > 0);
  if (!t.parts.length) throw new Bad(`スキル「${t.name}」に、良いところがない`);
  w.fixes.push(`${t.name}の損な部品を外した`);
}

// ---------- 選択肢 ----------
/** もののやりとりのほかの得（平均）と、手に入るものの値打ち */
interface Sum { cash: number; calm: number; happy: number; rest: number; things: number }
const zero = (): Sum => ({ cash: 0, calm: 0, happy: 0, rest: 0, things: 0 });
const mix = (a: Sum, b: Sum, p = 1) => { for (const k in a) a[k as keyof Sum] += b[k as keyof Sum] * p; return a; };
const others = (s: Sum) => s.cash + s.calm + s.happy + s.rest;

/** 効果。source は、この event を連れてくる資産（なくす・変える の相手）。sum に、おおよその得を足していく */
function effects(w: Work, raw: Raw, source: Thing | null, sum: Sum, deep = false): Effect[] {
  const { c } = w;
  return list(raw).slice(0, MAX.effects).flatMap((e): Effect[] => {
    const n = (k: string, key: string) => num(w, e?.[k], key);
    const got = (k: Raw) => { const t = w.things.get(k); if (!t) throw new Bad(`知らないもの「${k}」`); return t; };
    if (e?.cash) { const v = n('cash', deep ? 'o_bet' : 'o_cash'); sum.cash += v; return [{ cash: v }]; }
    if (e?.stress) { const v = n('stress', 'o_stress'); sum.calm -= v * WEIGHT.stress; return [{ stress: v }]; }
    if (e?.happy) { const v = n('happy', 'o_happy'); sum.happy += v * WEIGHT.happy; return [{ happy: v }]; }
    if (e?.living) { const v = n('living', 'o_living'), years = num(w, e.years ?? 3, 'o_living_years'); sum.rest -= v * years; return v ? [{ living_cost: v, years }] : []; }
    if (e?.salary) { const v = n('salary', 'o_salary'); sum.rest += (v / 100) * (salary(c) / c.s.price) * 12; return v ? [{ salary_pct: v }] : []; }
    if (e?.gain) {
      const t = got(e.gain), id = w.ids.get(t.key)!;
      if (t.kind === 'stock') return [{ market_offer: { asset: id } }];
      sum.things += thingWorth(c, t);
      return [t.kind === 'skill' ? { gain_skill: id } : { gain_asset: { asset: id } }];
    }
    if (e?.lose && source?.kind === 'asset') { sum.things -= thingWorth(c, source) * 0.7; return [{ lose_asset: 'self' }]; }
    if (e?.change && source?.kind === 'asset') { const v = n('change', 'o_change'); sum.things += v * Math.min(12, source.years ?? 12); return v ? [{ cashflow_add: { target: 'self', amount: v } }] : []; }
    if (e?.chance && !deep) {
      const p = num(w, e.chance.p, 'o_p') || 0.5, a = zero(), b = zero(), x = e.chance;
      const then = effects(w, x.then, source, a, true), other = effects(w, x.else, source, b, true);
      mix(mix(sum, a, p), b, 1 - p);
      return [{ chance: { p, then, then_text: str(x.then_text, LENGTH.text, '当たりの文'), else: other, else_text: str(x.else_text, LENGTH.text, '外れの文') } }];
    }
    if (e?.next) {
      const id = w.events.get(e.next);
      if (!id) throw new Bad(`知らない続き「${e.next}」`);
      return [{ queue_event: { event: id, in: num(w, e.in ?? 3, 'wait') } }];
    }
    w.fixes.push(`使えない効果を外した（${Object.keys(e ?? {}).join('・')}）`);
    return [];
  });
}

function option(w: Work, raw: Raw, source: Thing | null): { o: OptionDef; sum: Sum } {
  const sum = zero(), o: OptionDef = { label: str(raw?.label, LENGTH.label, '選択肢の名前'), text: str(raw?.text, LENGTH.text, '選んだあとの文'), effects: effects(w, raw?.effects, source, sum) };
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
function beats(a: { o: OptionDef; sum: Sum }, b: { o: OptionDef; sum: Sum }) {
  if ([a, b].some((x) => x.o.effects.some((e) => 'queue_event' in e || 'market_offer' in e))) return false;
  return (Object.keys(a.sum) as (keyof Sum)[]).every((k) => a.sum[k] >= b.sum[k] - 1e-9);
}

function event(w: Work, raw: Raw, id: string): EventDef {
  const source = raw?.needs ? w.things.get(raw.needs) ?? null : null;
  let options = list(raw?.options).slice(0, MAX.options).map((o) => option(w, o, source));
  for (const o of [...options]) if (options.length > 1 && options.some((x) => x !== o && beats(x, o))) { options = options.filter((x) => x !== o); w.fixes.push(`負けている「${o.o.label}」を外した`); }
  if (options.length < 2) throw new Bad('選ぶ意味のある選択肢が 2 つない');
  return {
    id, name: str(raw.name, LENGTH.name, '題'), pile: 'made', text: str(raw.text, LENGTH.text, '選ぶ前の文'), options: options.map((x) => x.o),
    ...(source?.kind === 'asset' && { source_asset: w.ids.get(source.key) }), ...(source?.kind === 'skill' && { cond: { has_skill: w.ids.get(source.key) } }),
  };
}

/** 下書き（events の 1 つ目が始まり）を、今の人生で使える形にする。形がおかしければ、理由を返す */
export function readMade(c: Ctx, raw: Raw): { made: Made; first: string; fixes: string[] } | { error: string } {
  try {
    const n = (c.s.made?.count ?? 0) + 1, fixes: string[] = [];
    const things = list(raw?.things).slice(0, MAX.things), events = list(raw?.events).slice(0, MAX.events);
    if (!events.length) throw new Bad('event がない');
    const w: Work = {
      c, things: new Map(), fixes, skills: new Set(things.filter((t) => t?.kind === 'skill').map((t) => String(t.key))), ids: new Map(things.map((t, i) => [String(t?.key), `made_${n}_t${i}`])), events: new Map(events.map((e, i) => [String(e?.key), `made_${n}_e${i}`])),
    };
    // 条件の中で、いっしょに作るものを名指しできるように、先に名前だけの db を見せる
    for (const t of things) w.things.set(String(t?.key), thing(w, t, String(t?.key)));
    const skills: SkillDef[] = [], defs = () => [...w.things.values()].filter((t) => t.kind !== 'skill').map((t) => toAsset(t, w.ids.get(t.key)!));
    const view = (assets: AssetDef[]): Ctx => ({ s: c.s, db: withMade(c.db, { count: n, assets, skills: [], events: [] }) });
    for (const t of w.things.values()) fixWeak(w, view(defs()), t);
    const assets = defs(), look = w.c = view(assets);
    // 損なだけのものは、自分からはやめられない
    for (const t of w.things.values()) if (t.kind === 'asset') look.db.asset.get(w.ids.get(t.key)!)!.quit = thingWorth(look, t) > 0;
    for (const t of w.things.values()) if (t.kind === 'skill') skills.push(toSkill(look, t, w.ids.get(t.key)!));
    const made = events.map((e, i) => event(w, e, `made_${n}_e${i}`));
    return { made: { count: n, assets, skills, events: made }, first: made[0].id, fixes };
  } catch (e) {
    if (e instanceof Bad) return { error: e.message };
    throw e;
  }
}

/** もとの db に、この人生で作ったものを足した db。もとの db は変えない */
export function withMade(db: Db, m: Made | undefined): Db {
  if (!m) return db;
  const add = <T extends { id: string }>(old: T[], map: Map<string, T>, more: T[]) => { const fresh = more.filter((x) => !map.has(x.id)); return [[...old, ...fresh], new Map([...map, ...fresh.map((x) => [x.id, x] as const)])] as [T[], Map<string, T>]; };
  const [assets, asset] = add(db.assets, db.asset, m.assets), [skills, skill] = add(db.skills, db.skill, m.skills), [events, event] = add(db.events, db.event, m.events);
  return { ...db, assets, asset, skills, skill, events, event };
}
export const joinMade = (a: Made | undefined, b: Made): Made => (a ? { count: b.count, assets: [...a.assets, ...b.assets], skills: [...a.skills, ...b.skills], events: [...a.events, ...b.events] } : b);
