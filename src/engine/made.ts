// その場で作る event（schema 14 章）。頼む文を作り、返ってきたものを調べて event にする。
// だれに頼むか（Claude）は画面の側が持つ。ここは文字列と JSON だけを扱う。
import type { Ctx, Effect, EventDef } from './types.ts';
import { eraDef, eraPhase, holdingName, defOf, livingCost, salary } from './derive.ts';
import { HEALTH_BREAK, NODE_TYPES, STRESS_LIVING } from './rules.ts';
import { pick, shuffle, stream } from './rng.ts';

/** 道の event の、何回に 1 回をその場で作るか */
export const MADE_EVERY = 3;

/** 数の範囲（20 歳の物価）。はみ出した数は、ここで止める */
const LIMIT = { cash: [-600, 300], stress: [-3, 3], living_cost: [-80, 80], salary_pct: [-6, 6], years: [1, 5], p: [0.1, 0.9] } as const;
const CHANCE_CASH = [-600, 600] as const; // 確率つきなら、当たりを少し大きくできる
const MAX_EFFECTS = 3;
const LENGTH = { name: 16, text: 100, label: 16, after: 80 };
/** 選択肢 1 つの重さ（下の worth）の範囲。得ばかり、損ばかりの event を止める */
const WORTH = [-700, 250] as const;
const STRESS_WORTH = 110;

type Keys = keyof typeof LIMIT;
const NUMBERS = ['cash', 'stress', 'living_cost', 'salary_pct'] as const;
const clamp = (v: number, [lo, hi]: readonly [number, number] | readonly number[]) => Math.min(hi, Math.max(lo, v));
class Bad extends Error {}

function text(v: unknown, max: number, what: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new Bad(`${what}がない`);
  const s = v.replace(/\s+/g, ' ').trim();
  if ([...s].length > max) throw new Bad(`${what}が長い（${[...s].length} 文字）`);
  // 金額と割合は札が出す。文に書くと、札とずれる
  if (/[{}]|[0-9０-９][0-9０-９,，.]*\s*(万|億|円|%|％|パーセント)/.test(s)) throw new Bad(`${what}に金額や割合がある`);
  return s;
}

function num(v: unknown, key: Keys, range: readonly number[] = LIMIT[key]): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Bad(`${key} が数でない`);
  const step = key === 'cash' || key === 'living_cost' ? 10 : key === 'p' ? 0.05 : 1;
  return Number((Math.round(clamp(v, range) / step) * step).toFixed(2));
}

function effect(c: Ctx, raw: any, inChance: boolean): Effect[] {
  if (!raw || typeof raw !== 'object') throw new Bad('効果の形が違う');
  const keys = Object.keys(raw).filter((k) => k !== 'years');
  if (keys.length !== 1) throw new Bad(`1 つの効果に key が ${keys.length} 個ある`);
  const key = keys[0];
  if (key === 'chance' && !inChance) {
    const v = raw.chance ?? {};
    const then = effects(c, v.then, true), other = effects(c, v.else ?? [], true);
    if (!then.length && !other.length) throw new Bad('確率の中身がない');
    return [{ chance: { p: num(v.p, 'p'), then, then_text: text(v.then_text, LENGTH.after, '当たりの文'), else: other, else_text: text(v.else_text, LENGTH.after, '外れの文') } }];
  }
  if (!NUMBERS.includes(key as any) || (inChance && key !== 'cash' && key !== 'stress')) throw new Bad(`使えない効果 ${key}`);
  const n = num(raw[key], key as Keys, key === 'cash' && inChance ? CHANCE_CASH : undefined);
  if (!n || (key === 'salary_pct' && !salary(c))) return []; // salary がない人の salary は動かない
  return [key === 'living_cost' ? { living_cost: n, years: num(raw.years ?? 1, 'years') } : { [key]: n }];
}
function effects(c: Ctx, raw: unknown, inChance = false): Effect[] {
  if (!Array.isArray(raw)) throw new Bad('effects が list でない');
  if (raw.length > MAX_EFFECTS) throw new Bad('効果が多すぎる');
  return raw.flatMap((e) => effect(c, e, inChance));
}

