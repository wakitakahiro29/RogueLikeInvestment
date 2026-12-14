// 画面の土台。文字・板・ボタン・スクロールを、どの画面でも同じ作りにする。
import * as Phaser from 'phaser';
import { fillMoney } from '../engine/format.ts';
import { app } from './app.ts';
import { C, FONT, H, NUM, PAD, T, W } from './theme.ts';
import type { Chip } from '../engine/types.ts';
import { toneBg, toneText } from './theme.ts';

export interface TextOpt { size?: number; bold?: boolean; color?: string; num?: boolean; wrap?: number; align?: 'left' | 'center' | 'right'; line?: number; max?: number }
export interface PanelOpt { fill?: number; stroke?: number; lw?: number; r?: number; dashed?: boolean; alpha?: number }
export interface ButtonOpt extends PanelOpt { color?: string; size?: number; disabled?: boolean }
const TAP = 10;
/** 画面が変わってすぐは、前の画面の続きの指を受けつけない（ミリ秒） */
const SETTLE_MS = 300;
const EDGE = 6; // 英数字は測った幅より少し広く描かれ、右端が欠けることがある。その分の余白

export abstract class Screen extends Phaser.Scene {
  static scale = 2;
  protected layer!: Phaser.GameObjects.Container;
  protected body!: Phaser.GameObjects.Container;
  protected scrollTop = 0;
  private view = { top: 0, bottom: H };
  private contentH = 0;
  private moved = 0;
  private dragging = false;
  private offset = 0;
  private velocity = 0;
  private fired = false;
  private openedAt = 0;
  private blocked = false; // 上に重ねた板が出ている間、下のボタンを止める

  abstract draw(): void;

