import { Game } from '../engine/game.ts';
import type { Db } from '../engine/types.ts';
import { stream } from '../engine/rng.ts';
import type { Policy } from './policies.ts';

export function play(db: Db, seed: number, p: Policy, onStep?: (g: Game) => void): Game {
  const g = Game.start(db, seed);
  const r = stream(seed, 'player', p.name);
  for (let guard = 0; guard < 5000; guard++) {
    onStep?.(g);
    switch (g.s.phase) {
      case 'map': g.chooseNode(p.node(g, r)); break;
      case 'event': if (g.s.current!.stage === 'choose') g.choose(p.option(g, r)); else g.next(); break;
      case 'skill': g.chooseSkill(p.skill(g, r)); break;
      case 'pension': g.choosePension(r() < 0.5); break;
      case 'market': p.market(g, r); g.settle(); break;
      case 'settlement': g.nextYear(); break;
      case 'end': return g;
    }
  }
  throw new Error(`終わらない人生 seed=${seed}`);
}
