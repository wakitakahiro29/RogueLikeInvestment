// 期のはじめ：AI に次の 10 年を作ってもらう間の画面。だめなら、いつもの出来事で進められる
import { actOf } from '../engine/derive.ts';
import { ACT_YEARS, START_AGE } from '../engine/rules.ts';
import { app } from './app.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

export class MakeScreen extends Screen {
  constructor() { super('Make'); }
  draw() {
    const { game } = app, { s } = game, act = actOf(s.age), from = START_AGE + (act - 1) * ACT_YEARS;
    this.panel(0, 0, W, H, { fill: C.head, r: 0 });
    this.text(PAD + 4, 120, `${from}〜${from + ACT_YEARS - 1} 歳`, { size: 30, bold: true, num: true, color: T.headGold });
    this.text(PAD + 4, 170, act === 1 ? 'あなたの人生を\n書いています' : '次の 10 年を\n書いています', { size: 34, bold: true, line: 6, color: T.white });
    const dream = s.dream?.name ?? s.wish?.dream ?? '';
    if (dream) this.text(PAD + 4, 280, `夢：${dream}`, { size: 18, bold: true, wrap: W - PAD * 2 - 8, color: T.head });
    const dots = this.text(PAD + 4, 360, '', { size: 34, bold: true, color: T.headGold });
    this.time.addEvent({ delay: 400, loop: true, callback: () => dots.setText('・'.repeat(((dots.text.length + 1) % 4))) });
    const note = this.text(PAD + 4, 420, '20〜40 秒ほどかかります', { size: 16, color: T.head });
    app.ask().then((draft) => {
      if (!this.scene.isActive()) return;
      const got = game.addAct(draft);
      if ('error' in got) throw new Error(got.error);
      console.info('AI の下書きを直したところ', got.fixes);
      app.go(this);
    }).catch((e) => {
      if (!this.scene.isActive()) return;
      console.warn('次の 10 年を作れなかった', e);
      dots.setVisible(false);
      note.setText(`うまく作れませんでした（${String(e instanceof Error ? e.message : e).slice(0, 60)}）`).setWordWrapWidth(W - PAD * 2 - 8);
      this.primary(PAD, H - 156, W - PAD * 2, 58, 'もう一度たのむ', () => this.scene.restart());
      if (game.s.dream) this.button(PAD, H - 84, W - PAD * 2, 54, 'この 10 年は静かに過ごす', () => { game.useQuiet(); app.go(this); });
    });
  }
}
