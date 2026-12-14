// event を山から引く、起こす
import type { Ctx, CurrentEvent, EventDef, Holding } from './types.ts';
import { check } from './cond.ts';
import { defOf } from './derive.ts';
import { eventOf } from './made.ts';
import { run, type Run } from './effects.ts';
import { EVENT_COOLDOWN, FALLBACK_PILE } from './rules.ts';
import { why } from './why.ts';
import { pick, shuffle, stream, weighted } from './rng.ts';
import { stat } from './stats.ts';

export const byUid = (c: Ctx, uid: number | null): Holding | null => (uid === null ? null : c.s.holdings.find((h) => h.uid === uid) ?? null);

export const weightMult = (c: Ctx, e: EventDef) => stat(c, 'event_weight_mult', 1, (f) => !f.event_ids || f.event_ids.includes(e.id));
export const possible = (c: Ctx, e: EventDef, self: Holding | null) =>
  !(e.once && c.s.seen[e.id]) && (!e.source_asset || !!self) && check(c, e.cond, self);

/** 前に起きてから、十分に年がたったか */
export const rested = (c: Ctx, e: EventDef) => c.s.age - (c.s.seenAge[e.id] ?? -99) >= EVENT_COOLDOWN;
export function markSeen(c: Ctx, e: EventDef) {
  c.s.seen[e.id] = (c.s.seen[e.id] ?? 0) + 1;
  c.s.seenAge[e.id] = c.s.age;
  c.s.log.push({ age: c.s.age, event: e.id, option: null });
}

/** event と、連れてきた資産の組 */
export function pairs(c: Ctx, e: EventDef): (Holding | null)[] {
  return e.source_asset ? c.s.holdings.filter((h) => h.id === e.source_asset) : [null];
}

export function drawFromPile(c: Ctx, pile: string): { event: EventDef; self: Holding | null } | null {
  const r = stream(c.s.seed, 'node', c.s.age);
  const draw = (p: string, fresh: boolean) => {
    const list = c.db.events.filter((e) => e.pile === p && (!fresh || rested(c, e))).flatMap((event) =>
      pairs(c, event).filter((self) => possible(c, event, self)).map((self) => ({ event, self })));
    return weighted(r, list, (x) => (x.event.weight ?? 1) * weightMult(c, x.event));
  };
  // 最近出ていないもの → 暮らしの山 → しかたなければ、最近出たものも
  for (const [p, fresh] of [[pile, true], [FALLBACK_PILE, true], [pile, false], [FALLBACK_PILE, false]] as const) {
    const hit = draw(p, fresh);
    if (hit) return hit;
  }
  return null;
}

/** その年の大きな出費を 1 つ選ぶ */
export function drawTrial(c: Ctx): EventDef {
  return pick(stream(c.s.seed, 'trial', c.s.age), c.db.events.filter((e) => e.pile === 'trial' && e.age === c.s.age && possible(c, e, null)));
}

/** 自動の event を判定する順番。世界の出来事 → 必ず起きるもの → 確率で起きるもの */
export function autoOrder(c: Ctx): { event: string; uid: number | null }[] {
  const all = c.db.events.filter((e) => e.pile === 'auto' && e.timing !== 'settlement')
    .flatMap((e) => pairs(c, e).map((h) => ({ e, item: { event: e.id, uid: h?.uid ?? null } })));
  // 世界の出来事は、遊び方と関係なく同じ年に起きるように、いちばん先に判定する
  const world = c.db.events.filter((e) => e.pile === 'world').map((e) => ({ event: e.id, uid: null }));
  const random = shuffle(stream(c.s.seed, 'auto', c.s.age), all.filter((x) => x.e.chance !== undefined));
  return [...world, ...[...all.filter((x) => x.e.chance === undefined), ...random].map((x) => x.item)];
}
export const rolls = (c: Ctx, e: EventDef, uid: number | null) =>
  e.chance === undefined || stream(c.s.seed, 'roll', c.s.age, e.id, uid ?? 0)() < e.chance * weightMult(c, e);

/** event を始める。選ぶ前に必ず起きる効果は、ここで起こす */
export function startEvent(c: Ctx, e: EventDef, self: Holding | null): CurrentEvent {
  const reason = why(c, e, self); // 効果で状態が変わる前に書く
  markSeen(c, e);
  const r: Run = { self, label: e.name, pile: e.source_asset ? pileOf(c, e, self) : e.pile, texts: [], chips: [] };
  run(c, e.effects ?? [], r);
  const options = (e.options ?? []).flatMap((o, i) => (check(c, o.cond, self) ? [i] : []));
  const texts = e.options ? r.texts : [e.after ?? '', ...r.texts].filter(Boolean);
  if (e.options && !options.length) texts.push('今の自分に選べる道はなかった。そのまま 1 年が過ぎていく。');
  return { eventId: e.id, title: e.name, text: e.text, why: reason, uid: self?.uid ?? null, stage: options.length ? 'choose' : 'result', options, texts, chips: r.chips };
}
/** 資産が連れてきた自動の event も、その資産が家族なら「家族」として数える */
function pileOf(c: Ctx, e: EventDef, self: Holding | null) {
  return self && defOf(c, self).tags.includes('family') ? 'family' : e.pile;
}

export function chooseOption(c: Ctx, cur: CurrentEvent, index: number) {
  const e = eventOf(c, cur.eventId!)!;
  const o = e.options![index];
  const self = byUid(c, cur.uid);
  c.s.log[c.s.log.length - 1].option = o.label;
  const r: Run = { self, label: e.name, note: `${e.name}：${o.label}`, pile: e.source_asset ? pileOf(c, e, self) : e.pile, texts: [], chips: [] };
  run(c, o.effects, r);
  cur.stage = 'result';
  cur.texts = [o.text, ...r.texts].filter(Boolean);
  cur.chips = r.chips;
}
