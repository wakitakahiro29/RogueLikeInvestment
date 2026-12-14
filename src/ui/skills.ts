import { ongoing } from '../engine/ongoing.ts';
import { SKILL_AGES } from '../engine/rules.ts';
import { app } from './app.ts';
import { BAR, titleBar } from './header.ts';
import { card } from './parts.ts';
import { Screen } from './screen.ts';
import { H, PAD, T, W } from './theme.ts';

/** もらったスキルと、今 効いていること（続いている出来事や約束）の一覧 */
export class SkillsScreen extends Screen {
  constructor() { super('Skills'); }
  draw() {
    const { c, s } = app.game, x = PAD + 16, w = W - PAD * 2 - 32, list = ongoing(c);
    let y = BAR + 14;
    if (!s.skills.length) y += this.text(PAD + 4, y + 4, `まだない。${SKILL_AGES.join('・')} 歳と、期の終わりにもらえる。`, { size: 18, color: T.soft, wrap: w + 24 }).height + 16;
    for (const id of s.skills) {
      const k = app.game.db.skill.get(id)!;
      y = card(this, y, {}, (top) => {
        top += this.fit(x, top - 3, k.name, w, { size: 20, bold: true, color: T.good }).height;
        return top + this.text(x, top, k.text, { size: 17, color: T.soft, wrap: w }).height - 2;
      }) + 10;
    }
    if (list.length) {
      this.text(PAD + 4, y + 10, '今 効いていること', { size: 18, bold: true, color: T.soft });
      y += 46;
      for (const k of list) y = card(this, y, {}, (top) => {
        this.fit(x, top - 2, k.label, w - 84, { size: 18, bold: true });
        this.text(W - x, top, k.left === null ? 'ずっと' : `あと ${k.left} 年`, { size: 16, color: T.mute, align: 'right' });
        return top + 32 + this.chips(x, top + 32, w, k.chips);
      }) + 10;
    }
    this.frame(BAR, H - 88, y);
    titleBar(this, 'スキル');
    this.primary(PAD, H - 74, W - PAD * 2, 56, 'もどる', () => app.go(this));
  }
}
