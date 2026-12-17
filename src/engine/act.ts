// AI に次の 10 年を作ってもらうときに渡す、今の人生のまとめ。金額は今の物価の万円
import type { Ctx } from './types.ts';
import { actOf, assetTotal, debtTotal, defOf, goalTotal, isLocked, livingCost, salary } from './derive.ts';
import { ACT_YEARS, END_AGE, START_AGE } from './rules.ts';
import { holdLeft } from './dream.ts';

const yen = (n: number) => Math.round(n);

export interface ActContext {
  act: number; from: number; to: number; end: number;
  wish: { dream: string; world: string };
  dream: null | { name: string; text: string; kind: string; amount?: number; price?: number; held: boolean; holdLeft: number | null };
  money: { cash: number; total: number; assets: number; debt: number; salary: number; living: number };
  stress: number;
  holdings: { key: string | null; name: string; value: number; locked: boolean; kind: string }[];
  skills: string[];
  eras: { name: string; text: string }[];
  story: { age: number; event: string; choice: string | null; result?: string; got?: string[] }[]; // 選んだこと。次の期は、これをいちばん大事に拾う
  coming: { age: number; event: string }[];
}

/** 次の期を作るための、今のまとめ。期のはじめ（その期の中身を足す前）に呼ぶ */
export function actContext(c: Ctx): ActContext {
  const { s, db } = c, act = actOf(s.age), from = START_AGE + (act - 1) * ACT_YEARS, d = s.dream;
  const left = d ? holdLeft(c) : null;
  return {
    act, from, to: from + ACT_YEARS - 1, end: END_AGE,
    wish: s.wish ?? { dream: '', world: '' },
    dream: d ? { name: d.name, text: d.text, kind: d.kind, ...(d.kind === 'money' ? { amount: d.amount } : { price: yen((d.price ?? 0) * s.price) }), held: left !== null, holdLeft: left } : null,
    money: { cash: yen(s.cash), total: yen(goalTotal(c)), assets: yen(assetTotal(c)), debt: yen(debtTotal(c)), salary: yen(salary(c)), living: yen(livingCost(c)) },
    stress: s.stress,
    holdings: s.holdings.filter((h) => !defOf(c, h).engine_managed).map((h) => {
      const x = defOf(c, h);
      return { key: x.tags.includes('made') && x.parts ? h.id : null, name: x.name, value: yen(h.value), locked: isLocked(c, h), kind: x.class === 'tradable' ? '値動きする資産' : x.tags.includes('work') ? '仕事' : '売れないもの' };
    }),
    skills: s.skills.map((id) => db.skill.get(id)?.name ?? id),
    eras: s.eras.slice(0, act - 1).map((id) => ({ name: id, text: db.era.get(id)?.text ?? '' })),
    story: s.log.filter((l) => l.age >= from - ACT_YEARS).map((l) => {
      const e = db.event.get(l.event), o = e?.options?.find((x) => x.label === l.option);
      const got = (o?.effects ?? []).flatMap((x) => {
        const id = x.gain_asset?.asset ?? x.gain_skill ?? x.market_offer?.asset;
        return id ? [db.asset.get(id)?.name ?? db.skill.get(id)?.name ?? id] : [];
      });
      return { age: l.age, event: e?.name ?? l.event, choice: l.option, ...(o && { result: o.text }), ...(got.length && { got }) };
    }),
    coming: s.queuedEvents.filter((q) => db.event.get(q.event)?.pile === 'made').map((q) => ({ age: q.age, event: db.event.get(q.event)!.name })),
  };
}
