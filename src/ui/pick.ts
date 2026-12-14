// スキルを選ぶ画面と、年金の受け取り方を選ぶ画面
import { PENSION_AGE } from '../engine/rules.ts';
import { app } from './app.ts';
import { HEAD, header } from './header.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

export class PickScreen extends Screen {
  constructor() { super('Pick'); }
  draw() {
    const { game } = app;
    const { s } = game;
    if (s.phase === 'pension') {
      const o = game.pensionOption()!;
      this.head('年金をいつから受け取る？', '遅くすると、そのぶん毎年の年金が増える。');
      this.card(HEAD + 96, `${PENSION_AGE} 歳から`, '今年からすぐに受け取る。', '', () => { game.choosePension(false); app.go(this); });
      this.card(HEAD + 228, `${o.start_age} 歳から`, `${o.start_age} 歳まで 0。そのあとは毎年 ×${o.mult}。`, '', () => { game.choosePension(true); app.go(this); });
      return;
    }
    const boss = app.db.skill.get(s.candidates[0])!.boss;
    this.head(boss ? '期の終わり：大きな力を選ぶ' : 'スキルを選ぶ', 'もらったスキルは、一生ずっと効く。');
    s.candidates.forEach((id, i) => {
      const k = app.db.skill.get(id)!;
      this.card(HEAD + 96 + i * 132, k.name, k.text, k.group === 'boss' ? '' : k.group, () => { game.chooseSkill(id); app.go(this); });
    });
    this.button(PAD, H - 70, W - PAD * 2, 50, '何ももらわない', () => { game.chooseSkill(null); app.go(this); }, { size: 14 });
  }
  private head(title: string, sub: string) {
    header(this, `${app.game.s.age}歳`);
    this.fit(PAD, HEAD + 14, title, W - PAD * 2, { size: 24, bold: true });
    this.text(PAD, HEAD + 54, sub, { size: 14, color: T.soft });
  }
  private card(y: number, name: string, text: string, group: string, f: () => void) {
    this.panel(PAD, y, W - PAD * 2, 118, { fill: C.skillBg, stroke: 0x3dd6b0, lw: 2, r: 16 });
    this.text(PAD + 16, y + 14, name, { size: 20, bold: true, color: T.good });
    if (group) this.text(W - PAD - 16, y + 18, group, { size: 12, color: T.goodSoft, align: 'right' });
    this.text(PAD + 16, y + 52, text, { size: 14, wrap: W - PAD * 2 - 32, color: T.text });
    this.tap(PAD, y, W - PAD * 2, 118, f);
  }
}
