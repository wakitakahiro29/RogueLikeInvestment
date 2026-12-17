import { eraNow } from '../engine/derive.ts';
import { milestoneAt } from '../engine/map.ts';
import { ACT_YEARS, START_AGE } from '../engine/rules.ts';
import { app } from './app.ts';
import { HEAD, header } from './header.ts';
import { openHelp } from './parts.ts';
import { dashedLine, Screen } from './screen.ts';
import { C, H, hex, LOOK, PAD, T, W } from './theme.ts';

const ROW = 102, TILE = 70, LEFT = 58;

/** 道を選ぶ画面。今選べるマスだけを色で塗り、先のマスは白、通りすぎたマスはうすくする */
export class MapScreen extends Screen {
  constructor() { super('Map'); }
  draw() {
    const { game } = app, { s, c } = game, rows = s.map.rows;
    const first = START_AGE + (s.map.act - 1) * ACT_YEARS, height = rows.length * ROW + 24;
    const room = W - PAD - LEFT, mid = LEFT + room / 2;
    const wide = (n: number) => (n === 1 ? 196 : n === 2 ? 130 : 98);
    const py = (i: number) => HEAD + height - 60 - i * ROW;
    const px = (i: number, k: number) => { const n = rows[i].length, gap = n === 2 ? 156 : (room - 98) / 2; return mid + (k - (n - 1) / 2) * gap; };
    const reach = game.reachable();

    const g = this.add.graphics();
    this.body.add(g);
    rows.forEach((row, i) => row.forEach((n, k) => n.next.forEach((j) => {
      const x1 = px(i, k), y1 = py(i) - TILE / 2, x2 = px(i + 1, j), y2 = py(i + 1) + TILE / 2;
      const walked = s.path[i] === k && (s.path[i + 1] === j || (i + 1 === game.row && reach.includes(j)));
      g.lineStyle(walked ? 5 : 2.5, walked ? C.head : C.line2, 1);
      if (walked) g.lineBetween(x1, y1, x2, y2);
      else dashedLine(g, x1, y1, x2, y2, 5, 6);
    })));
    rows.forEach((row, i) => {
      const age = first + i, now = i === game.row, y = py(i);
      this.text(PAD + 13, y - 14, String(age), { size: now ? 24 : 18, num: true, align: 'center', color: now ? T.text : T.mute });
      row.forEach((n, k) => {
        const open = now && reach.includes(k), done = s.path[i] === k, look = LOOK[n.type], w = wide(row.length), x = px(i, k);
        const name = n.event ? game.db.event.get(n.event)!.name : n.type === 'milestone' ? milestoneAt(app.db, age)!.name : look.name;
        const lit = open || done, dim = !lit && i <= game.row;
        const color = lit ? (look.dark ? T.text : T.white) : dim ? T.faint : look.ink ?? hex(look.fill);
        const from = this.body.length;
        if (open) this.panel(x - w / 2, y - TILE / 2 + 5, w, TILE, { fill: look.edge, r: 18 });
        this.panel(x - w / 2, y - TILE / 2, w, TILE, { fill: lit ? look.fill : dim ? C.well : C.panel, r: 18, stroke: lit ? undefined : dim ? C.line : look.dark ? C.gold : look.fill, lw: 2 });
        if (row.length === 1) {
          this.icon(look.icon, x - w / 2 + 36, y, 34, color);
          this.fit(x + 22, y - 15, name, w - 72, { size: 21, bold: true, align: 'center', color });
        } else {
          this.icon(look.icon, x, y - 13, 28, color);
          this.fit(x, y + 5, name, w - 10, { size: 17, bold: true, align: 'center', color });
        }
        if (open) {
          const parts = this.body.list.slice(from);
          this.tap(x - w / 2 - 4, y - TILE / 2 - 6, w + 8, TILE + 16, () => { game.chooseNode(k); app.go(this); });
          this.tweens.add({ targets: parts, y: '-=5', duration: 620, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
        }
      });
    });

    this.frame(HEAD, H, HEAD + height);
    header(this, `${s.age}歳`, `${eraNow(c)}`);
    this.scrollTo(py(game.row) - H + 92);
    if (!app.helpSeen()) openHelp(this); // はじめての人には、遊び方を 1 度だけ出す
  }
}
