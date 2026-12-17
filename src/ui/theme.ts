export const W = 390;
export const H = 844;
export const PAD = 16;

/** 面の色。地は明るい紙、見出しは濃い緑、主役のボタンは黄色 */
export const C = {
  bg: 0xf4f0e6, head: 0x0f4f4a, headDeep: 0x0a3b37, headLine: 0x2c716a, panel: 0xffffff, well: 0xe9e3d4, line: 0xddd6c4, line2: 0xbfb6a0,
  gold: 0xffc72c, goldEdge: 0xd39a00, goldSoft: 0xfff0c2, ink: 0x1b2440, inkEdge: 0x0c1226,
  goodBg: 0xdbf2e4, badBg: 0xfbe1df, factorBg: 0xfdeac6, lockBg: 0xdfecfb, plainBg: 0xece7da,
  red: 0xc8252f, redEdge: 0x8f141c, cash: 0x3fc98a, lock: 0x5ba3f0, orange: 0xff9d3c,
};
/** 文字の色。white・head* は、濃い面の上だけで使う */
export const T = {
  text: '#1B2440', soft: '#424B66', mute: '#666D82', faint: '#989DAC', gold: '#8A5A00', good: '#08703F', bad: '#B51E28', lock: '#1B5AA3', factor: '#874E00',
  white: '#FFFFFF', head: '#BFE0DA', headGood: '#7CF0B5', headBad: '#FFB9B3', headGold: '#FFD65C',
};
export const FONT = '"Zen Kaku Gothic New", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
export const NUM = `"Space Grotesk", ${FONT}`;
export const toneText = (t: string) => (({ good: T.good, bad: T.bad, factor: T.factor, lock: T.lock }) as Record<string, string>)[t] ?? T.soft;
export const toneBg = (t: string) => (({ good: C.goodBg, bad: C.badBg, factor: C.factorBg, lock: C.lockBg }) as Record<string, number>)[t] ?? C.plainBg;
export const signColor = (n: number) => (Math.round(n) > 0 ? T.good : Math.round(n) < 0 ? T.bad : T.mute);
export const headSign = (n: number) => (Math.round(n) > 0 ? T.headGood : Math.round(n) < 0 ? T.headBad : T.head);
export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** map のマスと event の山の、色・印・名前。dark：面が明るいので、上の文字を濃くする */
export interface Look { icon: string; name: string; fill: number; edge: number; ink?: string; dark?: boolean }
export const LOOK: Record<string, Look> = {
  market: { icon: 'chart', name: '取引所', fill: C.gold, edge: C.goldEdge, ink: T.gold, dark: true },
  rich: { icon: 'crown', name: '富裕層', fill: 0x3a2a63, edge: 0x221740 },
  work: { icon: 'bag', name: '仕事', fill: 0x2b66c9, edge: 0x1a468f },
  family: { icon: 'people', name: '家族', fill: 0x8a4fbf, edge: 0x5f3289 },
  life: { icon: 'house', name: '暮らし', fill: 0x1f8a5b, edge: 0x125c3b },
  money: { icon: 'coin', name: 'お金', fill: 0x8c5f2e, edge: 0x5f3f1c },
  era: { icon: 'clock', name: '時代', fill: 0xc9570f, edge: 0x8f3b06 },
  chance: { icon: 'dice', name: 'チャンス', fill: 0xc72f67, edge: 0x8a1c45 },
  rest: { icon: 'moon', name: '休み', fill: 0x2a8296, edge: 0x175a69 },
  trial: { icon: 'alert', name: '大きな出費', fill: C.red, edge: C.redEdge },
  milestone: { icon: 'flag', name: '節目', fill: 0x2a3560, edge: 0x182040 },
  auto: { icon: 'bang', name: '出来事', fill: 0x4a5270, edge: 0x2f3650 },
  world: { icon: 'globe', name: '世界の出来事', fill: 0x9c1f3f, edge: 0x6b1029 },
  made: { icon: 'flag', name: 'あなたの物語', fill: 0x6a3fa0, edge: 0x452670 },
  dream: { icon: 'star', name: '夢', fill: 0xd4497a, edge: 0x962c55 },
  followup: { icon: 'bang', name: '続き', fill: 0x4a5270, edge: 0x2f3650 },
  notice: { icon: 'bang', name: '知らせ', fill: 0x4a5270, edge: 0x2f3650 },
};

/** 24 × 24 の線の絵 */
export const ICON: Record<string, string> = {
  bag: 'M4 8h16v11H4z M9 8V5h6v3 M4 13h16',
  people: 'M8.5 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6z M3 20v-1.5a5.5 5.5 0 0 1 11 0V20 M17 12a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5z M17 15a4 4 0 0 1 4 4v1',
  house: 'M3 11.5L12 4l9 7.5 M5.5 10v10h13V10 M10 20v-6h4v6',
  coin: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M8.5 7.5L12 12l3.5-4.5 M12 12v5 M9 12.5h6 M9 15h6',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M12 7v5.5l3.5 2',
  dice: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8.5 8.5h.01 M15.5 8.5h.01 M12 12h.01 M8.5 15.5h.01 M15.5 15.5h.01',
  chart: 'M3 17.5l6-6 4 4 8-9 M15 6.5h6v6',
  crown: 'M5 19h14 M5 15.5L3.5 6.5l5 4L12 4.5l3.5 6 5-4L19 15.5z',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
  alert: 'M12 4l9.5 16h-19z M12 10v4.5 M12 17.2h.01',
  flag: 'M6 21V4 M6 5h13l-3.5 4L19 13H6',
  bang: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M12 7.5v5.5 M12 16.5h.01',
  globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M3 12h18 M12 3c4.5 5 4.5 13 0 18 M12 3c-4.5 5-4.5 13 0 18',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  swap: 'M4 8h14 M14 4l4 4-4 4 M20 16H6 M10 12l-4 4 4 4',
  check: 'M5 12.5l5 5L19.5 7',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  close: 'M6 6l12 12 M18 6L6 18',
};
