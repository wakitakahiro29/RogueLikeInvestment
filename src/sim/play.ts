import { Game } from '../engine/game.ts';
import type { Db } from '../engine/types.ts';
import { stream } from '../engine/rng.ts';
import { randomAct } from './made.ts';
import type { Policy } from './policies.ts';

/** 1 回の人生を、画面なしで遊ぶ。期の中身は、AI の代わりに、でたらめな下書き（randomAct）で作る */
export function play(db: Db, seed: number, p: Policy, onStep?: (g: Game) => void): Game {
  const g = Game.start(db, seed, { dream: '', world: '' });
  const r = stream(seed, 'player', p.name), dice = stream(seed, 'made', p.name);
  for (let guard = 0; guard < 5000; guard++) {
    onStep?.(g);
    switch (g.s.phase) {
      case 'map':
        if (g.waiting) { const got = g.addAct(randomAct(g.db, dice, !g.s.dream)); if ('error' in got) g.useQuiet(); }
        g.chooseNode(p.node(g, r)); break;
      case 'event': g.choose(p.option(g, r)); break;
      case 'market': p.market(g, r); g.settle(); break;
      case 'settlement': g.nextYear(); break;
      case 'end': return g;
    }
  }
  throw new Error(`終わらない人生 seed=${seed}`);
}
