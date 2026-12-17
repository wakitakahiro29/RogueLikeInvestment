import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACT_SAMPLE } from '../src/ui/samples.ts';
import { actContext } from '../src/engine/act.ts';
import { DREAM_ROW } from '../src/engine/map.ts';
import { Game } from '../src/engine/game.ts';
import { loadDb, missingVocab } from '../src/engine/data.ts';
import { raw, readDb } from '../src/sim/load.ts';
import { play } from '../src/sim/play.ts';
import { POLICIES } from '../src/sim/policies.ts';
import { assetTotal, bankLimit, cardLimit, loanBalance, pendingItems, pendingTotal, salary, shortage } from '../src/engine/derive.ts';
import { createHolding } from '../src/engine/holdings.ts';
import { run, silent } from '../src/engine/effects.ts';
import { splitGains } from '../src/engine/gains.ts';
import { END_AGE, MONEY, scoreOf } from '../src/engine/rules.ts';
import { rollFactors } from '../src/engine/settlement.ts';

const db = readDb();
const omakase = POLICIES.find((p) => p.name === 'おまかせ')!;
/** 夢を書いて、見本の 1 期目を入れたゲーム */
function begin(seed = 3) {
  const g = Game.start(db, seed, { dream: '港町で猫カフェ', world: '' });
  expect(g.waiting).toBe(true);
  const got = g.addAct(ACT_SAMPLE);
  expect(got).not.toHaveProperty('error');
  return g;
}
/** 20 歳の取引所にいるゲーム（cash 400） */
function atMarket(seed = 3) {
  const g = begin(seed);
  g.chooseNode(0);
  expect(g.s.phase).toBe('market');
  g.s.cash = 400;
  return g;
}
/** 30 歳（2 期目のはじめ）にして、見本を 2 期目の中身として入れる */
function toAct2(g: Game, draft: any = ACT_SAMPLE) {
  g.s.age = 30; g.s.phase = 'map'; g.s.path = []; g.s.map = { act: 2, rows: [] };
  expect(g.waiting).toBe(true);
  const { dream: _d, job: _j, ...rest } = draft;
  expect(g.addAct(rest)).not.toHaveProperty('error');
  return g;
}
const idOf = (g: Game, name: string) => g.db.assets.find((d) => d.name === name)!.id;
const fx = (g: Game, e: any, self: any = null) => run(g.c, [e], silent(self, 'test'));

describe('エンジンとデータの約束', () => {
  it('データの語彙は全部実装してある。知らない語彙があれば止まる', () => {
    expect(missingVocab(raw().vocab)).toEqual([]);
    const bad = raw();
    bad.vocab = { ...bad.vocab, effects: [...bad.vocab.effects, 'teleport'] };
    expect(() => loadDb(bad)).toThrow('teleport');
  });

  it('エンジンのコードに資産・称号の id を書かない', () => {
    const dir = new URL('../src/engine/', import.meta.url);
    const ids = [...db.assets.filter((a) => !a.engine_managed), ...db.lives].map((x) => x.id);
    for (const file of readdirSync(dir)) {
      const code = readFileSync(new URL(file, dir), 'utf-8');
      expect(ids.filter((id) => new RegExp(`['"\`]${id}['"\`]`).test(code)), file).toEqual([]);
    }
  });
});

