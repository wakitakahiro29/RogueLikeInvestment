// AI の答えの形（JSON Schema）。Gemini の responseJsonSchema にそのまま渡す。読むのは src/engine/made.ts の readAct
/** 数には幅をつける（幅がないと、桁が止まらなくなることがある） */
const num = (description: string, minimum = -100000, maximum = 100000) => ({ type: 'number', description, minimum, maximum });
const int = (description: string, minimum = -10, maximum = 10) => ({ type: 'integer', description, minimum, maximum });
const str = (description: string, maxLength?: number) => ({ type: 'string', description, ...(maxLength && { maxLength }) });
const obj = (properties: Record<string, unknown>, required: string[] = [], description?: string) => ({ type: 'object', properties, required, ...(description && { description }) });
const arr = (items: unknown, maxItems: number, description?: string) => ({ type: 'array', items, maxItems, ...(description && { description }) });

const FACTOR = ['keiki', 'kinri', 'enyasu', 'inflation'];
const factors = (what: string) => obj(Object.fromEntries(FACTOR.map((f) => [f, int(what)])), FACTOR);

const factor = (description: string) => ({ type: 'string', enum: FACTOR, description });

/** スキルの条件（簡単な書き方。エンジンが直す） */
const when = obj({
  factor: factor('去年このファクターが動いた年だけ効く'), dir: { type: 'string', enum: ['up', 'down'], description: 'up：5% 以上上がった年、down：5% 以上下がった年' },
  stress_min: int('ストレスがこれ以上の年だけ', 0, 10), has: str('この資産を持っているときだけ（key）'),
}, [], 'この条件の年だけ効く');

/** スキルの性質。1 つに 1 種類 */
const part = obj({
  stress: int('毎年のストレス（−2〜2）', -2, 2), living: num('生活費の %（−25〜15）', -25, 15), salary: num('salary の %（−20〜20）', -20, 20),
  gain: num('持っている資産の値上がりの幅 %', -20, 20), loss: num('持っている資産の値下がりの幅 %', -20, 20), tough: int('体を壊すストレスの値の増減', -2, 2),
  when,
});

const stock = obj({
  key: str('英小文字の短い名前'), name: str('名前', 18), text: str('説明', 100),
  likes: factor('このファクターが上がると値上がりする'), hates: factor('このファクターが上がると値下がりする（なくてもいい）'),
  risk: { type: 'string', enum: ['safe', 'normal', 'wild'], description: 'safe：あまり動かない、normal：株くらい、wild：博打' },
  lock: { type: 'boolean', description: '買うと 10 年売れない代わりに、少し多く増える' },
}, ['key', 'name', 'text', 'likes', 'risk']);

const asset = obj({
  key: str('英小文字の短い名前。夢の資産は "dream"'), name: str('名前', 18), text: str('説明', 100),
  cash: num('毎年の cash（万円。＋は入る、−は出る）'), stress: int('毎年のストレス（−2〜2）', -2, 2), years: int('何年でなくなるか（なくならないなら書かない）', 1, 40),
}, ['key', 'name', 'text']);

const skill = obj({ key: str('英小文字の短い名前'), name: str('名前', 18), text: str('説明', 100), parts: arr(part, 3, 'スキルの性質') }, ['key', 'name', 'text', 'parts']);

const effect = obj({
  cash: num('いま動く cash（万円。払うなら −）'), stress: int('ストレスの増減（−3〜3）', -3, 3),
  gain: str('手に入れる資産・スキル・投資先の key。投資先なら次の取引所に並ぶ'),
  chance: obj({ p: num('当たる確率', 0, 1), then_cash: num('当たりの cash（万円）'), then_text: str('当たり', 80), else_cash: num('外れの cash（万円）'), else_text: str('外れ', 80) }, ['p', 'then_text', 'else_text'], '運しだい'),
});

const event = obj({
  key: str('英小文字の短い名前'), name: str('題', 16), text: str('選ぶ前の文（100〜160 字）', 200),
  scene: str('場面「場所 立つもの… @しるし」', 80),
  needs: str('この資産・スキル（key）を持っているときだけ起きる'),
  options: arr(obj({ label: str('選択肢', 16), text: str('選んだあとの文（50〜100 字）', 130), effects: arr(effect, 4) }, ['label', 'text', 'effects']), 3),
}, ['key', 'name', 'text', 'scene', 'options']);

const era = obj({
  name: str('時代の名前（「〜の時代」の〜）', 12), text: str('どんな時代か', 120), hint: str('どの資産が強いか、弱いか', 120),
  bias: factors('毎年のファクターの偏り %（−10〜10、5 刻み）'),
}, ['name', 'text', 'hint', 'bias']);

const dream = obj({
  name: str('夢の名前（短く）', 20), text: str('夢の説明', 100),
  kind: { type: 'string', enum: ['money', 'asset'], description: 'money：総資産がいくらになればかなうか。asset：夢の資産（key "dream"）を手に入れ、hold 年持てばかなう' },
  amount: num('money のとき、めざす総資産（万円。3000〜50000）'), price: num('asset のとき、夢を手に入れる値段（万円）', 0, 1000000), hold: int('asset のとき、持ち続ける年数（0〜10）', 0, 10),
}, ['name', 'text', 'kind']);

const job = obj({ name: str('仕事の名前', 18), text: str('説明', 100), salary: num('はじめの 1 年の salary（万円。200〜500）', 100, 1000) }, ['name', 'text', 'salary']);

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
    stocks: arr(stock, 6, '取引所に並ぶ投資先 4〜6 個'),
    assets: arr(asset, 4, '出来事で手に入る、売れないもの（店・副業・家・つながり…）'),
    skills: arr(skill, 3, '出来事で手に入る性格・特技'),
    events: arr(event, 12, '道の出来事 10 本'),
    ...(!first && { dream_event: event }),
  }, [...(first ? ['dream', 'job'] : ['dream_event']), 'era', 'stocks', 'events']);
}
