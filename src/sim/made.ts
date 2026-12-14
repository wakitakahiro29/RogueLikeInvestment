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
    () => ({ salary: int(r, -30, 30) }), () => ({ luck: { p: r() * 0.7, text: 'くじを引いた。', cash: int(r, -700, 2000), stress: int(r, -2, 2), happy: int(r, -2, 2), value: int(r, -80, 120) } }),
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
      { label: 'B を選ぶ', text: '身につけた。', effects: [{ stress: int(r, -1, 2) }, { happy: int(r, -2, 2) }, { gain: 'B' }] },
      { label: '断る', text: '何も変わらない。', effects: [{ happy: int(r, -2, 1) }] },
    ] },
    { key: 'e2', needs: 'A', name: '続き', text: '節目が来た。', options: [
      { label: '賭けに出る', text: 'やってみた。', effects: [{ chance: { p: r(), then: [{ cash: int(r, 0, 3000) }], then_text: '当たった。', else: [{ stress: 2 }], else_text: '外れた。' } }, { change: int(r, -50, 250) }] },
      { label: '手放す', text: '別れを告げた。', effects: [{ lose: true }, { cash: int(r, 0, 1200) }, { gain: 'C' }] },
      { label: '続ける', text: '今まで通り。', effects: [{ stress: 1 }, { happy: 1 }] },
    ] },
  ],
});
