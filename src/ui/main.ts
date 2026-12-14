import * as Phaser from 'phaser';
import assets from '../../data/assets.json';
import skills from '../../data/skills.json';
import events from '../../data/events.json';
import titles from '../../data/titles.json';
import eras from '../../data/eras.json';
import vocab from '../../data/vocab.json';
import { loadDb } from '../engine/data.ts';
import { ai } from './ai.ts';
import { app } from './app.ts';
import { Screen } from './screen.ts';
import { H, W } from './theme.ts';
import { TitleScreen } from './title.ts';
import { MapScreen } from './map.ts';
import { EventScreen } from './event.ts';
import { MakingScreen } from './making.ts';
import { PickScreen } from './pick.ts';
import { MarketScreen } from './market.ts';
import { SettlementScreen } from './settlement.ts';
import { AssetsScreen } from './assets.ts';
import { EndScreen } from './end.ts';
import { SkillsScreen } from './skills.ts';
import { EraInfoScreen, EraScreen } from './era.ts';

const message = document.getElementById('message')!;
try {
  app.db = loadDb({ assets, skills, events, titles, eras, vocab });
  void ai.init(); // 使えるかどうかは、遊んでいる間に分かればよい
  const fonts = ['500 16px "Zen Kaku Gothic New"', '700 16px "Zen Kaku Gothic New"', '700 16px "Space Grotesk"'];
  const ready = Promise.allSettled(fonts.map((f) => document.fonts.load(f, f.includes('Zen') ? '資産' : '012')));
  await Promise.race([ready, new Promise((r) => setTimeout(r, 6000))]); // 字体が来なくても始める
  const fit = Math.min(innerWidth / W, innerHeight / H);
  Screen.scale = Math.min(3, Math.max(1.5, fit * devicePixelRatio));
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: Math.round(W * Screen.scale), height: Math.round(H * Screen.scale),
    backgroundColor: '#12161F', banner: false, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [TitleScreen, MapScreen, MakingScreen, EventScreen, PickScreen, MarketScreen, SettlementScreen, AssetsScreen, SkillsScreen, EraScreen, EraInfoScreen, EndScreen],
  });
  if (import.meta.env.DEV) Object.assign(window, { app, phaser: game });
  message.remove();
} catch (e) {
  message.textContent = `始められませんでした：${e instanceof Error ? e.message : e}`;
  throw e;
}
