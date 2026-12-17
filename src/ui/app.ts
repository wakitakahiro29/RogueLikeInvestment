// 今遊んでいるゲーム、保存、画面の切り替え
import type * as Phaser from 'phaser';
import { Game, STATE_VERSION } from '../engine/game.ts';
import { ACT_SAMPLE } from './samples.ts';
import { askWish } from './wish.ts';
import type { Wish } from '../engine/types.ts';
import { actContext } from '../engine/act.ts';
import type { Db, Phase, State } from '../engine/types.ts';

/** `?sample` をつけて開くと、AI を呼ばずに、お手本の 1 期分で遊ぶ（画面の確かめ用） */
const sampleOnly = new URLSearchParams(location.search).has('sample');
/** 次の 10 年を頼んだ答え。期の終わりの決算から頼んでおき、期のはじめに受け取る */
const asked = new Map<string, Promise<unknown>>();
const askKey = (s: State) => `${s.seed}:${s.age}:${s.retries}`;
const SAVE = 'asset-life:save', BOOK = 'asset-life:titles', MARKS = 'asset-life:marks', HELP = 'asset-life:help', DETAIL = 'asset-life:detail';
/** 破産したとき、この年数より前の取引所からやり直す。控えは直近の数回だけ残す */
const BACK_YEARS = 5, KEEP = 4;
/** 保存できない環境でも、開いている間は覚えておく */
const kept = new Map<string, string>();
const read = <T>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? kept.get(key) ?? 'null'); } catch { return JSON.parse(kept.get(key) ?? 'null'); } };
const write = (key: string, v: unknown) => { const t = JSON.stringify(v); kept.set(key, t); try { localStorage.setItem(key, t); } catch { /* 覚えておくだけ */ } };

const SCENE: Record<Phase, string> = {
  map: 'Map', event: 'Event', market: 'Market', settlement: 'Settlement', end: 'End',
};

/** 期のはじめの画面を出したか */
let shown = '';
const actKey = (s: State) => `${s.seed}:${s.map.act}`;

export const app = {
  db: null as unknown as Db,
  game: null as unknown as Game,
  /** 夢を書いてもらってから、新しい人生を始める */
  start(scene: Phaser.Scene, seed: number) {
    askWish((wish) => app.begin(scene, seed, wish), app.game?.s.wish);
  },
  /** 書いた夢と世界で、20 歳から始める。中身（時代・出来事）は AI が作り直す */
  begin(scene: Phaser.Scene, seed: number, wish: Wish) {
    shown = ''; write(MARKS, []); app.game = Game.start(app.db, seed, wish); app.go(scene);
  },
  /** 今の期の中身を AI に頼む（同じ期は 1 回だけ）。答えは下書きの JSON */
  ask(): Promise<unknown> {
    const { s } = app.game, key = askKey(s);
    if (!asked.has(key)) {
      const p = sampleOnly ? Promise.resolve(ACT_SAMPLE) : fetch('./api/act', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(actContext(app.game.c)) })
        .then(async (r) => { const body = await r.json().catch(() => ({ error: `${r.status}` })); if (!r.ok || body?.error) throw new Error(body?.error ?? `${r.status}`); return body; });
      p.catch(() => asked.delete(key)); // 失敗したら、次は頼み直す
      asked.set(key, p);
    }
    return asked.get(key)!;
  },
  saved(): State | null { const s = read<State>(SAVE); return s?.version === STATE_VERSION && s.phase !== 'end' ? s : null; },
  resume(scene: Phaser.Scene) { app.game = new Game(app.db, app.saved()!); app.go(scene); },
  save() { write(SAVE, app.game.s); },
  /** 取引所に着いたときの状態を控えておく */
  mark() {
    const { s } = app.game, old = (read<State[]>(MARKS) ?? []).filter((m) => m.seed === s.seed && m.version === STATE_VERSION);
    if (!old.some((m) => m.age === s.age)) write(MARKS, [...old, s].slice(-KEEP));
  },
  /** 破産したときに戻れる取引所 */
  back(): State | null {
    const { s } = app.game, list = (read<State[]>(MARKS) ?? []).filter((m) => m.seed === s.seed && m.version === STATE_VERSION);
    return list.filter((m) => m.age <= s.age - BACK_YEARS).at(-1) ?? list[0] ?? null;
  },
  retry(scene: Phaser.Scene) {
    const m = app.back()!, retries = app.game.s.retries + 1;
    write(MARKS, (read<State[]>(MARKS) ?? []).filter((x) => x.age <= m.age));
    app.game = new Game(app.db, { ...m, retries });
    app.go(scene);
  },
  helpSeen: () => read<boolean>(HELP) === true,
  sawHelp() { write(HELP, true); },
  /** 決算を「くわしく」見るか。選んだほうを覚えておく */
  detail: () => read<boolean>(DETAIL) === true,
  setDetail(v: boolean) { write(DETAIL, v); },
  /** 今の phase の画面へ */
  go(scene: Phaser.Scene) {
    app.save();
    const { s } = app.game;
    if (s.phase === 'market') app.mark();
    // 期の最後の決算で、次の 10 年を先に頼んでおく（見ている間に作る）
    if (s.phase === 'settlement' && s.wish && !s.ending && app.game.row === 0) app.ask().catch(() => {});
    if (app.game.waiting) { scene.scene.start('Make'); return; }
    const fresh = s.phase === 'map' && !s.path.length && shown !== actKey(s); // 期が変わった
    scene.scene.start(fresh ? 'Era' : SCENE[s.phase]);
  },
  eraShown() { shown = actKey(app.game.s); },
  book: (): string[] => read<string[]>(BOOK) ?? [],
  collect(ids: string[]) { write(BOOK, [...new Set([...app.book(), ...ids])]); },
};
export const newSeed = () => 1 + Math.floor(Math.random() * 999999);