  create() {
    const cam = this.cameras.main;
    cam.setZoom(Screen.scale).centerOn(W / 2, H / 2).setBackgroundColor(C.bg);
    this.offset = 0;
    this.velocity = 0;
    this.fired = false;
    this.openedAt = performance.now();
    this.input.on('pointerdown', () => { this.moved = 0; this.dragging = true; this.velocity = 0; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown || !this.dragging) return;
      const dy = (p.y - p.prevPosition.y) / Screen.scale;
      this.moved += Math.abs(dy) + Math.abs(p.x - p.prevPosition.x) / Screen.scale;
      if (this.moved > TAP && !this.blocked) { this.velocity = dy; this.scrollBy(-dy); }
    });
    this.input.on('pointerup', () => { this.dragging = false; });
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => { if (!this.blocked) this.scrollBy(dy * 0.6); });
    this.redraw();
  }
  override update() {
    this.fired = false;
    if (this.dragging || Math.abs(this.velocity) < 0.2) return;
    this.velocity *= 0.93;
    this.scrollBy(-this.velocity);
  }

  redraw() {
    this.tweens.killAll();
    for (const o of [...this.children.list]) o.destroy(); // removeAll は部品を破棄しないので、1 つずつ消す
    this.blocked = false;
    this.body = this.add.container(0, 0);
    this.layer = this.body;
    this.contentH = 0;
    this.draw();
    this.scrollBy(0);
  }

  // ---------- スクロール ----------
  /** 中身を描き終えたら呼ぶ。top〜bottom の間だけが見え、外は板で隠す */
  protected frame(top: number, bottom: number, contentBottom: number) {
    this.view = { top, bottom };
    this.contentH = contentBottom - top;
    this.layer = this.add.container(0, 0);
    this.cover(0, 0, W, top);
    this.cover(0, bottom, W, H - bottom);
  }
  private cover(x: number, y: number, w: number, h: number) {
    if (h <= 0) return;
    this.layer.add(this.add.rectangle(x, y, w, h, C.bg).setOrigin(0).setInteractive());
  }
  protected scrollBy(dy: number) {
    const max = Math.max(0, this.contentH - (this.view.bottom - this.view.top));
    this.offset = Math.min(max, Math.max(0, this.offset + dy));
    this.body.y = -this.offset;
  }
  protected scrollTo(y: number) { this.offset = y; this.scrollBy(0); }

  // ---------- 部品 ----------
  bringUp(list: Phaser.GameObjects.GameObject[]) { for (const o of list) this.layer.bringToTop(o); }
  put(o: Phaser.GameObjects.GameObject) { this.layer.add(o); }
  text(x: number, y: number, str: string, o: TextOpt = {}) {
    const size = o.size ?? 14;
    str = fillMoney(str, app.game?.s.price ?? 1);
    if (o.wrap) str = wrapText(str, o.wrap, `${o.bold ? 700 : 500} ${size}px ${FONT}`, o.max);
    const t = this.add.text(x, y, str, {
      fontFamily: o.num ? NUM : FONT, fontSize: `${size}px`, fontStyle: o.bold || o.num ? '700' : '500', color: o.color ?? T.text,
      align: o.align ?? 'left', padding: { top: 2, bottom: 2, right: EDGE },
      lineSpacing: o.line ?? size * 0.35,
    }).setResolution(Screen.scale);
    t.setOrigin(o.align === 'center' ? 0.5 : o.align === 'right' ? 1 : 0, 0);
    t.x += EDGE * t.originX;
    this.layer.add(t);
    return t;
  }
  /** 幅に入るまで字を小さくする */
  fit(x: number, y: number, str: string, width: number, o: TextOpt = {}) {
    const t = this.text(x, y, str, o);
    let size = o.size ?? 14;
    while (inkWidth(t) > width && size > 8) t.setFontSize(--size);
    return t;
  }
  panel(x: number, y: number, w: number, h: number, o: PanelOpt = {}) {
    const g = this.add.graphics();
    const r = Math.min(o.r ?? 12, h / 2, w / 2);
    g.fillStyle(o.fill ?? C.panel, o.alpha ?? 1).fillRoundedRect(x, y, w, h, r);
    if (o.stroke !== undefined) {
      const lw = o.lw ?? 1;
      g.lineStyle(lw, o.stroke, 1);
      if (o.dashed) dashedRect(g, x, y, w, h, r);
      else g.strokeRoundedRect(x + lw / 2, y + lw / 2, w - lw, h - lw, Math.max(0, r - lw / 2));
    }
    this.layer.add(g);
    return g;
  }
  tap(x: number, y: number, w: number, h: number, f: () => void) {
    const z = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    let down = false;
    z.on('pointerdown', () => { down = performance.now() - this.openedAt > SETTLE_MS; });
    z.on('pointerout', () => { down = false; });
    z.on('pointerup', () => {
      // 連打で、消える前のボタンがもう一度効かないようにする
      const ok = down && this.moved <= TAP && !this.fired && z.active;
      down = false;
      if (ok) { this.fired = true; f(); }
    });
    this.layer.add(z);
    return z;
  }
  button(x: number, y: number, w: number, h: number, label: string, f: () => void, o: ButtonOpt = {}) {
    this.panel(x, y, w, h, { fill: C.button, stroke: C.line2, r: 14, ...o, ...(o.disabled ? { fill: C.well, stroke: C.line } : {}) });
    const t = this.fit(x + w / 2, 0, label, w - 12, { size: o.size ?? 15, bold: true, align: 'center', color: o.disabled ? T.faint : o.color ?? T.text });
    t.y = y + (h - t.height) / 2;
    if (!o.disabled) this.tap(x, y, w, h, f);
  }
  /** 押している間、f をくり返す。n は何回目か。f の中で描き直してもよい */
  holdButton(x: number, y: number, w: number, h: number, label: string, f: (n: number) => void, o: ButtonOpt = {}) {
    this.button(x, y, w, h, label, () => {}, o);
    if (o.disabled) return;
    const z = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    z.on('pointerdown', (p: Phaser.Input.Pointer) => {
      let n = 0;
      f(n++);
      const timer = this.time.addEvent({ delay: 70, startAt: -330, loop: true, callback: () => { if (p.isDown && this.moved <= TAP * 2 && !this.blocked) f(n++); else timer.remove(); } });
    });
    this.layer.add(z);
  }
  primary(x: number, y: number, w: number, h: number, label: string, f: () => void, o: ButtonOpt = {}) {
    this.button(x, y, w, h, label, f, { fill: C.gold, stroke: undefined, color: T.dark, size: 16, ...o });
  }
  /** 札を並べる。使った高さを返す */
  chips(x: number, y: number, width: number, list: Chip[], size = 12): number {
    const pad = size < 12 ? 6 : 8, gap = size < 12 ? 4 : 6, line = size + (size < 12 ? 11 : 18), one = size + 14;
    let cx = x, cy = y;
    for (const chip of list) {
      const t = this.text(0, 0, chip.text, { size, color: toneText(chip.tone), wrap: width - pad * 2 });
      const h = size < 12 ? t.height : t.height + 4, w = inkWidth(t) + pad * 2;
      if (cx > x && cx + w > x + width) { cx = x; cy += line; }
      this.panel(cx, cy, w, h, { fill: toneBg(chip.tone), r: 8 });
      this.layer.bringToTop(t);
      t.setPosition(cx + pad, cy + (size < 12 ? 0 : 2));
      cx += w + gap;
      if (h > one + 4) cy += h - one + 2;
    }
    return list.length ? cy + one - y : 0;
  }
  /** 左に名前、右に数の 1 行 */
  row(y: number, left: string, right: string, color: string, o: { x?: number; w?: number; size?: number; leftColor?: string } = {}) {
    const x = o.x ?? PAD + 12, w = o.w ?? W - (PAD + 12) * 2, size = o.size ?? 13;
    const r = this.text(x + w, y, right, { size, num: true, align: 'right', color });
    this.fit(x, y, left, w - inkWidth(r) - 8, { size, color: o.leftColor ?? T.mute });
    return y + size + 8;
  }

  /** 下から重ねる板。外を押すと閉じる */
  sheet(title: string, height: number, fill: (top: number) => void) {
    this.blocked = true;
    const keep = this.layer;
    const all = this.add.container(0, 0);
    this.layer = all;
    const close = () => { all.destroy(); this.layer = keep; this.blocked = false; };
    all.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());
    this.tap(0, 0, W, H, close);
    const top = H - height;
    this.panel(0, top, W, height + 20, { fill: C.panel, r: 20 });
    all.add(this.add.zone(0, top, W, height).setOrigin(0).setInteractive());
    this.text(PAD, top + 16, title, { size: 18, bold: true });
    this.button(W - PAD - 72, top + 10, 72, 40, '閉じる', close, { size: 13 });
    fill(top + 62);
    return close;
  }
}

