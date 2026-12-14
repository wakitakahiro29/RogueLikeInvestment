import { splitGains } from '../src/engine/gains.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Game } from '../src/engine/game.ts';
import { loadDb, missingVocab } from '../src/engine/data.ts';
import { raw, readDb } from '../src/sim/load.ts';
import { play } from '../src/sim/play.ts';
import { shopOf, shopPrice } from '../src/engine/market.ts';
import { POLICIES, randomPolicy } from '../src/sim/policies.ts';
import { makePrompt, MADE_EVERY, readMade } from '../src/engine/made.ts';
import { assetTotal, bankLimit, cardLimit, liquidTotal, livingCost, loanBalance, pendingItems, pendingTotal, salary } from '../src/engine/derive.ts';
import { createHolding } from '../src/engine/holdings.ts';
import { run, silent } from '../src/engine/effects.ts';
import { describe as describeEffects } from '../src/engine/describe.ts';
import { drawTrial, startEvent } from '../src/engine/events.ts';
import { check } from '../src/engine/cond.ts';
import { money } from '../src/engine/expr.ts';
import { yoyuBonus } from '../src/engine/rules.ts';
import { crashP, rollFactors } from '../src/engine/settlement.ts';
import { exposureTotal, factorOutlook, outlookNow } from '../src/engine/outlook.ts';

const db = readDb();
/** 20 歳の Market まで進めたゲーム（内需の会社、cash 400） */
function atMarket(seed = 1) {
  const g = Game.start(db, seed);
  g.chooseNode(0);
  while (g.s.phase === 'event') {
    if (g.s.current!.stage === 'choose') g.choose(g.s.current!.eventId === 'ms_job' ? 2 : g.s.current!.options.at(-1)!);
    else g.next();
  }
  expect(g.s.phase).toBe('market');
  g.s.cash = 400;
  return g;
}
const fx = (g: Game, e: any, self: any = null) => run(g.c, [e], silent(self, 'test'));

describe('エンジンとデータの約束', () => {
  it('データの語彙は全部実装してある。知らない語彙があれば止まる', () => {
    expect(missingVocab(raw().vocab)).toEqual([]);
    const bad = raw();
    bad.vocab = { ...bad.vocab, effects: [...bad.vocab.effects, 'teleport'] };
    expect(() => loadDb(bad)).toThrow('teleport');
  });

  it('エンジンのコードに event・資産・スキル・称号の id を書かない', () => {
    const dir = new URL('../src/engine/', import.meta.url);
    const ids = [...db.events, ...db.assets.filter((a) => !a.engine_managed), ...db.skills].map((x) => x.id);
    for (const file of readdirSync(dir)) {
      const code = readFileSync(new URL(file, dir), 'utf-8');
      expect(ids.filter((id) => new RegExp(`['"\`]${id}['"\`]`).test(code)), file).toEqual([]);
    }
  });
});

describe('通しで遊ぶ', () => {
  it('どの player でも、破産か 80 歳で必ず終わり、数がおかしくならない', () => {
    for (const p of POLICIES) for (let seed = 1; seed <= 25; seed++) {
      const g = play(db, seed, p, (x) => {
        const { s } = x;
        for (const v of [s.cash, s.stress, s.price, ...s.holdings.flatMap((h) => [h.value, h.net, h.bought])]) {
          if (!Number.isFinite(v)) throw new Error(`数がおかしい seed=${seed} age=${s.age}`);
        }
        if (s.stress < 0 || s.stress > 10 || s.holdings.some((h) => h.value < -1e-6)) throw new Error('範囲の外');
      });
      const e = g.s.ending!;
      expect(e.survived ? e.age : e.age < 80).toBe(e.survived ? 80 : true);
      expect(e.endingName).not.toBe('');
      expect(e.lifeName).not.toBe('');
      if (!e.survived) expect(e.score).toBe(e.age);
    }
  });

  it('同じ seed なら同じ人生。途中で保存して開き直しても同じ', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const a = play(db, seed, POLICIES[2]);
      expect(play(db, seed, POLICIES[2]).s).toEqual(a.s);
      const b = play(db, seed, POLICIES[2], (g) => { (g.c as any).s = JSON.parse(JSON.stringify(g.s)); });
      expect(b.s).toEqual(JSON.parse(JSON.stringify(a.s)));
    }
  });

  it('同じ seed なら、遊び方が違っても世界（時代とファクター）は同じ', () => {
    const years = (i: number) => {
      const out: Record<number, unknown> = {};
      play(db, 11, POLICIES[i], (g) => { if (g.s.report) out[g.s.report.age] = g.s.report.factors.enyasu; });
      return out;
    };
    const a = years(1), b = years(2);
    for (const age of Object.keys(a)) if (age in b) expect(a[+age]).toBe(b[+age]);
  });

  it('全部の event と選択肢が、エラーなく起きる', () => {
    for (const e of db.events) {
      for (let i = 0; i < Math.max(1, e.options?.length ?? 0); i++) {
        const g = atMarket();
        const self = e.source_asset ? g.s.holdings.find((h) => h.id === e.source_asset) ?? createHolding(g.c, e.source_asset, { value: 100 }) : null;
        g.s.phase = 'event';
        g.s.current = { eventId: e.id, title: '', text: '', uid: self?.uid ?? null, stage: 'choose', options: [i], why: '', texts: [], chips: [] };
        g.s.log.push({ age: 20, event: e.id, option: null });
        run(g.c, e.effects ?? [], silent(self, e.name));
        if (!e.options) continue;
        expect(g.chips(i).every((x) => x.text && !/undefined|NaN|\[object/.test(x.text)), `${e.id}/${i}`).toBe(true);
        g.choose(i);
        expect(g.s.current!.texts[0]).toBe(e.options[i].text);
      }
    }
  });
});