describe('AI が作る 1 期分', () => {
  it('夢・時代・仕事・map ができる。取引所はその期に作った資産だけ', () => {
    const g = begin();
    expect(g.waiting).toBe(false);
    expect(g.s.dream).toMatchObject({ price: 3000 });
    expect(g.s.dream!.pieces.map((id) => g.db.asset.get(id)!.name)).toEqual(['看板のまかない', '港の顔なじみ', '食品衛生の資格']);
    expect(g.s.eras[0]).toBe('観光ブーム');
    expect(salary(g.c)).toBeCloseTo(260);
    expect(g.s.map.rows.length).toBe(10);
    expect(g.s.map.rows[0][0].type).toBe('market');
    expect(g.s.map.rows[5][0].type).toBe('market');
    // 20 代は夢のマスがない。出来事 10 本で、分かれ道が 2 か所。分かれたら、次の年にすぐ合流する
    expect(g.s.map.rows.flat().filter((n) => n.type === 'dream')).toHaveLength(0);
    expect(g.s.map.rows.flat().filter((n) => n.type === 'made')).toHaveLength(10);
    expect(g.s.map.rows.map((r) => r.length)).toEqual([1, 2, 1, 2, 1, 1, 1, 1, 1, 1]);
    g.chooseNode(0);
    expect(g.s.phase).toBe('market');
    expect(g.s.candidates.every((id) => g.db.asset.get(id)!.tags.includes('made'))).toBe(true);
    expect(g.s.candidates.length).toBe(3);
  });

  it('おかしな下書きは理由を返し、ゲームは変えない', () => {
    const g = Game.start(db, 1, { dream: '何か', world: '' });
    for (const bad of [null, {}, { events: [{}] }]) expect(g.addAct(bad)).toHaveProperty('error');
    expect(g.waiting).toBe(true);
  });

  it('幅の外の数は幅に寄せ、長すぎる文は切る', () => {
    const g = Game.start(db, 1, { dream: '何か', world: '' });
    const got = g.addAct({ ...ACT_SAMPLE, job: { ...ACT_SAMPLE.job, salary: 99999 }, era: { ...ACT_SAMPLE.era, name: 'あ'.repeat(40) } });
    expect(got).not.toHaveProperty('error');
    expect(salary(g.c)).toBeLessThan(2000);
    expect(g.s.eras[0].length).toBeLessThanOrEqual(15);
  });

  it('手に入れる夢なのに夢の資産がなければ、夢の名前で作る', () => {
    const g = Game.start(db, 1, { dream: '何か', world: '' });
    expect(g.addAct({ ...ACT_SAMPLE, assets: ACT_SAMPLE.assets.filter((t) => t.key !== 'dream') })).not.toHaveProperty('error');
    expect(g.s.dream).toMatchObject({ price: 3000 });
    expect(g.db.asset.get(g.s.dream!.asset!)!.name).toBe('港町の猫カフェ');
  });

  it('30 代からは、9 年目が夢のマス。出来事 10 本で、分かれ道が 3 か所', () => {
    const g = toAct2(begin());
    expect(g.s.map.rows[DREAM_ROW].map((n) => n.type)).toEqual(['dream']);
    expect(g.s.map.rows.flat().filter((n) => n.type === 'made')).toHaveLength(10);
    expect(g.s.map.rows.map((r) => r.length)).toEqual([1, 2, 1, 2, 1, 1, 2, 1, 1, 1]);
  });

  it('夢の event に「夢をかなえる」選択肢がなければ足す。値段は夢を決めたときの値段', () => {
    const g = toAct2(begin(), { ...ACT_SAMPLE, dream_event: { ...ACT_SAMPLE.dream_event, options: ACT_SAMPLE.dream_event.options.filter((o: any) => !o.effects.some((e: any) => e.gain === 'dream')) } });
    const ev = g.db.event.get(g.s.map.rows[DREAM_ROW][0].event!)!;
    const buy = ev.options!.find((o) => o.effects.some((e: any) => e.gain_asset?.asset === g.s.dream!.asset))!;
    expect(buy.effects.find((e) => 'cash' in e)!.cash).toBe(-3000);
  });

  it('AI の簡単な書き方（荒さ・好きなファクター）を、値動きの数に直す', () => {
    const g = begin(), d = (name: string) => g.db.assets.find((x) => x.name === name)!;
    expect(d('海運株').mtm!.x).toEqual({ keiki: 2 });
    expect(d('町の復興債').mtm!.x).toEqual({ inflation: 1, kinri: -1 });
    expect(d('町の復興債').mtm!.vol).toBeLessThan(d('海運株').mtm!.vol);
    expect(g.db.skills.find((k) => k.name === '猫に好かれる')).toBeDefined();
  });

  it('2 期目は、前の 10 年の選択と今の状況を AI に渡す', () => {
    const g = play(db, 5, omakase, (x) => {
      if (x.s.age === 30 && x.waiting) { const c = actContext(x.c); expect(c.act).toBe(2); expect(c.dream).not.toBeNull(); expect(c.story.length).toBeGreaterThan(0); expect(c.story.some((x) => x.result)).toBe(true); }
    });
    expect(g.s.ending).not.toBeNull();
  });

  it('作れなかった期は、静かな 10 年（取引所と休み）で進められる', () => {
    const g = begin();
    g.s.age = 30;
    g.s.map = { act: 1, rows: [] } as any;
    g.useQuiet();
    expect(g.waiting).toBe(false);
    expect(g.s.map.rows.flat().every((n) => n.type === 'market' || n.type === 'rest')).toBe(true);
  });
});

