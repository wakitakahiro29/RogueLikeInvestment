// event の帯に出す、シルエットの場面。遠くの景色・地面に立つもの・空の光の中のもの を重ねる。
// どの event に何を出すかは data/scenes.json（tools/data-src/scenes.py から作る）。ここは描き方だけ。
import scenes from '../../data/scenes.json';
import { hex, LOOK, W } from './theme.ts';

const ICONS = scenes.icons as Record<string, { by: string; d: string }>;
const SIZES = scenes.sizes as Record<string, number>;
const EVENTS = scenes.events as Record<string, string>, PILES = scenes.piles as Record<string, string>;

/** 遠くの景色：絵の名前、大きさ（高さに対する割合）、左端の位置 */
const FAR: Record<string, { icon: string; size: number; at: number[] }> = {
  city: { icon: 'modern-city', size: 0.72, at: [-12, 108, 228, 340] },
  town: { icon: 'village', size: 0.5, at: [-14, 74, 160, 248, 332] },
  woods: { icon: 'pine-tree', size: 0.62, at: [-34, 14, 66, 120, 190, 244, 300, 344] },
  hills: { icon: 'mountain-road', size: 0.66, at: [-40, 70, 178, 290] },
  sea: { icon: 'sailboat', size: 0.3, at: [40, 250] },
  factory: { icon: 'factory', size: 0.6, at: [-20, 90, 200, 310] },
};
const rgb = (c: number) => [c >> 16, (c >> 8) & 255, c & 255];
const mix = (a: number, b: number, t: number) => rgb(a).reduce((n, x, i) => (n << 8) | Math.round(x + (rgb(b)[i] - x) * t), 0);
const GLOW = 0xffe6b8, NIGHT = 0x14142a;
/** 題の下のここから、空が明るくなる。光の丸の大きさと、右端からの位置 */
const SKY_FROM = 60, SUN = { r: 43, right: 62 };
/** 題は、光の丸にかからない幅におさめる */
export const SCENE_TITLE_W = W - SUN.right - SUN.r - 28;

function icon(g: CanvasRenderingContext2D, name: string, x: number, bottom: number, size: number, color: string) {
  g.save();
  g.translate(x, bottom - size);
  g.scale(size / 512, size / 512);
  g.fillStyle = color;
  g.fill(new Path2D(ICONS[name].d));
  g.restore();
}

/** 幅 W、高さ h の場面を描く。titleEnd は題の下端（これより上には、人や物を出さない） */
export function paintScene(g: CanvasRenderingContext2D, eventId: string | null, pile: string, h: number, titleEnd: number, own?: string) {
  // own：その場で作った event が書いた場面。知らない絵の名前は描かない
  const [place, ...all] = (own || EVENTS[eventId ?? ''] || PILES[pile] || PILES.notice).split(/\s+/).filter(Boolean);
  const parts = all.filter((x) => !!ICONS[x.replace(/^@/, '')]);
  const { fill, edge } = LOOK[pile] ?? LOOK.notice, ink = hex(mix(edge, NIGHT, 0.55)), ground = h - 13;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, hex(fill));
  sky.addColorStop(Math.min(0.9, SKY_FROM / h), hex(fill));
  sky.addColorStop(1, hex(mix(fill, GLOW, 0.72)));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, h);

  const back = hex(mix(fill, edge, 0.5)), far = FAR[place];
  g.globalAlpha = 0.55;
  if (far) for (const x of far.at) icon(g, far.icon, x, ground + 4, Math.min(150, far.size * (h - 30)), back);
  else { g.fillStyle = back; g.fillRect(0, ground - 22, W, 22); } // 部屋：壁の下のほうの板
  g.globalAlpha = 1;

  // 空の光。その中に、話のしるしを 1 つ
  const sign = parts.find((x) => x.startsWith('@'))?.slice(1), cx = W - SUN.right, cy = Math.min(62, h / 2 - 3);
  g.fillStyle = hex(GLOW);
  g.beginPath();
  g.arc(cx, cy, SUN.r, 0, Math.PI * 2);
  g.fill();
  if (sign) icon(g, sign, cx - 27, cy + 27, 54, ink);

  // 地面と、その上に立つもの。せまいときは、題に重なるので出さない
  g.fillStyle = ink;
  g.fillRect(0, ground, W, h - ground);
  const unit = Math.min(84, ground - titleEnd - 4), names = parts.filter((x) => !x.startsWith('@'));
  if (unit < 34) return;
  const size = (n: string) => Math.min(unit * (SIZES[n] ?? 0.6), n === 'person' ? unit : ground - titleEnd);
  const sizes = names.map(size), gap = 2, total = sizes.reduce((a, b) => a + b + gap, -gap);
  let x = Math.max(10, (W - 40 - total) / 2 - 20);
  names.forEach((n, i) => { icon(g, n, x, ground + sizes[i] * 0.035, sizes[i], ink); x += sizes[i] + gap; });
}

// ---------- クレジット ----------
const AUTHORS: Record<string, string> = { lorc: 'Lorc', delapouite: 'Delapouite', skoll: 'Skoll', sbed: 'Sbed', 'carl-olsen': 'Carl Olsen', 'caro-asercion': 'Caro Asercion', rihlsul: 'Rihlsul', willdabeast: 'Willdabeast' };
/** 使っている絵の数が多い順の、作者の名前 */
export const iconAuthors = (): string[] => {
  const n = new Map<string, number>();
  for (const x of Object.values(ICONS)) n.set(x.by, (n.get(x.by) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([k]) => AUTHORS[k] ?? k);
};
