// event を起こす、選ぶ
import type { Ctx, CurrentEvent, EventDef, Holding } from './types.ts';
import { check } from './cond.ts';
import { run, type Run } from './effects.ts';
import { why } from './why.ts';
import { stat } from './stats.ts';

export const byUid = (c: Ctx, uid: number | null): Holding | null => (uid === null ? null : c.s.holdings.find((h) => h.uid === uid) ?? null);

export const weightMult = (c: Ctx, e: EventDef) => stat(c, 'event_weight_mult', 1, (f) => !f.event_ids || f.event_ids.includes(e.id));
export const possible = (c: Ctx, e: EventDef, self: Holding | null) =>
  !(e.once && c.s.seen[e.id]) && (!e.source_asset || !!self) && check(c, e.cond, self);

export function markSeen(c: Ctx, e: EventDef) {
  c.s.seen[e.id] = (c.s.seen[e.id] ?? 0) + 1;
  c.s.seenAge[e.id] = c.s.age;
  c.s.log.push({ age: c.s.age, event: e.id, option: null });
}

/** event を始める。選ぶ前に必ず起きる効果は、ここで起こす */
export function startEvent(c: Ctx, e: EventDef, self: Holding | null): CurrentEvent {
  const reason = e.because ?? why(c, e, self); // 効果で状態が変わる前に書く
  markSeen(c, e);
  const r: Run = { self, label: e.name, pile: e.pile, texts: [], chips: [] };
  run(c, e.effects ?? [], r);
  const options = (e.options ?? []).flatMap((o, i) => (check(c, o.cond, self) ? [i] : []));
  const texts = e.options ? r.texts : [e.after ?? '', ...r.texts].filter(Boolean);
  if (e.options && !options.length) texts.push('今の自分に選べる道はなかった。そのまま 1 年が過ぎていく。');
  return { eventId: e.id, title: e.name, text: e.text, why: reason, uid: self?.uid ?? null, stage: options.length ? 'choose' : 'result', options, texts, chips: r.chips };
}

export function chooseOption(c: Ctx, cur: CurrentEvent, index: number) {
  const e = c.db.event.get(cur.eventId!)!;
  const o = e.options![index];
  const self = byUid(c, cur.uid);
  c.s.log[c.s.log.length - 1].option = o.label;
  const r: Run = { self, label: e.name, note: `${e.name}：${o.label}`, pile: e.pile, texts: [], chips: [] };
  run(c, o.effects, r);
  cur.stage = 'result';
  cur.texts = [o.text, ...r.texts].filter(Boolean);
  cur.chips = r.chips;
}
