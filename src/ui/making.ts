// Claude が event を作る間の画面。待たずに、いつもの event へ進むこともできる
import { makePrompt, readMade } from '../engine/made.ts';
import type { EventDef } from '../engine/types.ts';
import { ai } from './ai.ts';
import { app } from './app.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, PILE, T, W } from './theme.ts';

export class MakingScreen extends Screen {
  private col = 0;
  private error = '';
  private stop = new AbortController();
  constructor() { super('Making'); }
  init(data: { col: number }) { this.col = data.col; this.error = ''; this.stop = new AbortController(); }
  override create() {
    super.create();
    this.events.once('shutdown', () => this.stop.abort());
    void this.request(this.stop);
  }
  private async request(stop: AbortController) {
    const { game } = app, pile = game.madePile(this.col)!;
    const got = await ai.ask(makePrompt(game.c, pile), stop.signal);
    if (stop.signal.aborted) return; // もう先へ進んだ
    const made = 'error' in got ? got : readMade(game.c, pile, got.value);
    if ('event' in made) return this.enter(made.event);
    if (!('error' in got)) console.warn('作った event が決まりに合わない：', made.error, got.value);
    this.error = 'error' in got ? got.error : 'Claude の作った出来事が、ゲームの決まりに合いませんでした';
    this.redraw();
  }
  private enter(made?: EventDef) {
    this.stop.abort();
    app.game.chooseNode(this.col, made);
    app.go(this);
  }
  draw() {
    const look = PILE[app.game.madePile(this.col)!], y = 300, inner = W - PAD * 2;
    this.panel(W / 2 - 44, y - 44, 88, 88, { fill: look.bg, r: 44 });
    this.text(W / 2, y - 26, look.mark, { size: 38, bold: true, align: 'center', color: look.color });
    this.text(W / 2, y + 74, `${app.game.s.age}歳　${look.name}`, { size: 14, align: 'center', color: T.mute });
    if (this.error) this.text(W / 2, y + 102, this.error, { size: 16, bold: true, align: 'center', wrap: inner - 24, line: 8 });
    else {
      const ring = this.add.circle(W / 2, y, 50).setStrokeStyle(2, C.gold, 0.9);
      this.put(ring);
      this.tweens.add({ targets: ring, scale: 1.2, alpha: 0, duration: 1300, repeat: -1 });
      this.text(W / 2, y + 102, 'この年の出来事を\nClaude が作っています', { size: 20, bold: true, align: 'center' });
      this.text(W / 2, y + 174, 'あなたの Claude の利用枠を使います。\nはじめての回は、使ってよいか聞かれます', { size: 13, align: 'center', color: T.mute });
    }
    const go = () => this.enter();
    if (this.error) this.primary(PAD, H - 70, inner, 56, 'いつもの出来事へ', go);
    else this.button(PAD, H - 70, inner, 56, '待たずに、いつもの出来事へ', go);
  }
}
