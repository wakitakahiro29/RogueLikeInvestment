import { eraNow } from '../engine/derive.ts';
import { milestoneAt } from '../engine/map.ts';
import { ACT_YEARS, NODE_TYPES, START_AGE, TRADE_NODES, TRIAL } from '../engine/rules.ts';
import { app } from './app.ts';
import { HEAD, header } from './header.ts';
import { openHelp } from './parts.ts';
import { dashedLine, Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

const ROW = 58, TOP = HEAD + 24, BOTTOM = H - 34;

export class MapScreen extends Screen {
  constructor() { super('Map'); }
  draw() {
    const { game } = app;
    const { s, c } = game;
    const rows = s.map.rows;
    const height = rows.length * ROW + 30;
    const first = START_AGE + (s.map.act - 1) * ACT_YEARS;
    const py = (i: number) => TOP + height - 40 - i * ROW;
    const px = (i: number, k: number) => { const n = rows[i].length; return n === 1 ? 200 : n === 2 ? 140 + k * 120 : 90 + k * 110; };
    const reach = game.reachable();

    this.panel(PAD, TOP, W - PAD * 2, height, { fill: C.well, r: 16 });
    const g = this.add.graphics();
    this.body.add(g);
    rows.forEach((row, i) => row.forEach((n, k) => n.next.forEach((j) => {
      const walked = s.path[i] === k && (s.path[i + 1] === j || (i + 1 === game.row && reach.includes(j)));
      g.lineStyle(walked ? 3 : 2, walked ? C.gold : C.line, 1);
      if (walked) g.lineBetween(px(i, k), py(i), px(i + 1, j), py(i + 1));
      else dashedLine(g, px(i, k), py(i), px(i + 1, j), py(i + 1), 4, 5);
    })));
    rows.forEach((row, i) => {
      const age = first + i;
      this.text(PAD + 10, py(i) - 9, String(age), { size: 12, num: true, color: i === game.row ? T.gold : T.faint });
      row.forEach((n, k) => {
        const open = i === game.row && reach.includes(k), done = s.path[i] === k, past = i < game.row;
        const trial = n.type === 'trial', milestone = trial || n.type === 'milestone'; // 1 つにまとまる段
        const x = px(i, k), y = py(i), r = milestone ? 24 : 21;
        const trade = TRADE_NODES.includes(n.type);
        const fill = done ? C.gold : trial ? C.badBg : milestone ? C.goldDeep : trade ? C.goodBg : C.button;
        this.panel(x - r, y - r, r * 2, r * 2, { fill, r: milestone ? 14 : r, stroke: trial ? C.red : open || milestone ? C.gold : trade && !past ? 0x3dd6b0 : undefined, lw: 2, alpha: past && !done ? 0.4 : 1 });
        const name = trial ? TRIAL.name : milestone ? milestoneAt(app.db, age)!.name : '';
        const mark = trial ? TRIAL.mark : milestone ? name[0] : NODE_TYPES[n.type].mark;
        this.text(x, y - 13, mark, { size: 17, bold: true, align: 'center', color: done ? T.dark : past ? T.faint : trial ? T.bad : trade ? T.good : open || milestone ? T.gold : n.type === 'era' ? T.era : T.soft });
        if (milestone) this.text(x + r + 8, y - 10, name, { size: 12, bold: true, color: trial ? T.badSoft : '#F7D98A' });
        if (open) {
          this.tap(x - 29, y - 29, 58, 58, () => { game.chooseNode(k); app.go(this); });
          const ring = this.add.circle(x, y, r + 5).setStrokeStyle(2, C.gold, 0.9);
          this.body.add(ring);
          this.tweens.add({ targets: ring, scale: 1.18, alpha: 0, duration: 1100, repeat: -1 });
        }
      });
    });

    this.frame(TOP, BOTTOM, TOP + height);
    header(this, `${s.age}歳`);
    this.text(PAD, HEAD, '取＝売り買いできる　時＝限定の資産が出やすい', { size: 11, color: T.mute });
    this.text(W - PAD, HEAD, `${eraNow(c)}の時代`, { size: 12, bold: true, align: 'right', color: T.era });

    this.fit(W / 2, BOTTOM + 8, Object.values(NODE_TYPES).map((n) => `${n.mark}＝${n.name}`).join('  '), W - 16, { size: 10, color: T.mute, align: 'center' });
    const y = py(game.row);
    this.scrollTo(y - BOTTOM + 90);
    if (!app.helpSeen()) openHelp(this); // はじめての人には、遊び方を 1 度だけ出す
  }
}
