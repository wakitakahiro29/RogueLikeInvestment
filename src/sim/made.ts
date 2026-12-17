// AI の代わりに、でたらめな下書きを作る。どんな組み合わせが来ても、ゲームが壊れないかを見るため。数はわざと幅の外まで振る
import { FACTORS } from '../engine/rules.ts';
import type { Db } from '../engine/types.ts';
import { int, pick, type Rng } from '../engine/rng.ts';

const when = (db: Db, r: Rng) => pick(r, [
  () => ({ era: [pick(r, db.eras).id] }),
  () => ({ last_factor: { [pick(r, FACTORS)]: r() < 0.5 ? { min: 5 } : { max: -5 } } }),
  () => ({ age: r() < 0.5 ? { min: int(r, 30, 60) } : { max: int(r, 30, 60) } }),
  () => ({ stress: r() < 0.5 ? { min: 4 } : { max: 2 } }),
  () => ({ [r() < 0.5 ? 'has' : 'lacks']: pick(r, ['spouse', 'child', 'job', 'pet', 'home']) }),
])();
const part = (db: Db, r: Rng, kind: string) => {
  const p: any = pick(r, [
    () => ({ cash: int(r, -250, 400) }), () => ({ cash: int(r, -100, 300), grow: int(r, -50, 50) }), () => ({ stress: int(r, -3, 3) }), () => ({ living: int(r, -35, 20) }),
    () => ({ salary: int(r, -30, 30) }), () => ({ luck: { p: r() * 0.7, text: 'くじを引いた。', cash: int(r, -700, 2000), stress: int(r, -2, 2), value: int(r, -80, 120) } }),
    ...(kind === 'skill' ? [() => ({ gain: int(r, -30, 30) }), () => ({ loss: int(r, -30, 30) }), () => ({ tough: int(r, -3, 3) })] : []),
  ])();
  return r() < 0.45 ? { ...p, when: when(db, r) } : p;
};
const thing = (db: Db, r: Rng, key: string, kind: string) => ({
  key, kind, name: `作りもの${key}`, text: '試しに作ったもの。', parts: [...Array(int(r, 1, 3)).keys()].map(() => part(db, r, kind)).concat(kind === 'stock' ? [] : [{ stress: pick(r, [-1, 1]) }]),
  ...(r() < 0.4 && { years: int(r, 1, 30), end: int(r, -800, 2000) }),
  ...(kind === 'stock' && { market: { x: { [pick(r, FACTORS)]: int(r, -4, 4), [pick(r, FACTORS)]: int(r, -4, 4) }, fixed: int(r, -15, 25), swing: int(r, 0, 45), yield: int(r, 0, 10), lock: pick(r, [0, 0, 0, 5, 15]) } }),
});
/** 始まり（A かスキル B を得る）→ 続き（A を育てるか、手放すか、値動きする C に替えるか） */
export const randomDraft = (db: Db, r: Rng) => ({
  things: [thing(db, r, 'A', 'asset'), thing(db, r, 'B', 'skill'), thing(db, r, 'C', 'stock')],
  events: [
    { key: 'e1', name: '始まり', text: '誘いが来た。', options: [
      { label: 'A を選ぶ', text: '始めた。', effects: [{ cash: int(r, -600, 300) }, { gain: 'A' }, { next: 'e2', in: int(r, 2, 6) }] },
      { label: 'B を選ぶ', text: '身につけた。', effects: [{ stress: int(r, -1, 2) }, { gain: 'B' }] },
      { label: '断る', text: '何も変わらない。', effects: [] },
    ] },
    { key: 'e2', needs: 'A', name: '続き', text: '節目が来た。', options: [
      { label: '賭けに出る', text: 'やってみた。', effects: [{ chance: { p: r(), then: [{ cash: int(r, 0, 3000) }], then_text: '当たった。', else: [{ stress: 2 }], else_text: '外れた。' } }, { change: int(r, -50, 250) }] },
      { label: '手放す', text: '別れを告げた。', effects: [{ lose: true }, { cash: int(r, 0, 1200) }, { gain: 'C' }] },
      { label: '続ける', text: '今まで通り。', effects: [{ stress: 1 }] },
    ] },
  ],
});

/** AI が中身を全部作る版の、でたらめな 1 期分（金額は今の物価の万円のつもりで、わざと幅の外まで振る） */
export function randomAct(db: Db, r: Rng, first: boolean) {
  const f = () => Object.fromEntries(FACTORS.map((k) => [k, int(r, -15, 15)]));
  const stocks = [...Array(int(r, 3, 8)).keys()].map((i) => thing(db, r, `s${i}`, 'stock'));
  const others = [...Array(int(r, 2, 6)).keys()].map((i) => thing(db, r, `t${i}`, pick(r, ['asset', 'skill'])));
  const opt = (label: string) => ({ label, text: '選んだ。', effects: [
    pick(r, [{ cash: int(r, -800, 400) }, { stress: int(r, -2, 3) }, { salary: int(r, -20, 20) }, { living: int(r, -50, 80), years: int(r, 1, 6) }]),
    ...(r() < 0.5 ? [{ gain: pick(r, others).key }] : []),
    ...(r() < 0.2 ? [{ chance: { p: r(), then_cash: int(r, 0, 2000), then_text: '当たった。', else_stress: 2, else_text: '外れた。' } }] : []),
  ] });
  const events = [...Array(int(r, 4, 16)).keys()].map((i) => ({ key: `e${i}`, name: `出来事${i}`, text: '何かが起きた。', scene: 'town person @envelope', options: [opt('A'), opt('B'), ...(r() < 0.5 ? [opt('C')] : [])] }));
  const big = r() < 0.6;
  return {
    ...(first && {
      dream: big ? { name: '夢の城', text: '城を買う。', kind: 'asset', hold: int(r, 0, 5) } : { name: '大金持ち', text: 'お金がほしい。', kind: 'money', amount: int(r, 1000, 60000) },
      job: { name: '会社員', text: '働く。', salary: int(r, 150, 600), x: f() },
    }),
    era: { name: `時代${int(r, 1, 99)}`, text: '時代。', hint: 'ヒント。', bias: f(), deposit: r() * 3, loan: r() * 2, ...(r() < 0.3 && { turn: { year: int(r, 2, 9), name: '後半', bias: f(), crash: r() < 0.5 } }) },
    things: [...(first && big ? [{ key: 'dream', kind: 'asset', name: '夢の城', text: '城。', parts: [{ cash: int(r, -200, 0) }] }] : []), ...stocks, ...others],
    dream_event: { key: 'd', name: '夢', text: '夢が近づいた。', options: [{ label: '払う', text: '払った。', effects: [{ cash: -int(r, 300, 50000) }, { gain: 'dream' }] }, { label: '待つ', text: '待った。', effects: [{ stress: 1 }] }] },
    events,
  };
}
