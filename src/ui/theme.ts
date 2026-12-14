export const W = 390;
export const H = 844;
export const PAD = 16;

export const C = {
  bg: 0x12161f, panel: 0x1c2230, deep: 0x141925, well: 0x161b26, button: 0x232a3a,
  line: 0x2e3748, line2: 0x3a4458, gold: 0xf2c14e, goldDeep: 0x3a2f12,
  goodBg: 0x17352e, badBg: 0x3a1e24, skillBg: 0x1e3a33, eraBg: 0x3a2a14,
  lockBg: 0x17283a, lock: 0x4f8bc9, family: 0x2b2438, familyLine: 0x4a3e63, red: 0xc94f5b,
};
export const T = {
  text: '#EEF1F6', soft: '#C9D1DE', mute: '#9AA4B5', faint: '#6E788A', gold: '#F2C14E', dark: '#12161F',
  good: '#3DD6B0', goodSoft: '#7FE8CB', bad: '#FF8A8A', badSoft: '#FFB3B3', happy: '#FFA3BF', era: '#F7C77A', lock: '#8FC1F0', family: '#C4B5E8', off: '#4A5468',
};
export const FONT = '"Zen Kaku Gothic New", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
export const NUM = `"Space Grotesk", ${FONT}`;
export const toneText = (t: string) => (({ good: T.goodSoft, bad: T.badSoft, factor: T.era, lock: T.lock }) as Record<string, string>)[t] ?? T.soft;
export const toneBg = (t: string) => (({ good: C.goodBg, bad: C.badBg, factor: C.eraBg, lock: C.lockBg }) as Record<string, number>)[t] ?? C.button;
export const signColor = (n: number) => (Math.round(n) > 0 ? T.good : Math.round(n) < 0 ? T.bad : T.mute);

/** event の山ごとの色と印 */
export const PILE: Record<string, { mark: string; name: string; bg: number; color: string }> = {
  trial: { mark: '危', name: '大きな出費', bg: C.badBg, color: T.bad },
  milestone: { mark: '節', name: '節目', bg: C.goldDeep, color: T.gold },
  work: { mark: '仕', name: '仕事', bg: 0x1b2c42, color: '#8FC1F0' },
  family: { mark: '族', name: '家族', bg: C.family, color: T.family },
  life: { mark: '暮', name: '暮らし', bg: 0x1e3a33, color: T.goodSoft },
  money: { mark: '金', name: 'お金', bg: 0x3a2f12, color: '#F7D98A' },
  era: { mark: '時', name: '時代', bg: C.eraBg, color: T.era },
  chance: { mark: '賭', name: 'チャンス', bg: C.badBg, color: T.badSoft },
  auto: { mark: '！', name: '出来事', bg: C.button, color: T.soft },
  world: { mark: '世', name: '世界の出来事', bg: C.badBg, color: T.bad },
  followup: { mark: '続', name: '続き', bg: C.button, color: T.soft },
  notice: { mark: '・', name: '知らせ', bg: C.button, color: T.soft },
};
