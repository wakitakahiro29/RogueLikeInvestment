import { Game } from '../engine/game.ts';
import type { Db } from '../engine/types.ts';
import { pick, stream } from '../engine/rng.ts';
import { START_AGE } from '../engine/rules.ts';
import { randomAct, randomDraft } from './made.ts';
import type { Policy } from './policies.ts';

/** made：でたらめに作った中身を混ぜる回数（期のはじめごと）。出てきた event は、破産しそうなもののほかから、でたらめに選ぶ。
 * ai：中身を全部 AI が作る版を、でたらめな 1 期分で遊ぶ */
export function play(db: Db, seed: number, p: Policy, onStep?: (g: Game) => void, made = 0, ai = false): Game {
  const g = Game.start(db, seed, ai ? { dream: '', world: '' } : undefined);
  const r = stream(seed, 'player', p.name), dice = stream(seed, 'made', p.name);
  let next = START_AGE + 1;
  for (let guard = 0; guard < 5000; guard++) {
    onStep?.(g);
    switch (g.s.phase) {
      case 'map':
        if (g.waiting) { const got = g.addAct(randomAct(g.db, dice, !g.s.dream)); if ('error' in got) g.useClassic(); }
        if (made && g.s.age >= next) {
          next += 15;
          for (let i = 0; i < made; i++) g.addMade(randomDraft(g.db, dice), 1 + i * 2);
        }
        g.chooseNode(p.node(g, r)); break;
      case 'event': {
        const cur = g.s.current!;
        if (['made', 'dream'].includes(g.db.event.get(cur.eventId!)!.pile)) {
          const ok = cur.options.filter((i) => !g.danger(i));
          g.choose(pick(dice, ok.length ? ok : cur.options));
        } else g.choose(p.option(g, r));
        break;
      }
      case 'skill': g.chooseSkill(p.skill(g, r)); break;
      case 'pension': g.choosePension(r() < 0.5); break;
      case 'market': p.market(g, r); g.settle(); break;
      case 'settlement': g.nextYear(); break;
      case 'end': return g;
    }
  }
  throw new Error(`終わらない人生 seed=${seed}`);
}
