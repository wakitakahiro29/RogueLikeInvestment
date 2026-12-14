import { ongoing } from '../engine/ongoing.ts';
import { SKILL_AGES } from '../engine/rules.ts';
import { app } from './app.ts';
import { titleBar } from './header.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

const TOP = 62;

/** もらったスキルと、今 効いていること（続いている出来事や約束）の一覧 */
export class SkillsScreen extends Screen {
  constructor() { super('Skills'); }
  draw() {
    const { c, s } = app.game;
    const w = W - PAD * 2;
    let y = TOP + 8;
    this.text(PAD, y, `スキル（${s.skills.length}）　一生ずっと効く`, { size: 14, bold: true });
    y += 28;
    if (!s.skills.length) { y += this.text(PAD, y, `まだない。${SKILL_AGES.join('・')} 歳と、期の終わり、いくつかの event でもらえる。`, { size: 13, color: T.mute, wrap: w }).height + 8; }
    for (const id of s.skills) {
      const k = app.db.skill.get(id)!, top = y;
      this.text(PAD + 12, y + 7, k.name, { size: 14, bold: true, color: T.good });
      this.text(W - PAD - 12, y + 9, k.boss ? '大きな力' : k.group, { size: 11, color: T.goodSoft, align: 'right' });
      const t = this.text(PAD + 12, y + 31, k.text, { size: 12, color: T.soft, wrap: w - 24 });
      const h = 38 + t.height;
      this.panel(PAD, top, w, h, { fill: C.skillBg });
      this.body.sendToBack(this.body.last!);
      y += h + 6;
    }
    const list = ongoing(c);
    y += 12;
    this.text(PAD, y, `今 効いていること（${list.length}）`, { size: 14, bold: true });
    y += 28;
    if (!list.length) { this.text(PAD, y, '続いている出来事や約束はない', { size: 13, color: T.mute }); y += 26; }
    for (const x of list) {
      const top = y;
      this.fit(PAD + 12, y + 7, x.label, w - 90, { size: 13, bold: true });
      this.text(W - PAD - 12, y + 8, x.left === null ? 'ずっと' : `あと ${x.left} 年`, { size: 12, color: T.mute, align: 'right' });
      const h = 34 + this.chips(PAD + 12, y + 31, w - 24, x.chips) + 6;
      this.panel(PAD, top, w, h);
      this.body.sendToBack(this.body.last!);
      y += h + 6;
    }
    this.frame(TOP, H - 76, y);
    titleBar(this, 'スキル');
    this.button(PAD, H - 64, w, 50, 'もどる', () => app.go(this));
  }
}