/** 平均でいくら動くか：[cash、生活費の合計、salary の合計、ストレス]。大きいほど得 */
function gains(c: Ctx, list: Effect[]): number[] {
  const sum = [0, 0, 0, 0], add = (g: number[], w = 1) => g.forEach((x, i) => { sum[i] += x * w; });
  for (const e of list) {
    if (e.chance) { add(gains(c, e.chance.then), e.chance.p); add(gains(c, e.chance.else), 1 - e.chance.p); } else {
      add([e.cash ?? 0, -(e.living_cost ?? 0) * (e.years ?? 0), ((e.salary_pct ?? 0) / 100) * (salary(c) / c.s.price) * 10, -(e.stress ?? 0)]);
    }
  }
  return sum;
}
const worth = (g: number[]) => g[0] + g[1] + g[2] + g[3] * STRESS_WORTH;

/** 返ってきた JSON を event にする。決まりに合わなければ、理由を返す */
export function readMade(c: Ctx, pile: string, raw: any): { event: EventDef } | { error: string } {
  try {
    if (!raw || typeof raw !== 'object') throw new Bad('event の形が違う');
    if (!Array.isArray(raw.options) || raw.options.length !== 2) throw new Bad('選択肢が 2 つでない');
    const options = raw.options.map((o: any) => ({ label: text(o?.label, LENGTH.label, '選択肢の名前'), effects: effects(c, o?.effects), text: text(o?.text, LENGTH.after, '選んだあとの文') }));
    const [a, b] = options.map((o: any) => gains(c, o.effects));
    // 二択には、どちらにも得と損をつける
    if (a.every((x: number, i: number) => x >= b[i]) || b.every((x: number, i: number) => x >= a[i])) throw new Bad('片方が一方的に得');
    for (const g of [a, b]) if (worth(g) < WORTH[0] || worth(g) > WORTH[1]) throw new Bad(`重さが範囲の外（${Math.round(worth(g))}）`);
    return { event: { id: `made_${c.s.age}`, name: text(raw.name, LENGTH.name, '名前'), pile, text: text(raw.text, LENGTH.text, '選ぶ前の文'), options } };
  } catch (e) {
    if (e instanceof Bad) return { error: e.message };
    throw e;
  }
}

/** お手本。同じ山の、短い語彙だけでできた二択を使う */
function examples(c: Ctx, pile: string) {
  const simple = (list: Effect[]): boolean => list.every((e) => Object.keys(e).every((k) =>
    (k === 'chance' ? simple(e.chance.then) && simple(e.chance.else ?? []) : k === 'years' || (k === 'living_cost' && !e.years ? false : (NUMBERS.includes(k as any) && typeof e[k] === 'number')))));
  const ok = c.db.events.filter((e) => e.pile in NODE_TYPES && e.options?.length === 2 && e.options.every((o) => o.effects.length && simple(o.effects)));
  const mixed = shuffle(stream(c.s.seed, 'made', c.s.age), ok);
  return [...mixed.filter((e) => e.pile === pile), ...mixed.filter((e) => e.pile !== pile)].slice(0, 3)
    .map(({ name, text, options }) => JSON.stringify({ name, text, options: options!.map(({ label, effects, text }) => ({ label, effects, text })) }));
}

/** 二択の形。毎回 1 つ引いて、似た形が続かないようにする */
const SHAPES = [
  '片方は cash を払って楽になり、もう片方は払わずに我慢する',
  '片方は cash が入るが疲れ、もう片方は入らないが休める',
  '片方に chance を使う。うまくいくかは分からないが、もう片方は確実',
  '片方は今まとめて払い、もう片方は何年か生活費が上がる',
  'どちらも cash を払うが、多く払うほど気が楽になる',
];

