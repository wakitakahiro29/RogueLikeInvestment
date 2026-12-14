// 今遊んでいるゲーム、保存、画面の切り替え
import type * as Phaser from 'phaser';
import { Game, STATE_VERSION } from '../engine/game.ts';
import type { Db, Phase, State } from '../engine/types.ts';

const SAVE = 'asset-life:save', BOOK = 'asset-life:titles';
const read = <T>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* 保存できない環境でも遊べる */ } };

const SCENE: Record<Phase, string> = {
  map: 'Map', event: 'Event', skill: 'Pick', pension: 'Pick', market: 'Market', settlement: 'Settlement', end: 'End',
};

/** 期のはじめの画面を出したか */
let shown = '';
const actKey = (s: State) => `${s.seed}:${s.map.act}`;

export const app = {
  db: null as unknown as Db,
  game: null as unknown as Game,
  start(scene: Phaser.Scene, seed: number) { shown = ''; app.game = Game.start(app.db, seed); app.go(scene); },
  saved(): State | null { const s = read<State>(SAVE); return s?.version === STATE_VERSION && s.phase !== 'end' ? s : null; },
  resume(scene: Phaser.Scene) { app.game = new Game(app.db, app.saved()!); app.go(scene); },
  save() { write(SAVE, app.game.s); },
  /** 今の phase の画面へ */
  go(scene: Phaser.Scene) {
    app.save();
    const { s } = app.game;
    const fresh = s.phase === 'map' && !s.path.length && shown !== actKey(s); // 期が変わった
    scene.scene.start(fresh ? 'Era' : SCENE[s.phase]);
  },
  eraShown() { shown = actKey(app.game.s); },
  book: (): string[] => read<string[]>(BOOK) ?? [],
  collect(ids: string[]) { write(BOOK, [...new Set([...app.book(), ...ids])]); },
};
export const newSeed = () => 1 + Math.floor(Math.random() * 999999);