describe('お金の rule', () => {
  it('決算の cash は、Market で見えていた額のとおりになる', () => {
    for (let seed = 1; seed <= 30; seed++) {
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
    g.s.cash = -100;
    g.s.holdings.find((h) => h.id === 'job')!.props.salary = 1000;
    expect(g.settle().bankrupt).toBe(false);
    const h = atMarket();
    h.s.cash = -1000;
    expect(h.settle().bankrupt).toBe(true);
    h.nextYear();
    expect(h.s.phase).toBe('end');
    expect(h.s.ending!.score).toBe(20);
  });

  it('cash より多くは買えない。借りられるのは枠まで', () => {
    const g = atMarket();
    const id = g.s.candidates.find((x) => db.asset.get(x)!.class === 'tradable')!;
    g.buy(id, 1e9);
    expect(g.s.cash).toBeCloseTo(0);
    g.borrow('card', 1e9);
    expect(loanBalance(g.c, 'card_loan')).toBeCloseTo(cardLimit(g.c));
    g.borrow('bank', 1e9);
    expect(loanBalance(g.c, 'bank_loan')).toBeCloseTo(bankLimit(g.c));
  });

  it('銀行ローンの枠は、毎年の収入 1 年分', () => {
    const g = atMarket();
    const base = bankLimit(g.c);
    expect(base).toBeGreaterThanOrEqual(salary(g.c));
    createHolding(g.c, 'index_fund', { value: 10000 }); // 配当 1.5%
    expect(bankLimit(g.c) - base).toBeCloseTo(150);
  });

  it('ロック中の値動きは決算に出さず、解けた年にまとめて流動資産額に加える', () => {
    const g = atMarket();
    g.s.holdings = [];
    const h = createHolding(g.c, 'private_fund', { value: 1000, paid: 1000 });
    g.s.cash = 1e6;
    h.lockUntil = g.s.age + 2;
    const a = g.settle();
    expect([a.liquidBefore, a.liquidAfter, a.unlocked.length]).toEqual([0, 0, 0]);
    expect(a.rows.every((r) => r.locked)).toBe(true);
    g.s.phase = 'market';
    const b = g.settle();
    expect(b.liquidBefore).toBe(0);
    expect(b.unlocked).toHaveLength(1);
    expect(b.liquidAfter).toBeCloseTo(h.value);
    expect(b.unlocked[0].gain).toBeCloseTo(h.value - 1000);
  });

  /** 決算だけをくり返し、その年に払った借金の返済（利子を除く）を返す */
  const payments = (g: Game, kind: string, years: number) => Array.from({ length: years }, () => {
    g.s.phase = 'market';
    const pay = pendingItems(g.c).filter((x) => x.label.startsWith(kind));
    g.settle();
    g.s.cash = 1e6;
    return { total: pay.reduce((a, x) => a - x.amount, 0), back: pay.filter((x) => x.kind === 'repay').reduce((a, x) => a - x.amount, 0) };
  });
  it('銀行ローンは、次の年から 10 年、毎年同じ額を返して終わる', () => {
    const g = atMarket();
    const before = g.s.cash + pendingTotal(g.c);
    g.borrow('bank', 200);
    expect(g.s.cash + pendingTotal(g.c)).toBeGreaterThanOrEqual(before + 200 - 0.01); // 借りた分だけ、今年の不足が減る
    const p = payments(g, '銀行ローン', 12);
    expect(p[0].total).toBe(0);
    expect(p[2].total).toBeCloseTo(p[1].total); // 同じ期の間は金利が同じ
    expect(p.reduce((a, x) => a + x.back, 0)).toBeCloseTo(200);
    expect(p[10].back).toBeGreaterThan(0);
    expect(p[11].total).toBe(0);
    expect(loanBalance(g.c, 'bank_loan')).toBe(0);
  });
  it('カードローンは、毎年利子だけ払い、3 年後に一括で返す', () => {
    const g = atMarket();
    g.borrow('card', 60);
    g.borrow('card', 40); // 同じ年の分は 1 つにまとまる
    expect(g.s.holdings.filter((h) => h.id === 'card_loan')).toHaveLength(1);
    const p = payments(g, 'カードローン', 5);
    expect(p.map((x) => Math.round(x.back))).toEqual([0, 0, 0, 100, 0]);
    expect(p[1].total).toBeCloseTo(15);
    expect(p[3].total).toBeCloseTo(115);
    expect(loanBalance(g.c, 'card_loan')).toBe(0);
  });

  it('保険は、ロック中でも決まった割合で解約できる', () => {
    const g = atMarket();
    const h = createHolding(g.c, 'edu_insurance', { value: 200 }), cash = g.s.cash;
    expect(g.sell(h.uid, 200)).toBe(true);
    expect(g.s.cash - cash).toBeCloseTo(140);
  });

  it('キャピタルは、ファクターの分と個別の分に、残らず分かれる', () => {
    const g = play(db, 3, POLICIES.find((p) => p.name === '時代を読む')!, (x) => {
      if (x.s.phase !== 'settlement') return;
      const rows = x.s.report!.rows, k = splitGains(rows);
      const sum = Object.values(k.factors).reduce((a, f) => a + f.net, 0) + k.own.net;
      expect(Math.abs(sum - rows.reduce((a, r) => a + r.diff, 0))).toBeLessThan(1);
    });
    expect(g.s.phase).toBe('end');
  });

  it('ロック中は売れないが、資産額には入る', () => {
    const g = atMarket();
    const h = createHolding(g.c, 'index_fund', { value: 1000 });
    fx(g, { lock: { target: 'self', years: 2 } }, h);
    expect(g.sell(h.uid, 100)).toBe(false);
    expect(assetTotal(g.c)).toBeGreaterThanOrEqual(1000);
    g.s.age += 2;
    expect(g.sell(h.uid, 100)).toBe(true);
  });

  it('持ち家は売れず、生活費が 150 下がる', () => {
    const g = atMarket();
    const before = livingCost(g.c);
    const h = createHolding(g.c, 'home', { value: 3000, paid: 3000 });
    expect(before - livingCost(g.c)).toBeCloseTo(150);
    expect(g.sell(h.uid, 100)).toBe(false);
    g.settle();
    expect(g.s.holdings.find((x) => x.uid === h.uid)!.value).toBe(3000);
  });

  it('salary は去年のファクターと業界の倍率で決まり、65 歳で止まる', () => {
    const g = atMarket();
    const job = g.s.holdings.find((h) => h.id === 'job')!;
    job.props = { industry: 'it', rank: 1, salary: 300 };
    g.s.lastFactors = { keiki: 10, kinri: 0, enyasu: 0, inflation: 0 };
    expect(salary(g.c)).toBeCloseTo(360);
    g.s.age = 65;
    expect(salary(g.c)).toBe(0);
    g.s.flags.work_until = { value: 70, until: 999 };
    expect(salary(g.c)).toBeCloseTo(360);
  });

  it('余裕の点は、余裕の年数が 2 倍になるごとに約 +10', () => {
    expect(yoyuBonus(0)).toBe(0);
    expect(yoyuBonus(1)).toBe(10);
    expect(yoyuBonus(500)).toBeCloseTo(89.7, 1);
  });
});

describe('ファクター', () => {
  it('5% 刻みで ±15% に収まる（大暴落の年の景気を除く）', () => {
    for (let seed = 0; seed < 400; seed++) {
      const g = Game.start(db, seed);
      for (const v of Object.values(rollFactors(g.c).factors)) {
        expect(Math.abs(v)).toBeLessThanOrEqual(15);
        expect(Math.abs(v % 5)).toBe(0);
      }
    }
  });
});

describe('時代と世界の出来事', () => {
  it('1 つの人生に同じ時代は 2 度来ない', () => {
    for (let seed = 1; seed <= 100; seed++) expect(new Set(Game.start(db, seed).s.eras).size).toBe(4);
  });

  it('画面に出す平均は、実際に引いた値の平均と合う', () => {
    const g = Game.start(db, 1);
    g.s.eras[0] = 'デフレ';
    const sum = { keiki: 0, kinri: 0, enyasu: 0, inflation: 0 };
    let n = 0;
    for (let seed = 1; seed <= 6000; seed++) {
      g.s.seed = seed;
      const { factors, crash } = rollFactors(g.c);
      if (crash) continue;
      n++;
      for (const f of Object.keys(sum) as (keyof typeof sum)[]) sum[f] += factors[f];
    }
    const look = outlookNow(g.c);
    for (const f of Object.keys(sum) as (keyof typeof sum)[]) {
      expect(Math.abs(sum[f] / n - look[f].mean)).toBeLessThan(0.4);
    }
  });

  it('大暴落は、バブルの最後の 5 年だけ。景気がふだんの下限より 15% 落ちる', () => {
    const at = Object.fromEntries(db.eras.map((e) => [e.id, e.phases.map((p) => crashP(Game.start(db, 1).c, p) > 0)]));
    expect(Object.entries(at).filter(([, x]) => x.some(Boolean))).toEqual([['バブル', [false, true]]]);
    const g = Game.start(db, 1);
    g.s.eras[0] = 'バブル';
    g.s.age = 30;
    let seen = 0;
    for (let seed = 1; seed <= 100; seed++) {
      g.s.seed = seed;
      const { factors, crash } = rollFactors(g.c);
      if (crash) { seen++; expect(factors.keiki).toBeLessThanOrEqual(-15); expect(factors.keiki).toBeGreaterThanOrEqual(-30); }
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('第 1 期は、いつも同じ時代から始まり、時代は重ならない', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { eras } = Game.start(db, seed).s;
      expect(eras[0]).toBe('高度成長');
      expect(new Set(eras).size).toBe(4);
    }
  });

  it('バブルは最後の 5 年で偏りが反対になり、大暴落が起きやすくなる', () => {
    const g = Game.start(db, 1);
    g.s.eras[0] = 'バブル';
    const [early, p] = [outlookNow(g.c).keiki.mean, crashP(g.c)];
    g.s.age = 30;
    expect(early).toBeGreaterThan(0);
    expect(outlookNow(g.c).keiki.mean).toBeLessThan(0);
    expect(crashP(g.c)).toBeGreaterThan(p + 0.1);
  });

  it('factor_shift は決めた年数だけファクターを動かす', () => {
    const g = atMarket();
    const before = outlookNow(g.c).keiki.mean;
    fx(g, { factor_shift: { add: { keiki: -10 }, years: 2 } });
    expect(outlookNow(g.c).keiki.mean).toBeLessThan(before);
    g.s.age += 2;
    expect(outlookNow(g.c).keiki.mean).toBeCloseTo(before);
  });

  it('全部の資産をロックする効果は、売れる資産だけに効く', () => {
    const g = atMarket();
    const a = createHolding(g.c, 'index_fund', { value: 100 }), b = createHolding(g.c, 'gold', { value: 100 });
    fx(g, { lock: { target: { class: 'tradable' }, years: 2 } });
    expect([g.sell(a.uid, 10), g.sell(b.uid, 10)]).toEqual([false, false]);
    expect(g.s.holdings.find((h) => h.id === 'job')!.lockUntil).toBe(0);
  });

  it('売り買いに差はない。流動性の低い資産は、買うとロックされる', () => {
    const g = atMarket();
    g.s.candidates = ['rental', 'gold'];
    g.s.cash = 200;
    g.buy('gold', 100);
    const gold = g.s.holdings.find((x) => x.id === 'gold')!;
    expect(gold.value).toBeCloseTo(100);
    g.sell(gold.uid, 100);
    expect(g.s.cash).toBeCloseTo(200);
    g.buy('rental', 100);
    expect(g.sell(g.s.holdings.find((x) => x.id === 'rental')!.uid, 100)).toBe(false);
  });

  it('景気のよい段階では、悪い世界の出来事もリストラも起きず、バブルの前半は大暴落もない', () => {
    const bad = new Set(['w_lost', 'w_oil', 'w_credit', 'w_freeze', 'w_pandemic', 'w_quake', 'job_restructure', 'life_early_retire_offer']);
    for (let seed = 1; seed <= 60; seed++) {
      const g = play(db, seed, POLICIES.find((p) => p.name === '時代を読む')!);
      for (const l of g.s.log) {
        const t = l.age - 20, era = db.era.get(g.s.eras[Math.min(3, Math.floor(t / 15))])!;
        if (era.phases.filter((p) => p.from <= t % 15).at(-1)!.good) expect(bad.has(l.event), `${seed}/${l.age}/${l.event}`).toBe(false);
      }
    }
    const g = Game.start(db, 1);
    g.s.eras[0] = 'バブル';
    expect(crashP(g.c)).toBe(0);
  });

  it('資産一覧のエクスポージャーは、value × 倍率の合計', () => {
    const g = atMarket();
    createHolding(g.c, 'growth', { value: 100 });
    createHolding(g.c, 'inverse', { value: 50 });
    expect(exposureTotal(g.c).liquid.money).toMatchObject({ keiki: 150, kinri: -100 });
  });

  it('偏りは毎年かならず足される', () => {
    const zero = { keiki: 0, kinri: 0, enyasu: 0, inflation: 0 };
    const at = (kinri: number) => factorOutlook({ from: 0, name: '', bias: { ...zero, kinri }, crash: 0 }).kinri.mean;
    expect(at(5) - at(0)).toBeCloseTo(5);
  });
});

describe('map', () => {
  it('節目は必ず通り、行き止まりがない', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const g = Game.start(db, seed);
      for (const i of [0, 7, 14]) expect(g.s.map.rows[i].map((n) => n.type)).toEqual(['milestone']);
      g.s.map.rows.slice(0, -1).forEach((row, i) => row.forEach((n) => {
        expect(n.next.length).toBeGreaterThan(0);
        for (const j of n.next) expect(g.s.map.rows[i + 1][j]).toBeDefined();
      }));
    }
  });
});

