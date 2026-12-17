// 自動で遊ぶ player。画面と同じ Game の操作だけを使う。中身は AI が作るので、資産の id は知らない
import type { Game } from '../engine/game.ts';
import { loanRoom } from '../engine/market.ts';
import { pick, type Rng } from '../engine/rng.ts';

export interface Policy {
  name: string;
  node(g: Game, r: Rng): number;
  option(g: Game, r: Rng): number;
  market(g: Game, r: Rng): void;
}

/** 破産しそうな選択肢は避けて、あとはでたらめに選ぶ */
const careful = (g: Game, r: Rng) => { const all = g.s.current!.options, ok = all.filter((i) => !g.danger(i)); return pick(r, ok.length ? ok : all); };

export const POLICIES: Policy[] = [
  {
    name: '適当', node: (g, r) => pick(r, g.reachable()), option: (g, r) => pick(r, g.s.current!.options),
    market: (g, r) => {
      if (r() < 0.6 && g.s.candidates.length) g.buy(pick(r, g.s.candidates), Math.max(0, g.s.cash) * (0.3 + 0.7 * r()));
      if (r() < 0.15 && g.s.holdings.length) { const h = pick(r, g.s.holdings); g.sell(h.uid, h.value * r()); }
      if (r() < 0.1) { const k = r() < 0.5 ? 'card' : 'bank'; g.borrow(k, loanRoom(g.c, k) * r()); }
    },
  },
  { name: '預金だけ', node: (g, r) => pick(r, g.reachable()), option: careful, market: () => {} },
  { name: 'おまかせ', node: (g, r) => pick(r, g.reachable()), option: careful, market: (g) => g.applySuggestion() },
];
