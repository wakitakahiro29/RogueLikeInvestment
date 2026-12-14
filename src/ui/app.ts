// 今遊んでいるゲーム、保存、画面の切り替え
import type * as Phaser from 'phaser';
import { Game, STATE_VERSION } from '../engine/game.ts';
import { SAMPLES } from './samples.ts';
import type { Db, Phase, State } from '../engine/types.ts';

/** `?made` をつけて開いたときだけ、お手本の物語を混ぜる（AI をつなぐ前の試し） */
const trying = new URLSearchParams(location.search).has('made');
const SAVE = 'asset-life:save', BOOK = 'asset-life:titles', MARKS = 'asset-life:marks', HELP = 'asset-life:help', DETAIL = 'asset-life:detail';
/** 破産したとき、この年数より前の取引所からやり直す。控えは直近の数回だけ残す */
const BACK_YEARS = 5, KEEP = 4;
/** 保存できない環境でも、開いている間は覚えておく */
const kept = new Map<string, string>();
const read = <T>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? kept.get(key) ?? 'null'); } catch { return JSON.parse(kept.get(key) ?? 'null'); } };
const write = (key: string, v: unknown) => { const t = JSON.stringify(v); kept.set(key, t); try { localStorage.setItem(key, t); } catch { /* 覚えておくだけ */ } };

const SCENE: Record<Phase, string> = {
  map: 'Map', event: 'Event', skill: 'Pick', pension: 'Pick', market: 'Market', settlement: 'Settlement', end: 'End',
};

/** 期のはじめの画面を出したか */
let shown = '';
const actKey = (s: State) => `${s.seed}:${s.map.act}`;

export const app = {
  db: null as unknown as Db,
  game: null as unknown as Game,
  start(scene: Phaser.Scene, seed: number) { shown = ''; write(MARKS, []); app.game = Game.start(app.db, seed); if (trying) for (const x of SAMPLES) { const got = app.game.addMade(x.draft, x.years); console.info('お手本を足した', got); } app.go(scene); },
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
    const fresh = s.phase === 'map' && !s.path.length && shown !== actKey(s); // 期が変わった
    scene.scene.start(fresh ? 'Era' : SCENE[s.phase]);
  },
  eraShown() { shown = actKey(app.game.s); },
  book: (): string[] => read<string[]>(BOOK) ?? [],
  collect(ids: string[]) { write(BOOK, [...new Set([...app.book(), ...ids])]); },
};
export const newSeed = () => 1 + Math.floor(Math.random() * 999999);