describe('大きな出費', () => {
  it('決まった年にかならず通り、Map に先に見える', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = Game.start(db, seed);
      for (const i of [4, 11]) expect(g.s.map.rows[i].map((n) => n.type)).toEqual(['trial']);
    }
  });
  it('着くと、その年の大きな出費が 1 つ起きる。額は持っているお金で増える', () => {
    const g = Game.start(db, 1);
    g.s.age = 24;
    const e = drawTrial(g.c);
    expect(e).toMatchObject({ pile: 'trial', age: 24 });
    const pay = (cash: number) => {
      const c = { ...g.c, s: { ...g.s, cash, holdings: [] } };
      const eff = db.event.get('tr_car')!.options![0].effects[0] as any;
      return money(c, eff.cash, null) / g.s.price;
    };
    expect(pay(0)).toBeCloseTo(-500);
    expect(pay(10000 * g.s.price)).toBeCloseTo(-3000);
  });
});

describe('スキルの効果', () => {
  const withSkill = (id: string, f: (g: Game) => void) => { const g = atMarket(); g.s.skills.push(id); f(g); };
  it('節約家で生活費が 1 割下がる', () => withSkill('frugal', (g) => {
    const v = livingCost(g.c);
    g.s.skills = [];
    expect(v / livingCost(g.c)).toBeCloseTo(0.9);
  }));
  it('経済的自立は、配当が生活費の半分を超えると効く', () => withSkill('fi', (g) => {
    const before = livingCost(g.c);
    createHolding(g.c, 'high_div', { value: 10000 });
    expect(livingCost(g.c) / before).toBeCloseTo(0.85);
  }));
  it('出世頭は昇進の salary アップだけを 2 倍にする', () => withSkill('climber', (g) => {
    const job = g.s.holdings.find((h) => h.id === 'job')!;
    job.props.salary = 100;
    fx(g, { salary_pct: 10, src: 'promotion' });
    expect(job.props.salary).toBeCloseTo(120);
    fx(g, { salary_pct: 10 });
    expect(job.props.salary).toBeCloseTo(132);
  }));
  it('損切り上手はロック中の資産を半値で売れる', () => withSkill('stop_loss', (g) => {
    const h = createHolding(g.c, 'index_fund', { value: 100 });
    h.lockUntil = 99;
    g.s.cash = 0;
    g.sell(h.uid, 100);
    expect(g.s.cash).toBeCloseTo(50);
  }));
  it('健康オタクは 9 まで体を壊さない', () => withSkill('health_nut', (g) => {
    g.s.stress = 8;
    expect(check(g.c, { stress_at_least_threshold: 'health_break_threshold' }, null)).toBe(false);
    g.s.stress = 9;
    expect(check(g.c, { stress_at_least_threshold: 'health_break_threshold' }, null)).toBe(true);
  }));
  it('event でスキルをもらえる。2 度はもらわない', () => {
    const g = atMarket();
    fx(g, { gain_skill: 'grit' });
    fx(g, { gain_skill: 'grit' });
    expect(g.s.skills).toEqual(['grit']);
    g.s.stress = 7;
    expect(check(g.c, { stress_at_least_threshold: 'health_break_threshold' }, null)).toBe(false);
  });
  it('スキルは 25・30・40・45・55 歳、boss は期の終わりにもらう', () => {
    const ages: string[] = [];
    let g: Game | null = null;
    for (let seed = 1; !g; seed++) { const x = play(db, seed, POLICIES[2]); if (x.s.ending!.survived) g = play(db, seed, POLICIES[2], (y) => { if (y.s.phase === 'skill') ages.push(`${y.s.age}${db.skill.get(y.s.candidates[0])!.boss ? 'b' : ''}`); }); }
    expect(ages).toEqual(['25', '30', '35b', '40', '45', '50b', '55', '65b']);
  });
});