/** Claude に頼む文。今の人生の様子と、守る決まりを書く */
export function makePrompt(c: Ctx, pile: string): string {
  const { s } = c, real = (n: number) => Math.round(n / s.price / 10) * 10; // 20 歳の物価
  const held = (cls: string) => [...new Set(s.holdings.filter((h) => defOf(c, h).class === cls).map((h) => holdingName(c, h)))].join('、') || 'なし';
  const past = s.log.slice(-12).map((l) => { const e = eventOf(c, l.event); return e ? `${l.age}歳「${e.name}」${l.option ? `→${l.option}` : ''}` : ''; }).filter(Boolean).join('、');
  const pay = real(salary(c)), r = stream(s.seed, 'theme', s.age);
  return `スマホの「資産運用人生ゲーム」の出来事を 1 つ作ってください。20 歳から 80 歳まで、仕事と資産運用で破産せずに生きるゲームです。1 年に 1 回、出来事が起きて、二択から選びます。

# 今の主人公
- ${s.age} 歳。選んだ道は「${NODE_TYPES[pile].name}」。必ず「${NODE_TYPES[pile].name}」の話にする
- 話題：${pick(r, c.db.themes[pile])}。年齢や暮らしに合わなければ、近い話題に変えてよい
- 二択の形：${pick(r, SHAPES)}
- 時代：${eraDef(c).id}（${eraPhase(c).name}）。${eraDef(c).text}
- cash ${real(s.cash)}、salary ${pay ? `毎年 ${pay}` : 'なし（働いていない）'}、生活費 毎年 ${real(livingCost(c))}
- ストレス ${s.stress}（0〜10。${HEALTH_BREAK} で体を壊す）
- 家族・仕事・暮らし：${held('non_tradable')}
- 持っている資産：${held('tradable')}
- 借金など：${held('liability')}
- スキル：${s.skills.map((id) => c.db.skill.get(id)!.name).join('、') || 'なし'}
- 最近の出来事：${past || 'なし'}

# 決まり
- 主人公の年齢・時代・持っているものに合う話にする。上に書いていない家族・仕事・資産を、持っている前提にしない。結婚、出産、就職、退職、家の購入のような、人生が変わる話にしない
- 資産の売り買い、借金、返済の話にしない。effects で動かせないので、話と食い違う。お金の話なら、家計、節約、契約、買い物などにする。もうけ話に乗って得をする話にしない。お金を貸してほしいと頼まれる話は、ありふれているので避ける
- cash が増えるのは、お金が入る理由（臨時の仕事、謝礼、返金など）があるときだけ。断る・何もしないだけで cash を増やさない
- 最近の出来事の続きにしてもよいが、同じ話はくり返さない
- 二択は、どちらにも得と損をつける。片方だけが得な形にしない。たとえば「cash を払ってストレスが下がる」と「払わないがストレスが上がる」
- 選ぶ前の文を読めば、それぞれを選ぶと何が起きそうか想像できるようにする
- 文の中に、金額・割合・ストレスの数を書かない。数は effects だけに書く（画面が札にして見せる）。結果の文は effects と食い違わせない
- 実在の会社・商品・人・事件の名前を出さない。特定の投資をすすめない。差別、性的な話、自殺、むごい話は書かない
- 平易で短い日本語。「だ・である」調。絵文字は使わない

# 使える effects（金額は 20 歳の物価。1 つの object に key は 1 つ）
- {"cash": -300}：その場で cash が動く。${LIMIT.cash[0]}〜${LIMIT.cash[1]}
- {"stress": 1}：ストレスが動く。${LIMIT.stress[0]}〜${LIMIT.stress[1]}。1 上がると生活費が毎年 ${STRESS_LIVING} 増える
- {"living_cost": 40, "years": 3}：毎年の生活費が動く。${LIMIT.living_cost[0]}〜${LIMIT.living_cost[1]}、${LIMIT.years[0]}〜${LIMIT.years[1]} 年${pay ? `\n- {"salary_pct": 3}：salary がずっと % で変わる。${LIMIT.salary_pct[0]}〜${LIMIT.salary_pct[1]}。仕事の話のときだけ` : ''}
- {"chance": {"p": 0.4, "then": [...], "then_text": "当たりの文", "else": [...], "else_text": "外れの文"}}：確率 p で then、外れたら else。中に書けるのは cash（${CHANCE_CASH[0]}〜${CHANCE_CASH[1]}）と stress だけ
1 つの選択肢に ${MAX_EFFECTS} 個まで。ストレス 1 は cash 100 くらいの重さと考えて、二択の重さをだいたいそろえる。

# 長さ
name ${LENGTH.name - 4} 文字まで、選ぶ前の text ${LENGTH.text - 40} 文字まで、label ${LENGTH.label - 4} 文字まで、選んだあとの text と then_text・else_text ${LENGTH.after - 40} 文字まで。

# お手本（形と重さの参考。同じ話にしない）
${examples(c, pile).join('\n')}

お手本と同じ形の JSON を 1 つだけ返してください。`;
}

/** event の中身。その場で作ったものは、状態の中にある */
export const eventOf = (c: Ctx, id: string): EventDef | undefined => c.s.made?.[id] ?? c.db.event.get(id);
