// AI の代わりに、でたらめな下書きを作る（AI の答えと同じ形：src/ai/schema.ts）。どんな組み合わせが来ても、ゲームが壊れないかを見るため。数はわざと幅の外まで振る
import { FACTORS } from '../engine/rules.ts';
import type { Db } from '../engine/types.ts';
import { int, pick, type Rng } from '../engine/rng.ts';

const when = (r: Rng) => pick(r, [
  () => ({ factor: pick(r, FACTORS), dir: pick(r, ['up', 'down']) }),
  () => ({ stress_min: int(r, 0, 10) }),
  () => ({ has: 'dream' }),
])();
const part = (r: Rng) => {
  const p: any = pick(r, [
    () => ({ stress: int(r, -3, 3) }), () => ({ living: int(r, -35, 20) }), () => ({ salary: int(r, -30, 30) }),
    () => ({ gain: int(r, -30, 30) }), () => ({ loss: int(r, -30, 30) }), () => ({ tough: int(r, -3, 3) }),
  ])();
  return r() < 0.45 ? { ...p, when: when(r) } : p;
};

/** でたらめな 1 期分（金額は今の物価の万円のつもりで、わざと幅の外まで振る） */
export function randomAct(db: Db, r: Rng, first: boolean) {
  const f = () => Object.fromEntries(FACTORS.map((k) => [k, int(r, -15, 15)]));
  const stocks = [...Array(int(r, 2, 7)).keys()].map((i) => ({
    key: `s${i}`, name: `投資先${i}`, text: '値動きする。', likes: pick(r, FACTORS), ...(r() < 0.5 && { hates: pick(r, FACTORS) }),
    risk: pick(r, ['safe', 'normal', 'wild', 'ほか']), lock: r() < 0.2,
  }));
  const big = first && r() < 0.6;
  const assets = [...Array(int(r, 0, 4)).keys()].map((i) => ({ key: `a${i}`, name: `資産${i}`, text: '持つもの。', cash: int(r, -250, 400), stress: int(r, -3, 3), ...(r() < 0.4 && { years: int(r, 1, 30) }) }));
  if (big) assets.push({ key: 'dream', name: '夢の城', text: '城。', cash: int(r, -200, 0), stress: 0 });
  const skills = [...Array(int(r, 0, 3)).keys()].map((i) => ({ key: `k${i}`, name: `技${i}`, text: '性格。', parts: [...Array(int(r, 1, 3)).keys()].map(() => part(r)) }));
  const keys = [...stocks, ...assets.filter((a) => a.key !== 'dream'), ...skills].map((x) => x.key).concat(first ? ['p0', 'p1', 'p2'] : []);
  const opt = (label: string) => ({ label, text: '選んだ。', effects: [
    pick(r, [{ cash: int(r, -800, 400) }, { stress: int(r, -2, 3) }]),
    ...(r() < 0.5 && keys.length ? [{ gain: pick(r, keys) }] : []),
    ...(r() < 0.2 ? [{ chance: { p: r(), then_cash: int(r, 0, 2000), then_text: '当たった。', else_cash: -int(r, 0, 300), else_text: '外れた。' } }] : []),
  ] });
  const events = [...Array(int(r, 3, 9)).keys()].map((i) => ({
    key: `e${i}`, name: `出来事${i}`, text: '何かが起きた。', scene: 'town person @envelope',
    options: [opt('A'), opt('B'), ...(r() < 0.5 ? [opt('C')] : [])],
  }));
  return {
    ...(first && {
      dream: { name: '夢の城', text: '城を買う。', price: int(r, -100, 60000), pieces: [...Array(int(r, 0, 4)).keys()].map((i) => ({ key: `p${i}`, name: `かけら${i}`, text: 'かけら。', cash: int(r, -100, 100), stress: int(r, -3, 3) })) },
      job: { name: '会社員', text: '働く。', salary: int(r, 150, 600) },
    }),
    era: { name: `時代${int(r, 1, 99)}`, text: '時代。', hint: 'ヒント。', bias: f() },
    stocks, assets, skills, events,
    dream_event: { key: 'd', name: '夢', text: '夢が近づいた。', options: [{ label: '払う', text: '払った。', effects: [{ cash: -int(r, 300, 50000) }, { gain: 'dream' }] }, { label: '待つ', text: '待った。', effects: [{ stress: 1 }] }] },
  };
}