it('適当に遊ぶと、考えて遊ぶより早く破産する', () => {
  const years = (p: typeof randomPolicy) => Array.from({ length: 80 }, (_, i) => play(db, i, p).s.ending!.age).reduce((a, x) => a + x, 0) / 80;
  expect(years(randomPolicy) + 10).toBeLessThan(years(POLICIES[2]));
});

it('時代を読んで入れ替える方が、同じ資産を持ち続けるより生き残る', () => {
  const alive = (name: string) => Array.from({ length: 80 }, (_, i) => play(db, i, POLICIES.find((p) => p.name === name)!).s.ending!.survived).filter(Boolean).length;
  expect(alive('時代を読む')).toBeGreaterThan(alive('インデックス') * 2);
}, 30000);

describe('player に見せる', () => {
  const start = (id: string, set: (g: Game) => void) => {
    const g = atMarket();
    set(g);
    const e = db.event.get(id)!;
    return startEvent(g.c, e, e.source_asset ? g.s.holdings.find((h) => h.id === e.source_asset) ?? null : null);
  };
  it('起きた理由が、条件から文になる', () => {
    expect(start('str_impulse', (g) => { g.s.stress = 6; }).why).toContain('ストレスが 6 あるから');
    expect(start('hd_div_cut', (g) => { createHolding(g.c, 'high_div', { value: 100 }); g.s.lastFactors = { keiki: -10, kinri: 0, enyasu: 0, inflation: 0 }; }).why).toContain('去年の景気が −10%');
  });
  it('運の選択肢は、確率と結果が選ぶ前に見える', () => {
    const g = atMarket();
    const text = describeEffects(g.c, db.event.get('ch_ico')!.options![0].effects, null).map((x) => x.text).join('／');
    expect(text).toContain('6%');
    expect(text).toContain('94%');
    expect(text).toContain('10,000');
  });
  it('20 代前半や入社 3 年以内には昇進しない', () => {
    for (let seed = 1; seed <= 80; seed++) for (const l of play(db, seed, POLICIES[2]).s.log) {
      if (['job_promotion', 'life_promo_exam', 'era_hg_workaholic'].includes(l.event)) expect(l.age).toBeGreaterThanOrEqual(26);
    }
  });
  it('仕事を辞めても、次の年に仕事を探せる', () => {
    const g = atMarket();
    fx(g, { lose_asset: { asset: 'job' } });
    g.settle();
    g.nextYear();
    g.chooseNode(g.reachable()[0]);
    const seen: (string | null)[] = [];
    while (g.s.phase === 'event') { seen.push(g.s.current!.eventId); if (g.s.current!.stage === 'choose') g.choose(g.s.current!.options[0]); else g.next(); }
    expect(seen).toContain('job_hunt');
    expect(g.s.holdings.some((h) => h.id === 'job')).toBe(true);
  });
  it('会員などは Market の間にやめられる', () => {
    const g = atMarket();
    const gym = createHolding(g.c, 'gym'), job = g.s.holdings.find((h) => h.id === 'job')!;
    g.quit(gym.uid);
    g.quit(job.uid);
    expect(g.s.holdings.map((h) => h.id)).toContain('job');
    expect(g.s.holdings.map((h) => h.id)).not.toContain('gym');
  });
});