describe('夢', () => {
  /** 30 代の夢の event の前まで進める。pieces：かけらを先に持たせるか */
  const atDream = (pieces: boolean) => {
    const g = toAct2(begin());
    if (pieces) for (const id of g.s.dream!.pieces) createHolding(g.c, id, {});
    g.s.cash = 5000; g.s.age = 30 + DREAM_ROW; g.s.path = Array(DREAM_ROW).fill(0);
    g.chooseNode(0);
    return g;
  };
  const labels = (g: Game) => g.s.current!.options.map((i) => g.db.event.get(g.s.current!.eventId!)!.options![i].label);
  it('夢のかけらがそろうまで、夢をかなえる選択肢は出ない', () => {
    expect(labels(atDream(false))).not.toContain('借りて開店する');
  });
  it('かけらをそろえ、夢の event で夢を手に入れた年にかなう。点は 100 ＋ 残した年数', () => {
    const g = atDream(true);
    expect(labels(g)).toContain('借りて開店する');
    g.choose(g.s.current!.options[labels(g).indexOf('借りて開店する')]);
    if (g.s.phase === 'market') g.settle();
    expect(g.s.holdings.some((x) => x.id === g.s.dream!.asset)).toBe(true);
    expect(g.s.ending).toMatchObject({ reached: true, score: 100 + 60 - 38 });
  });
  it('30 代からは、かけらを piece1〜piece3 で名指しできる。選択肢が 1 つの出来事には「見送る」を足す', () => {
    const one = { key: 'x', name: '一本道', text: '文。', scene: 'town person @envelope', options: [{ label: '行く', text: '行った。', effects: [{ gain: 'piece2' }] }] };
    const g = toAct2(begin(), { ...ACT_SAMPLE, events: [one, ...ACT_SAMPLE.events] });
    const e = g.db.events.find((x) => x.name === '一本道')!;
    expect(e.options!.map((o) => o.label)).toEqual(['行く', '見送る']);
    expect(e.options![0].effects.some((x) => x.gain_asset?.asset === g.s.dream!.pieces[1])).toBe(true);
  });
  it('まだ持っていないかけらは、どの期にもかならず手に入る選択肢がある', () => {
    const g = toAct2(begin()), want = new Set(g.s.dream!.pieces);
    const offered = g.s.map.rows.flat().filter((n) => n.event).some((n) => g.db.event.get(n.event!)!.options!.some((o) => o.effects.some((e) => want.has(e.gain_asset?.asset ?? ''))));
    expect(offered).toBe(true);
  });

  it('スコア：かなえば 100 ＋ 残した年数、かなわなければ近づいた割合', () => {
    expect(scoreOf(true, 45, 1)).toBe(115);
    expect(scoreOf(false, 60, 0.724)).toBe(72);
    expect(scoreOf(false, 50, -0.01)).toBe(0);
    expect(scoreOf(false, 60, 1.2)).toBe(99);
  });
});

describe('通しで遊ぶ', () => {
  it('でたらめな下書きでも、夢・破産・60 歳のどれかで必ず終わり、数がおかしくならない', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = play(db, seed, POLICIES[seed % POLICIES.length], (x) => {
        if (![x.s.cash, x.s.stress, ...x.s.holdings.map((h) => h.value)].every(Number.isFinite)) throw new Error(`数がおかしい seed=${seed}`);
        if (x.s.phase === 'event') for (const i of x.s.current!.options) expect(x.chips(i).length).toBeGreaterThan(0);
      });
      const e = g.s.ending!;
      expect(e.reached && e.bankrupt).toBe(false);
      if (!e.reached && !e.bankrupt) expect(e.age).toBe(END_AGE);
    }
  });

  it('もとの db は変わらない', () => {
    const before = [db.assets.length, db.asset.size, db.events.length, db.skills.length];
    play(db, 7, omakase);
    expect([db.assets.length, db.asset.size, db.events.length, db.skills.length]).toEqual(before);
  });

  it('途中で保存して開き直しても続けられる', () => {
    const g = atMarket();
    g.buy(g.s.candidates[0], 100);
    const again = new Game(db, JSON.parse(JSON.stringify(g.s)));
    expect(again.db.assets.length).toBe(g.db.assets.length);
    expect(again.settle().cashAfter).toBeCloseTo(g.settle().cashAfter, 6);
  });

  it('キャピタルは、ファクターの分と個別の分に、残らず分かれる', () => {
    play(db, 3, omakase, (x) => {
      if (x.s.phase !== 'settlement') return;
      const rows = x.s.report!.rows, k = splitGains(rows);
      const sum = Object.values(k.factors).reduce((a, f) => a + f.net, 0) + k.own.net;
      expect(Math.abs(sum - rows.reduce((a, r) => a + r.diff, 0))).toBeLessThan(1);
    });
  });
});

