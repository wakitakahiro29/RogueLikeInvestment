// AI の答えの形（JSON Schema）。Gemini の responseJsonSchema にそのまま渡す。読むのは src/engine/made.ts の readAct
/** 数には幅をつける（幅がないと、桁が止まらなくなることがある） */
const num = (description: string, minimum = -100000, maximum = 100000) => ({ type: 'number', description, minimum, maximum });
const int = (description: string, minimum = -10, maximum = 10) => ({ type: 'integer', description, minimum, maximum });
const str = (description: string, maxLength?: number) => ({ type: 'string', description, ...(maxLength && { maxLength }) });
const obj = (properties: Record<string, unknown>, required: string[] = [], description?: string) => ({ type: 'object', properties, required, ...(description && { description }) });
const arr = (items: unknown, maxItems: number, description?: string) => ({ type: 'array', items, maxItems, ...(description && { description }) });

const FACTOR = ['keiki', 'kinri', 'enyasu', 'inflation'];
const factors = (what: string) => obj(Object.fromEntries(FACTOR.map((f) => [f, int(what)])), FACTOR);
const range = obj({ min: num('以上', -100, 100), max: num('以下', -100, 100) });

const when = obj({
  last_factor: obj(Object.fromEntries(FACTOR.map((f) => [f, range]))),
  age: range, stress: range,
  has: str('この資産を持っているとき（key）'), lacks: str('この資産を持っていないとき（key）'),
}, [], 'この条件の年だけ効く');

const part = obj({
  cash: num('毎年の cash（万円。＋は入る、−は出る）'), grow: num('毎年の cash が 1 年ごとに増える額（万円）'),
  stress: int('毎年のストレス（−2〜2）'), living: num('生活費の %（−25〜15）'), salary: num('salary の %（−20〜20）'),
  gain: num('値上がりの幅 %（スキルだけ）'), loss: num('値下がりの幅 %（スキルだけ）'), tough: int('体を壊すストレスの値の増減（スキルだけ）'),
  luck: obj({ p: num('毎年起きる確率 0.03〜0.5', 0, 1), text: str('起きたときの文', 80), cash: num('万円'), stress: int(''), value: num('value の %（値動きする資産だけ）') }, ['p', 'text']),
  when,
});

const thing = obj({
  key: str('英小文字の短い名前。夢の資産は "dream"'),
  kind: { type: 'string', enum: ['asset', 'stock', 'skill'], description: 'asset：売れないもの（毎年 cash などを生む）、stock：取引所で売り買いする値動きする資産、skill：一生続く性質' },
  name: str('名前', 18), text: str('説明', 100),
  parts: arr(part, 4, 'asset と skill の性質'),
  years: int('asset が何年でなくなるか（なくならないなら書かない）', 1, 40), end: num('なくなる年の cash（万円）'),
  market: obj({
    x: factors('ファクターの倍率（−3〜3）。景気が 5% 上がると value が 5% × 倍率 動く'),
    fixed: num('毎年の値動きの % （ファクターと別。−20〜15）'), swing: num('毎年のぶれの %（0〜35）'), yield: num('毎年の配当・利子の %（0〜8）'), lock: int('買うと売れなくなる年数（0 か 10 以上）', 0, 20),
  }, ['x', 'fixed', 'swing', 'yield'], 'stock だけ'),
}, ['key', 'kind', 'name', 'text', 'parts']);

const effect = obj({
  cash: num('いま動く cash（万円。払うなら −）'), stress: int('ストレスの増減（−3〜3）'),
  living: num('生活費が毎年増える額（万円）'), years: int('living が続く年数', 1, 10),
  salary: num('salary の %（−15〜15）'),
  gain: str('手に入れる資産・スキルの key。stock なら次の取引所に並ぶ'),
  lose: { type: 'boolean', description: 'needs の資産を手放す' }, change: num('needs の資産の毎年の cash を変える額（万円）'),
  chance: obj({
    p: num('当たる確率', 0, 1), then_cash: num('当たりの cash（万円）'), then_stress: int('当たりのストレス'), then_text: str('当たり', 80),
    else_cash: num('外れの cash（万円）'), else_stress: int('外れのストレス'), else_text: str('外れ', 80),
  }, ['p', 'then_text', 'else_text'], '運しだい'),
  next: str('続きの event の key'), in: int('続きが何年後に来るか（1〜10）', 1, 10),
});

const event = obj({
  key: str('英小文字の短い名前'), name: str('題', 16), text: str('選ぶ前の文', 120),
  scene: str('場面「場所 立つもの… @しるし」。場所は city town woods hills sea factory room のどれか。立つものとしるしは、指示にある絵の名前', 80),
  needs: str('この資産・スキル（key）を持っているときだけ起きる。持っていない人には何も起きない'),
  options: arr(obj({ label: str('選択肢', 16), text: str('選んだあとの文', 100), effects: arr(effect, 5) }, ['label', 'text', 'effects']), 3),
}, ['key', 'name', 'text', 'scene', 'options']);

const era = obj({
  name: str('時代の名前（「〜の時代」の〜）', 12), text: str('どんな時代か', 120), hint: str('どの資産が強いか、弱いか', 120),
  bias: factors('毎年のファクターの偏り %（−10〜10、5 刻み）'),
  deposit: num('預金の利子 %（0〜3）'), loan: num('銀行ローンの金利の倍率（0.5〜2）'),
  turn: obj({ year: int('期の何年目から（3〜8）', 1, 9), name: str('後半の名前', 12), bias: factors('後半の偏り %'), crash: { type: 'boolean', description: '後半は大暴落が起きやすい' } }, ['year', 'name', 'bias'], '途中で流れが変わるなら'),
}, ['name', 'text', 'hint', 'bias']);

const dream = obj({
  name: str('夢の名前（短く）', 20), text: str('夢の説明', 100),
  kind: { type: 'string', enum: ['money', 'asset'], description: 'money：総資産がいくらになればかなうか。asset：夢の資産（key "dream"）を手に入れ、hold 年持てばかなう' },
  amount: num('money のとき、めざす総資産（万円。3000〜50000）'), hold: int('asset のとき、持ち続ける年数（0〜10）', 0, 10),
}, ['name', 'text', 'kind']);

const job = obj({ name: str('仕事の名前', 18), text: str('説明', 100), salary: num('はじめの 1 年の salary（万円。200〜500）'), x: factors('salary がファクターで動く倍率（−2〜2）') }, ['name', 'text', 'salary']);

/** 説明と長さの上限を外す。Gemini は、形が細かすぎるスキーマを受けつけない（説明は指示文に書く） */
const lean = (x: any): any => (Array.isArray(x) ? x.map(lean) : x && typeof x === 'object'
  ? Object.fromEntries(Object.entries(x).filter(([k]) => !['description', 'maxLength', 'maxItems'].includes(k)).map(([k, v]) => [k, lean(v)])) : x);

/** first：最初の期だけ、夢と仕事も作る */
export function draftSchema(first: boolean) {
  return lean(fullSchema(first));
}
export function fullSchema(first: boolean) {
  return obj({
    ...(first && { dream, job }),
    era,
    things: arr(thing, 14, '資産・スキル。stock は 5〜8 個（取引所に並ぶ）'),
    dream_event: event,
    events: arr(event, 22, '道の event 14 本と、その続き'),
  }, [...(first ? ['dream', 'job'] : []), 'era', 'things', 'dream_event', 'events']);
}