it('富裕層の道に進んだ年だけ、特別なものが値段の段ごとに並び、ふつうの資産は並ばない', () => {
  const g = atMarket();
  expect(g.s.shop).toEqual([]);
  expect(g.s.candidates.length).toBeGreaterThan(0);
  g.settle();
  g.s.cash = 1e5;
  g.nextYear();
  g.s.map.rows[g.row][0].type = 'rich';
  g.chooseNode(0);
  while (g.s.phase !== 'market') { if (g.s.phase === 'event' && g.s.current!.stage === 'choose') g.choose(g.s.current!.options[0]); else g.next(); }
  expect(g.s.candidates).toEqual([]);
  const list = g.s.shop!;
  expect(list.length).toBeGreaterThan(2);
  expect(new Set(list.map((id) => shopOf(g.c, id).tier)).size).toBe(list.length);
  const skill = db.skills.find((k) => k.shop)!.id, rare = db.assets.find((d) => d.shop && d.class === 'tradable')!.id;
  g.s.shop = [skill, rare];
  g.s.cash = shopPrice(g.c, skill) - 1;
  expect(g.buyShop(skill)).toBe(false);
  g.s.cash += 1;
  expect(g.buyShop(skill)).toBe(true);
  expect(g.s.cash).toBeCloseTo(0);
  expect(g.s.skills).toContain(skill);
  expect(g.s.shop).toEqual([rare]);
  g.s.cash = 10000;
  expect(g.buyShop(rare, 3000)).toBe(true); // 最低の額より多く買える
  expect(g.s.cash).toBeCloseTo(7000);
});