describe('お金の rule', () => {
  it('決算の cash は、先に見えていた額のとおりになる', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = atMarket(seed);
      g.buy(g.s.candidates[0], 100);
      const expected = g.s.cash + pendingTotal(g.c);
      expect(g.settle().cashAfter).toBeCloseTo(expected, 6);
    }
  });

  it('数だけの金額には物価指数が掛かり、式の金額には掛からない', () => {
    const g = atMarket();
    g.s.price = 2;
    fx(g, { cash: 10 });
    expect(g.s.cash).toBe(420);
    fx(g, { cash: { mul: [10, 1] } });
    expect(g.s.cash).toBe(430);
  });

  it('破産は決算で cash < 0 のときだけ', () => {
    const g = atMarket();
    g.s.cash = -1e6;
    g.s.holdings = g.s.holdings.filter((h) => !g.db.asset.get(h.id)!.tags.includes('made') || g.db.asset.get(h.id)!.class !== 'tradable');
    expect(g.settle().bankrupt).toBe(true);
    g.nextYear();
    expect(g.s.phase).toBe('end');
    expect(g.s.ending!.score).toBe(0);
  });

  it('cash より多くは買えない。借りられるのは枠まで', () => {
    const g = atMarket();
    g.buy(g.s.candidates[0], 1e9);
    expect(g.s.cash).toBeCloseTo(0);
    g.borrow('card', 1e9);
    expect(loanBalance(g.c, 'card_loan')).toBeCloseTo(cardLimit(g.c));
    g.borrow('bank', 1e9);
    expect(loanBalance(g.c, 'bank_loan')).toBeCloseTo(bankLimit(g.c));
  });

  /** 決算だけをくり返し、その年に払った借金の返済（利子を除く）を返す */
  const payments = (g: Game, kind: string, years: number) => Array.from({ length: years }, () => {
    g.s.phase = 'market';
    const pay = pendingItems(g.c).filter((x) => x.label.startsWith(kind));
    g.settle();
    g.s.cash = 1e6;
    g.s.ending = null;
    return { total: pay.reduce((a, x) => a - x.amount, 0), back: pay.filter((x) => x.kind === 'repay').reduce((a, x) => a - x.amount, 0) };
  });
  it('銀行ローンは、次の年から 10 年、毎年同じ額を返して終わる', () => {
    const g = Game.start(db, 3, { dream: 'お金', world: '' });
    g.addAct(ACT_SAMPLE);
    g.chooseNode(0);
    g.borrow('bank', 100);
    const p = payments(g, '銀行ローン', 12);
    expect(p[0].total).toBe(0);
    expect(p.reduce((a, x) => a + x.back, 0)).toBeCloseTo(100);
    expect(p[10].back).toBeGreaterThan(0);
    expect(p[11].total).toBe(0);
    expect(loanBalance(g.c, 'bank_loan')).toBe(0);
  });
  it('カードローンは、毎年利子だけ払い、3 年後に一括で返す', () => {
    const g = Game.start(db, 3, { dream: 'お金', world: '' });
    g.addAct(ACT_SAMPLE);
    g.chooseNode(0);
    g.borrow('card', 60 * MONEY);
    g.borrow('card', 40 * MONEY); // 同じ年の分は 1 つにまとまる
    expect(g.s.holdings.filter((h) => h.id === 'card_loan')).toHaveLength(1);
    const p = payments(g, 'カードローン', 5);
    expect(p.map((x) => Math.round(x.back))).toEqual([0, 0, 0, 100 * MONEY, 0]);
    expect(loanBalance(g.c, 'card_loan')).toBe(0);
  });

  it('ロック中は売れないが、総資産には入る', () => {
    const g = atMarket();
    const h = createHolding(g.c, idOf(g, '海運株'), { value: 1000 });
    fx(g, { lock: { target: 'self', years: 2 } }, h);
    expect(g.sell(h.uid, 100)).toBe(false);
    expect(assetTotal(g.c)).toBeGreaterThanOrEqual(1000);
    g.s.age += 2;
    expect(g.sell(h.uid, 100)).toBe(true);
  });

  it('cash が足りない年は、流動資産を値動きの小さいものから売って払う', () => {
    const g = atMarket();
    const calm = createHolding(g.c, idOf(g, '町の復興債'), { value: 200 }), wild = createHolding(g.c, idOf(g, '海運株'), { value: 5000 });
    g.s.cash = -pendingTotal(g.c) - 1000;
    const r = g.settle();
    expect(r.bankrupt).toBe(false);
    expect(r.cashAfter).toBeCloseTo(0);
    expect(r.sold[0].name).toBe('町の復興債');
    expect(g.s.holdings).not.toContain(calm);
    expect(g.s.holdings).toContain(wild);
    expect(shortage(g.c).broke).toBe(0);
  });

  it('売り買いできるのは取引所の年だけ', () => {
    const g = begin();
    g.chooseNode(0);
    g.settle();
    g.nextYear();
    expect(g.trade).toBe(false);
    expect(() => g.buy(idOf(g, '海運株'), 100)).toThrow();
  });
});

describe('ファクター', () => {
  it('5% 刻みで ±15% に収まる（大暴落の年の景気を除く）', () => {
    for (let seed = 0; seed < 200; seed++) {
      const g = begin(seed);
      for (const v of Object.values(rollFactors(g.c).factors)) {
        expect(Math.abs(v)).toBeLessThanOrEqual(15);
        expect(Math.abs(v % 5)).toBe(0);
      }
    }
  });
});
