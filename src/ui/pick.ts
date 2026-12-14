// スキルを選ぶ画面と、年金の受け取り方を選ぶ画面
import { PENSION_AGE } from '../engine/rules.ts';
import { app } from './app.ts';
import { HEAD, header } from './header.ts';
import { card } from './parts.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

export class PickScreen extends Screen {
  constructor() { super('Pick'); }
  draw() {
    const { game } = app, { s } = game;
    let y = HEAD + 78;
    const item = (name: string, text: string, f: () => void) => {
      y = card(this, y, { stroke: C.gold, lw: 3, tap: () => { f(); app.go(this); }, pad: 18 }, (top) => {
        top += this.fit(PAD + 20, top - 4, name, W - PAD * 2 - 40, { size: 24, bold: true }).height + 2;
        return top + this.text(PAD + 20, top, text, { size: 18, wrap: W - PAD * 2 - 40, color: T.soft }).height;
      }) + 14;
    };
    const pension = s.phase === 'pension';
    if (pension) {
      const o = game.pensionOption()!;
      item(`${PENSION_AGE} 歳から`, '今年からすぐに受け取る。', () => game.choosePension(false));
      item(`${o.start_age} 歳から`, `${o.start_age} 歳まで 0。そのあとは毎年 ×${o.mult}。`, () => game.choosePension(true));
    } else for (const id of s.candidates) { const k = app.game.db.skill.get(id)!; item(k.name, k.text, () => game.chooseSkill(id)); }
    this.frame(HEAD + 66, H, y);
    header(this, `${s.age}歳`);
    this.fit(PAD + 4, HEAD + 18, pension ? '年金をいつから受け取る？' : app.game.db.skill.get(s.candidates[0])!.boss ? '大きな力を 1 つ選ぶ' : 'スキルを 1 つ選ぶ', W - PAD * 2 - 8, { size: 26, bold: true });
    if (!pension) this.button(PAD, H - 72, W - PAD * 2, 54, '何ももらわない', () => { game.chooseSkill(null); app.go(this); }, { color: T.soft });
  }
}