it('前の版の保存に、なくなった資産があっても続けられる', () => {
  const g = atMarket(), s = JSON.parse(JSON.stringify(g.s));
  s.holdings.push({ ...s.holdings[0], uid: 999, id: 'no_such_asset', value: 100 });
  s.candidates.push('no_such_asset');
  const next = new Game(db, s);
  expect(next.s.cash).toBeCloseTo(g.s.cash + 100);
  expect(next.s.candidates).not.toContain('no_such_asset');
  next.settle();
});

it('スキルと限定の資産の両方を使わないと、勝ちにくい', () => {
  const alive = (name: string) => Array.from({ length: 120 }, (_, i) => play(db, i, POLICIES.find((p) => p.name === name)!).s.ending!.survived).filter(Boolean).length;
  const both = alive('時代を読む・上級');
  expect(alive('上級・スキルなし')).toBeLessThan(both * 0.7);
  expect(alive('上級・限定の資産なし')).toBeLessThan(both * 0.7);
  expect(alive('上級・どちらもなし')).toBeLessThan(both * 0.5);
}, 60000);

it('流動資産額はロック中を除き、総資産額はロック中も入れる', () => {
  const g = atMarket();
  const liquid = liquidTotal(g.c), total = assetTotal(g.c);
  createHolding(g.c, 'index_fund', { value: 100 });
  createHolding(g.c, 'private_fund', { value: 300 });
  expect(liquidTotal(g.c) - liquid).toBeCloseTo(100);
  expect(assetTotal(g.c) - total).toBeCloseTo(400);
});

