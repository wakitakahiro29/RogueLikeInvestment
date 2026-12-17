import { piecesHeld } from '../engine/dream.ts';
import type { Chip } from '../engine/types.ts';
import { byUid } from '../engine/events.ts';
import { paintScene, SCENE_TITLE_W } from './scene.ts';
import { app } from './app.ts';
import { HEAD, header } from './header.ts';
import { assetName } from './parts.ts';
import { Screen } from './screen.ts';
import { C, H, LOOK, PAD, T, W } from './theme.ts';

/** 場面の帯の、いちばん高いとき */
const SCENE_MAX = 196;

export class EventScreen extends Screen {
  constructor() { super('Event'); }
  draw() {
    const { game } = app, cur = game.s.current!;
    const ev = cur.eventId ? app.game.db.event.get(cur.eventId)! : null;
    const look = LOOK[ev?.pile ?? 'notice'], self = byUid(game.c, cur.uid), inner = W - PAD * 2, foot = H - 18;
    const color = look.dark ? T.text : T.white;

    // 山の色の帯に、題と、シルエットの場面。帯は、選択肢を置いた残りの高さまで広げる
    const title = this.text(PAD + 4, 0, cur.title, { size: 27, bold: true, wrap: SCENE_TITLE_W, color, line: 4 });
    const many = cur.options.length > 4; // 選択肢が多いときは、上を少しつめる
    const bandH = Math.max(many ? 72 : 98, title.height + (many ? 30 : 56));
    const label = this.text(PAD + 4, HEAD + 10, look.name, { size: 16, bold: true, color }).setAlpha(0.9);
    title.setY(HEAD + 34);
    const words = this.body.list.length; // ここから下は、帯を広げた分だけ下げる
    let y = HEAD + bandH + 16;
    const long = many || [...cur.text].length > 90; // 長い文は、少し小さい字で
    y += this.text(PAD + 4, y, cur.text, { size: long ? 18 : 20, wrap: inner - 8, line: long ? 6 : 9 }).height + 8;
    if (self) y += this.text(PAD + 4, y, `対象：${assetName(self)}`, { size: 16, bold: true, color: T.lock }).height + 2;
    const d = game.s.dream, lack = ev?.pile === 'dream' && d ? d.pieces.length - piecesHeld(game.c) : 0;
    if (lack > 0) y += this.text(PAD + 4, y, `夢のかけらが あと ${lack} つ。そろうと「夢をかなえる」を選べる`, { size: 17, bold: true, wrap: inner - 8, color: T.factor }).height + 6;
    else if (cur.why) y += this.text(PAD + 4, y, `理由：${cur.why}`, { size: 15, wrap: inner - 8, color: T.mute }).height + 4;
    y += 12;

    // 選択肢は、いつも画面のいちばん下に置く。入りきらないときは、札を大事なものだけ 1 行にして、押したら全部見せてから決める
    const top = y, pick = (i: number) => { game.choose(i); app.go(this); };
    const all = (i: number): Chip[] => (game.danger(i) ? [{ text: '今年、破産のおそれ', tone: 'bad' }, ...game.chips(i)] : game.chips(i));
    const options = (short: boolean) => {
      const from = this.body.length;
      let oy = top;
      for (const i of cur.options) {
        const list = all(i), at = this.body.length, start = oy, label = ev!.options![i].label;
        this.fit(PAD + 16, oy + (short ? 7 : 11), label, inner - 50, { size: 21, bold: true });
        if (short) this.text(W - PAD - 14, oy + 5, '›', { size: 24, bold: true, align: 'right', color: T.mute });
        const h = short ? 42 + this.chips(PAD + 14, oy + 40, inner - 28, ['made', 'dream'].includes(ev!.pile) ? this.gainLines(list, inner - 28) : this.oneLine(list, inner - 28)) + 10 : 50 + this.chips(PAD + 16, oy + 48, inner - 32, list, 16) + (list.length ? 14 : 8);
        const parts = this.body.list.slice(at);
        this.panel(PAD, start + 4, inner, h, { fill: C.goldEdge, r: 18 });
        this.panel(PAD, start, inner, h, { fill: C.panel, stroke: C.gold, lw: 3, r: 18 });
        for (const o of parts) this.body.bringToTop(o);
        this.tap(PAD, start, inner, h, () => {
          if (!short) { pick(i); return; }
          this.sheet(label, (sy) => {
            sy += this.chips(PAD + 4, sy, inner - 8, list, 17) + 20;
            this.primary(PAD, sy, inner, 58, 'これにする', () => pick(i));
            return sy + 64;
          });
        });
        oy += h + (short ? 12 : 16);
      }
      return { end: oy - (short ? 8 : 12), made: this.body.list.slice(from) };
    };
    let r = options(false);
    if (r.end > foot) { for (const o of r.made) o.destroy(); r = options(true); }
    const room = Math.max(0, foot - r.end), grow = Math.min(room, Math.max(0, SCENE_MAX - bandH));
    type Put = { y: number };
    for (const o of this.body.list.slice(words)) if (!r.made.includes(o)) (o as unknown as Put).y += grow;
    for (const o of r.made) (o as unknown as Put).y += room;
    this.picture('scene', 0, HEAD - 2, W, bandH + grow + 2, (g, h) => paintScene(g, cur.eventId, ev?.pile ?? 'notice', h, 34 + title.height, ev?.scene));
    this.bringUp([label, title]);
    this.frame(HEAD, H, Math.max(foot, r.end) + 18);
    header(this, `${game.s.age}歳`);
  }
  /** その場で作った event：はじめて見るものなので、手に入るものの名前と、条件つき・運だめしの札を先に、2 行まで出す */
  private gainLines(list: Chip[], width: number): Chip[] {
    const named = list.filter((k) => /^(資産|スキル|次の取引所)/.test(k.text)).map((k) => ({ ...k, text: k.text.startsWith('次の') ? `取引所に${/「.*?」/.exec(k.text)![0]}` : k.text.split(/を得る|をもらう/)[0] }));
    const skill = list.filter((k) => k.text.startsWith('スキル')).map((k) => ({ ...k, text: k.text.split('：').slice(1).join('：').split('。')[0] }));
    const twist = [...skill, ...list.filter((k) => !k.text.startsWith('スキル') && /なら　|% で　/.test(k.text))].slice(0, 1), rest = list.filter((k) => !/^(資産|スキル|次の取引所)/.test(k.text) && !twist.includes(k));
    return named.length ? [...this.oneLine(named, width), ...twist, ...this.oneLine(rest, twist.length ? width : width * 0.9)] : this.oneLine(list, width);
  }
  /** 1 行に入るだけの札。お金・ストレスを先に選ぶ */
  private oneLine(list: Chip[], width: number): Chip[] {
    const rank = (k: Chip) => { const i = [/破産/, /cash|salary/, /ストレス/, /生活費/, /🔒/].findIndex((x) => x.test(k.text)); return i < 0 ? 9 : i; };
    const out: Chip[] = [];
    let left = width;
    for (const k of [...list].sort((a, b) => rank(a) - rank(b))) {
      const t = this.text(0, 0, k.text, { size: 15, bold: true }), w = t.width + 24;
      t.destroy();
      if (w <= left || !out.length) { out.push(k); left -= w; }
    }
    return out;
  }
}
