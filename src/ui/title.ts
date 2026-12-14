import { app, newSeed } from './app.ts';
import { openHelp } from './parts.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

export class TitleScreen extends Screen {
  constructor() { super('Title'); }
  draw() {
    const g = this.add.graphics();
    this.layer.add(g);
    // 80 歳までの道：上がったり下がったりする資産額
    const ys = [0, 12, 4, 30, 18, 46, 40, 74, 50, 88, 80, 118, 96, 140];
    g.lineStyle(3, C.gold, 1).beginPath();
    ys.forEach((v, i) => { const x = 40 + i * 24, y = 330 - v; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.strokePath();
    g.fillStyle(C.gold, 1).fillCircle(40, 330, 6).fillCircle(40 + 13 * 24, 190, 9);
    g.lineStyle(1, C.line, 1).lineBetween(PAD, 344, W - PAD, 344);
    this.text(40, 350, '20歳', { size: 13, align: 'center', color: T.mute });
    this.text(40 + 13 * 24, 350, '80歳', { size: 13, align: 'center', color: T.mute });

    this.text(40 + 13 * 24, 156, '1 億円', { size: 14, bold: true, align: 'center', color: T.gold });
    this.text(PAD, 72, '資産運用\n人生ゲーム', { size: 40, bold: true, line: 2 });
    this.text(PAD, 400, 'salary と資産運用で、80 歳までに\n総資産 1 億円をめざす。', { size: 16, color: T.soft });

    const save = app.saved();
    let y = 490;
    if (save) {
      this.primary(PAD, y, W - PAD * 2, 56, `続きから（${save.age}歳）`, () => app.resume(this));
      y += 68;
      this.button(PAD, y, W - PAD * 2, 52, '新しい人生', () => app.start(this, newSeed()));
    } else this.primary(PAD, y, W - PAD * 2, 56, '人生を始める', () => app.start(this, newSeed()));
    y += 66;
    const half = (W - PAD * 2 - 10) / 2;
    this.button(PAD, y, half, 48, '同じ世界で遊ぶ', () => this.askSeed(), { size: 14 });
    this.button(PAD + half + 10, y, half, 48, `称号の図鑑 ${app.book().length}/${app.db.lives.length}`, () => this.openBook(), { size: 14 });
    this.button(PAD, y + 58, W - PAD * 2, 48, '遊び方', () => openHelp(this), { size: 14 });
    this.text(W / 2, H - 40, '試作品。数字はまだ調整中です', { size: 12, align: 'center', color: T.faint });
  }
  private askSeed() {
    let v = '';
    this.sheet('世界の番号', 440, (top) => {
      this.text(PAD, top - 4, '同じ番号なら、同じ時代・同じ相場になります', { size: 13, color: T.mute });
      this.panel(PAD, top + 24, W - PAD * 2, 56, { fill: C.well });
      const shown = this.text(W / 2, top + 34, '—', { size: 26, num: true, align: 'center', color: T.gold });
      const set = (next: string) => { v = next.replace(/^0+/, '').slice(0, 9); shown.setText(v || '—'); };
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '消す', '0', '始める'];
      const w = (W - PAD * 2 - 16) / 3;
      keys.forEach((k, i) => {
        const x = PAD + (i % 3) * (w + 8), y = top + 92 + Math.floor(i / 3) * 64;
        if (k === '始める') this.primary(x, y, w, 56, k, () => { if (v) app.start(this, Number(v)); });
        else this.button(x, y, w, 56, k, () => set(k === '消す' ? v.slice(0, -1) : v + k), { size: k === '消す' ? 15 : 20 });
      });
    });
  }
  private openBook() {
    const have = new Set(app.book());
    this.sheet('称号の図鑑', 760, (top) => {
      app.db.lives.forEach((t, i) => {
        const x = PAD + (i % 2) * 182, y = top + Math.floor(i / 2) * 50;
        const got = have.has(t.id);
        this.panel(x, y, 176, 44, { fill: got ? C.goldDeep : C.well, r: 10 });
        this.fit(x + 8, y + 4, got ? t.name : '？？？', 160, { size: 13, bold: true, color: got ? T.gold : T.faint });
        this.fit(x + 8, y + 23, t.text, 160, { size: 10, color: T.mute });
      });
    });
  }
}