/** 余白を除いた、文字だけの幅 */
export const inkWidth = (t: Phaser.GameObjects.Text) => t.width - EDGE;

// 日本語の折り返し。行の頭に句読点や閉じ括弧を置かず、英数字のまとまりは切らない。
const NO_HEAD = /^[、。，．・：；？！）」』】〉》ー〜％%,.!?)\]…ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/;
const NO_TAIL = /[（「『【〈《(\[＋−±×¥]$/;
let pen: CanvasRenderingContext2D | null = null;
export function wrapText(str: string, width: number, font: string, max = Infinity): string {
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = font;
  const fits = (s: string) => pen!.measureText(s.trimEnd()).width <= width;
  const lines: string[] = [];
  for (const para of str.split('\n')) {
    // 数字のあとの空白と単位（「5 分」「10 年」）は離さない
    const raw = para.match(/\S*\u00a0\S*|[0-9][0-9,.]* ?[^\s0-9A-Za-z]|[A-Za-z0-9.,%+\-/]+|\s|[^\sA-Za-z0-9]/g) ?? [''];
    const units: string[] = [];
    for (const u of raw) {
      if (units.length && (NO_HEAD.test(u) || NO_TAIL.test(units[units.length - 1]))) units[units.length - 1] += u;
      else units.push(u);
    }
    let line = '';
    for (const u of units) {
      if (line && !fits(line + u)) { lines.push(line.trimEnd()); line = u.trimStart(); } else line += u;
    }
    lines.push(line);
  }
  if (lines.length > max) {
    let last = lines[max - 1];
    while (last && !fits(last + '…')) last = last.slice(0, -1);
    return [...lines.slice(0, max - 1), last + '…'].join('\n');
  }
  return lines.join('\n');
}

export function dashedRect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number) {
  const dash = (x1: number, y1: number, x2: number, y2: number) => dashedLine(g, x1, y1, x2, y2);
  dash(x + r, y, x + w - r, y); dash(x + w, y + r, x + w, y + h - r); dash(x + w - r, y + h, x + r, y + h); dash(x, y + h - r, x, y + r);
  const arc = (cx: number, cy: number, a: number) => { g.beginPath(); g.arc(cx, cy, r, a, a + Math.PI / 2); g.strokePath(); };
  arc(x + r, y + r, Math.PI); arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2);
}
export function dashedLine(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, on = 4, off = 4) {
  const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  for (let d = 0; d < len; d += on + off) {
    const e = Math.min(len, d + on);
    g.lineBetween(x1 + ux * d, y1 + uy * d, x1 + ux * e, y1 + uy * e);
  }
}