describe('その場で作る event', () => {
  const good = () => ({
    name: '町内会の当番', text: '今年は当番が回ってきた。', options: [
      { label: '引き受ける', effects: [{ stress: 1 }, { cash: 100 }], text: '謝礼が出た。' },
      { label: '代わってもらう', effects: [{ chance: { p: 0.5, then: [{ stress: -1 }], then_text: '快く代わってくれた。', else: [{ cash: -100 }], else_text: 'お礼が高くついた。' } }], text: '隣の家に頼んだ。' }],
  });
  /** その場で作る番の Map まで進める */
  const atTurn = (seed = 3) => {
    const g = Game.start(db, seed);
    for (let i = 0; i < 2000; i++) {
      if (g.s.phase === 'map') {
        const col = g.reachable().find((k) => g.madePile(k));
        if (col !== undefined) return { g, col, pile: g.madePile(col)! };
        g.chooseNode(g.reachable()[0]);
      } else if (g.s.phase === 'event') { if (g.s.current!.stage === 'choose') g.choose(g.s.current!.options[0]); else g.next(); }
      else if (g.s.phase === 'skill') g.chooseSkill(null);
      else if (g.s.phase === 'market') { g.s.cash += 5000; g.settle(); } else g.nextYear();
    }
    throw new Error('番が来ない');
  };
  const read = (change: (x: any) => void) => { const { g, pile } = atTurn(); const x = good(); change(x); return readMade(g.c, pile, x); };

  it('道の event を引いた回数の、3 回に 1 回だけ番が来る', () => {
    const { g } = atTurn();
    expect(g.s.roads).toBe(MADE_EVERY - 1);
    for (const roads of [0, 1, 2, 3, 4, 5]) {
      g.s.roads = roads;
      expect(g.reachable().some((k) => g.madePile(k))).toBe(roads % 3 === 2);
    }
  });
  it('作った event を選んで進み、保存して続けられる', () => {
    const { g, col, pile } = atTurn();
    const made = readMade(g.c, pile, good());
    if ('error' in made) throw new Error(made.error);
    g.chooseNode(col, made.event);
    while (g.s.current?.title !== '町内会の当番') g.next();
    const again = new Game(db, JSON.parse(JSON.stringify(g.s)));
    expect(again.chips(1).map((x) => x.text).join()).toContain('50% で');
    const { cash, price } = again.s;
    again.choose(0);
    expect(again.s.cash).toBeCloseTo(cash + 100 * price);
    expect(again.s.current!.texts).toEqual(['謝礼が出た。']);
    expect(again.s.roads).toBe(MADE_EVERY);
  });
  it('番でない node や、山の違う event は使わない', () => {
    const { g, col, pile } = atTurn();
    const made = readMade(g.c, pile, good()) as any;
    g.chooseNode(col, { ...made.event, pile: 'trial' });
    expect(g.s.made).toBeUndefined();
  });
  it('決まりに合わないものは、理由をつけて断る', () => {
    expect(read(() => {})).toHaveProperty('event');
    const bad: [(x: any) => void, string][] = [
      [(x) => { x.options.pop(); }, '2 つ'],
      [(x) => { x.options[0].effects = [{ stress: -1 }, { cash: 200 }]; }, '一方的'],
      [(x) => { x.options[0].effects = [{ gain_skill: 'x' }]; }, '使えない'],
      [(x) => { x.options[0].effects = [{ constructor: 1 }]; }, '使えない'],
      [(x) => { x.options[0].effects = [{ cash: '100' }]; }, '数でない'],
      [(x) => { x.options[0].effects = [{ cash: 300 }, { cash: 300 }, { stress: 1 }]; }, '重さ'],
      [(x) => { x.text = '3 万円もらえる。'; }, '金額'],
      [(x) => { x.text = 'あ'.repeat(200); }, '長い'],
      [(x) => { delete x.options[1].text; }, 'ない'],
    ];
    for (const [change, why] of bad) expect((read(change) as any).error).toContain(why);
    for (const x of [null, 'x', [], {}, { options: [null, null] }]) { const { g, pile } = atTurn(); expect(readMade(g.c, pile, x)).toHaveProperty('error'); }
  });
  it('大きすぎる数は、範囲の中に止める', () => {
    const r = read((x) => { x.options[1].effects = [{ cash: -9999 }, { stress: -2 }]; }) as any;
    expect(r.event.options[1].effects).toEqual([{ cash: -600 }, { stress: -2 }]);
  });
  it('頼む文に、今の人生の様子が入る', () => {
    const { g, pile } = atTurn();
    const text = makePrompt(g.c, pile);
    expect(text).toContain(`${g.s.age} 歳`);
    expect(text).toContain('高度成長');
    expect(text).not.toMatch(/undefined|NaN|\[object/);
    expect(makePrompt(g.c, pile)).toBe(text);
  });
});
