import * as Phaser from 'phaser';
import { app, newSeed } from './app.ts';
import { iconAuthors } from './scene.ts';
import { openHelp } from './parts.ts';
import { Screen } from './screen.ts';
import { C, PAD, T, W } from './theme.ts';

export class TitleScreen extends Screen {
  constructor() { super('Title'); }
  draw() {
    // 80 歳までの道：のぼり坂の先に 1 億円の旗
    const g = this.add.graphics(), sky = 470;
    this.layer.add(g);
    g.fillGradientStyle(0x1c7f86, 0x1c7f86, 0xffd98a, 0xffd98a, 1).fillRect(0, 0, W, sky);
    g.fillStyle(0xffedb8, 1).fillCircle(92, 316, 34);
    const hill = (color: number, pts: [number, number][]) => {
      const curve = new Phaser.Curves.Spline(pts.flat());
      g.fillStyle(color, 1).fillPoints([new Phaser.Math.Vector2(-20, sky), ...curve.getPoints(60), new Phaser.Math.Vector2(W + 20, sky)], true);
      return curve;
    };
    hill(0x5aa79a, [[-20, 380], [70, 345], [150, 372], [250, 300], [330, 330], [410, 270]]);
    hill(0x2f8077, [[-20, 420], [80, 400], [170, 372], [260, 330], [330, 262], [410, 236]]);
    const road = hill(C.head, [[-20, 458], [70, 440], [140, 424], [190, 432], [250, 376], [300, 352], [340, 300], [410, 288]]).getPoints(80);
    g.lineStyle(7, C.gold, 1).beginPath();
    road.forEach((p, i) => (i ? g.lineTo(p.x, p.y + 3) : g.moveTo(p.x, p.y + 3)));
    g.strokePath();
    for (const i of [12, 26, 40, 54]) g.fillStyle(0xffffff, 1).fillCircle(road[i].x, road[i].y + 3, 8).fillStyle(C.head, 1).fillCircle(road[i].x, road[i].y + 3, 4);
    const top = road[67];
    g.fillStyle(0xffffff, 1).fillRect(top.x - 2, top.y - 66, 4, 70).fillStyle(C.red, 1).fillTriangle(top.x + 2, top.y - 66, top.x + 2, top.y - 34, top.x + 44, top.y - 50);
    this.text(top.x - 8, top.y - 70, '1 億円', { size: 21, bold: true, align: 'right', color: T.white });
    this.text(PAD + 4, 48, '資産運用\n人生ゲーム', { size: 50, bold: true, line: 2, color: T.white });
    this.text(PAD + 6, 186, '80 歳までに 1 億円をめざす', { size: 19, bold: true, color: T.white });

    const save = app.saved();
    let y = 496;
    if (save) {
      this.primary(PAD, y, W - PAD * 2, 60, `続きから（${save.age}歳）`, () => app.resume(this));
      y += 76;
      this.button(PAD, y, W - PAD * 2, 54, '新しい人生', () => app.start(this, newSeed()));
    } else this.primary(PAD, y, W - PAD * 2, 60, '人生を始める', () => app.start(this, newSeed()));
    y += 72;
    const half = (W - PAD * 2 - 10) / 2;
    this.button(PAD, y, half, 52, '遊び方', () => openHelp(this));
    this.button(PAD + half + 10, y, half, 52, `称号 ${app.db.lives.filter((t) => app.book().includes(t.id)).length}/${app.db.lives.length}`, () => this.openBook());
    this.button(PAD, y + 62, W - PAD * 2, 48, '同じ世界で遊ぶ（番号を入れる）', () => this.askSeed(), { size: 16, color: T.soft, stroke: undefined, fill: C.bg });
    this.text(W - PAD, 446, '絵のクレジット', { size: 14, bold: true, align: 'right', color: T.white }).setAlpha(0.9);
    this.tap(W - PAD - 130, 428, 146, 44, () => this.openCredits());
  }
  /** 使っている素材の作者（docs/material-licenses.md） */
  private openCredits() {
    this.sheet('絵のクレジット', (top) => {
      const x = PAD + 4, wrap = W - PAD * 2 - 8;
      const put = (t: string, size: number, color: string, gap: number) => { top += this.text(x, top, t, { size, wrap, color }).height + gap; };
      put('出来事の場面のシルエット', 18, T.text, 4);
      put(`Icons made by ${iconAuthors().join(', ')}.`, 17, T.soft, 8);
      const link = (label: string, url: string) => { this.button(PAD, top, W - PAD * 2, 50, label, () => openLink(url), { size: 16 }); top += 60; };
      link('game-icons.net', 'https://game-icons.net');
      link('CC BY 3.0：creativecommons.org/licenses/by/3.0', 'https://creativecommons.org/licenses/by/3.0/');
      put('色と大きさを変えて使っています。', 16, T.mute, 0);
      return top;
    });
  }
  private askSeed() {
    let v = '';
    this.sheet('世界の番号', (top) => {
      this.text(PAD, top - 4, '同じ番号なら、同じ時代・同じ相場', { size: 16, color: T.mute });
      this.panel(PAD, top + 24, W - PAD * 2, 56, { fill: C.bg });
      const shown = this.text(W / 2, top + 32, '—', { size: 32, num: true, align: 'center' });
      const set = (next: string) => { v = next.replace(/^0+/, '').slice(0, 9); shown.setText(v || '—'); };
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '消す', '0', '始める'];
      const w = (W - PAD * 2 - 16) / 3;
      keys.forEach((k, i) => {
        const x = PAD + (i % 3) * (w + 8), y = top + 92 + Math.floor(i / 3) * 64;
        if (k === '始める') this.primary(x, y, w, 56, k, () => { if (v) app.start(this, Number(v)); });
        else this.button(x, y, w, 56, k, () => set(k === '消す' ? v.slice(0, -1) : v + k), { size: k === '消す' ? 18 : 24 });
      });
      return top + 344;
    });
  }
  private openBook() {
    const have = new Set(app.book());
    this.sheet('称号の図鑑', (top) => {
      for (const t of app.db.lives) {
        const got = have.has(t.id);
        this.panel(PAD, top, W - PAD * 2, 58, { fill: got ? C.goldSoft : C.bg, stroke: got ? C.gold : undefined });
        this.fit(PAD + 14, top + 6, got ? t.name : '？？？', W - PAD * 2 - 28, { size: 18, bold: true, color: got ? T.text : T.faint });
        this.fit(PAD + 14, top + 31, t.text, W - PAD * 2 - 28, { size: 15, color: T.mute });
        top += 66;
      }
      return top;
    });
  }
}

/** 外のページを開く。公開ページでは window.open が効かないので、ふつうのリンクを押したことにする */
function openLink(href: string) {
  const a = Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener' });
  document.body.append(a);
  a.click();
  a.remove();
}
