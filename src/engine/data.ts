// データの読み込みと、語彙の照らし合わせ
import type { Db } from './types.ts';
import { CONDITIONS } from './cond.ts';
import { EFFECTS } from './effects.ts';
import { EXPRESSIONS, VARS } from './expr.ts';
import { STATS } from './stats.ts';
import { NODE_TYPES } from './rules.ts';

export interface RawData { assets: any; skills: any; events: any; titles: any; eras: any; vocab: Record<string, string[]> }

const IMPLEMENTED: Record<string, string[]> = {
  conditions: Object.keys(CONDITIONS),
  effects: Object.keys(EFFECTS),
  expressions: Object.keys(EXPRESSIONS),
  vars: Object.keys(VARS),
  stats: STATS,
  piles: [...Object.keys(NODE_TYPES).filter((x) => x !== 'rest'), 'milestone', 'followup', 'auto', 'world', 'trial', 'made'],
  salary_src: ['promotion', 'job_change'],
  cashflow_kinds: ['salary', 'pension'],
  engine_flags: ['work_until', 'auto_invest_paused'],
};

/** データが使う語彙のうち、エンジンにないもの */
export function missingVocab(vocab: Record<string, string[]>): string[] {
  return Object.entries(vocab).flatMap(([kind, words]) => words.filter((w) => !IMPLEMENTED[kind]?.includes(w)).map((w) => `${kind}: ${w}`));
}

export function loadDb(raw: RawData): Db {
  const missing = missingVocab(raw.vocab);
  if (missing.length) throw new Error(`エンジンにない語彙があります：${missing.join('、')}`);
  const index = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
  return {
    assets: raw.assets.assets, asset: index(raw.assets.assets),
    skills: raw.skills.skills, skill: index(raw.skills.skills),
    events: raw.events.events, event: index(raw.events.events),
    eras: raw.eras.eras, era: index(raw.eras.eras), acts: raw.eras.acts,
    endings: raw.titles.endings, lives: raw.titles.lives,
    propLabels: raw.assets.prop_labels, propValues: raw.assets.prop_values, propMoney: raw.assets.prop_money,
  };
}
