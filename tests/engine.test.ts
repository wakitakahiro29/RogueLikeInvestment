import { splitGains } from '../src/engine/gains.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACT_SAMPLE, SAMPLES } from '../src/ui/samples.ts';
import { actContext } from '../src/engine/act.ts';
import { DREAM_ROW } from '../src/engine/map.ts';
import { assetChips } from '../src/engine/outlook.ts';
import { Game } from '../src/engine/game.ts';
import { loadDb, missingVocab } from '../src/engine/data.ts';
import { raw, readDb } from '../src/sim/load.ts';
import { play } from '../src/sim/play.ts';
import { shopOf, shopPrice, wind } from '../src/engine/market.ts';
import { POLICIES } from '../src/sim/policies.ts';
import { assetTotal, bankLimit, cardLimit, liquidTotal, livingCost, loanBalance, pendingItems, pendingTotal, salary, shortage } from '../src/engine/derive.ts';
import { createHolding } from '../src/engine/holdings.ts';
import { run, silent } from '../src/engine/effects.ts';
import { describe as describeEffects } from '../src/engine/describe.ts';
import { drawTrial, startEvent } from '../src/engine/events.ts';
import { check } from '../src/engine/cond.ts';
import { money } from '../src/engine/expr.ts';
import { ACT_YEARS, END_AGE, GOAL, MONEY, scoreOf } from '../src/engine/rules.ts';
import { makeMap, milestoneAt } from '../src/engine/map.ts';
import { crashP, rollFactors } from '../src/engine/settlement.ts';
import { exposureTotal, factorOutlook, outlookNow } from '../src/engine/outlook.ts';

const db = readDb();
/** 20 歳で取引所にいるゲーム（内需の会社、cash 400）。就職の年を、テストのために取引所の年にする */
function atMarket(seed = 1) {
  const g = Game.start(db, seed);
  g.chooseNode(0);
  g.s.map.rows[0][0].type = 'market';
  while (g.s.phase === 'event') g.choose(g.s.current!.eventId === 'ms_job' ? 2 : g.s.current!.options.at(-1)!);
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
  it('どの player でも、1 億・破産・80 歳のどれかで必ず終わり、数がおかしくならない', () => {
    for (const p of POLICIES) for (let seed = 1; seed <= 25; seed++) {
      const g = play(db, seed, p, (x) => {
        const { s } = x;
        for (const v of [s.cash, s.stress, s.price, ...s.holdings.flatMap((h) => [h.value, h.net, h.bought])]) {
          if (!Number.isFinite(v)) throw new Error(`数がおかしい seed=${seed} age=${s.age}`);
        }
        if (s.stress < 0 || s.stress > 10 || s.holdings.some((h) => h.value < -1e-6)) throw new Error('範囲の外');
      });
      const e = g.s.ending!;
      expect(e.reached && e.bankrupt).toBe(false);
      expect(e.reached).toBe(g.s.report!.goalAfter >= GOAL && !e.bankrupt);
      if (!e.reached && !e.bankrupt) expect(e.age).toBe(END_AGE);
      expect(e.endingName).not.toBe('');
      expect(e.lifeName).not.toBe('');
      if (e.reached) expect(e.score).toBeGreaterThanOrEqual(100); else expect(e.score).toBeLessThan(100);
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
        expect(g.s.notes.at(-1)!.text.startsWith(e.options[i].text), e.id).toBe(true);
      }
    }
  });
});

describe('お金の rule', () => {
  it('決算の cash は、先に見えていた額のとおりになる', () => {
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
    g.s.cash = -40;
    g.s.holdings.find((h) => h.id === 'job')!.props.salary = 1000;
    expect(g.settle().bankrupt).toBe(false);
    const h = atMarket();
    h.s.cash = -1000;
    expect(h.settle().bankrupt).toBe(true);
    h.nextYear();
    expect(h.s.phase).toBe('end');
    expect(h.s.ending!.score).toBe(0);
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
    g.borrow('bank', 100);
    expect(g.s.cash + pendingTotal(g.c)).toBeGreaterThanOrEqual(before + 100 - 0.01); // 借りた分だけ、今年の不足が減る
    const p = payments(g, '銀行ローン', 12);
    expect(p[0].total).toBe(0);
    expect(p[2].total).toBeCloseTo(p[1].total); // 同じ期の間は金利が同じ
    expect(p.reduce((a, x) => a + x.back, 0)).toBeCloseTo(100);
    expect(p[10].back).toBeGreaterThan(0);
    expect(p[11].total).toBe(0);
    expect(loanBalance(g.c, 'bank_loan')).toBe(0);
  });
  it('カードローンは、毎年利子だけ払い、3 年後に一括で返す', () => {
    const g = atMarket();
    g.borrow('card', 60 * MONEY);
    g.borrow('card', 40 * MONEY); // 同じ年の分は 1 つにまとまる
    expect(g.s.holdings.filter((h) => h.id === 'card_loan')).toHaveLength(1);
    const p = payments(g, 'カードローン', 5);
    expect(p.map((x) => Math.round(x.back))).toEqual([0, 0, 0, 100 * MONEY, 0]);
    expect(p[1].total).toBeCloseTo(15 * MONEY);
    expect(p[3].total).toBeCloseTo(115 * MONEY);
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

  it('持ち家は売れず、生活費が 150（20 歳の物価）下がる', () => {
    const g = atMarket();
    const before = livingCost(g.c);
    const h = createHolding(g.c, 'home', { value: 3000, paid: 3000 });
    expect(before - livingCost(g.c)).toBeCloseTo(150 * MONEY);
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

  it('スコア：届けば 100 ＋ 残した年数、届かなければ近づいた割合', () => {
    expect(scoreOf(true, 45, 1)).toBe(115);
    expect(scoreOf(false, 60, 0.724)).toBe(72);
    expect(scoreOf(false, 50, -0.01)).toBe(0);
    expect(scoreOf(false, 60, 1.2)).toBe(99);
  });
  it('cash・流動・非流動を足して借金を引いた額が、1 億に届いた年にクリア', () => {
    const at = (value: number, cash: number, loan: number) => {
      const g = atMarket();
      g.s.holdings = g.s.holdings.filter((h) => h.id === 'job');
      createHolding(g.c, 'time_deposit', { value });
      if (loan) createHolding(g.c, 'bank_loan', { props: { balance: loan, years_left: 10 } });
      g.s.cash = cash;
      g.settle();
      return g;
    };
    expect(at(GOAL, 1000, 0).s.ending).toMatchObject({ reached: true, age: 20, score: 140 });
    expect(at(GOAL - 5000, 5500, 0).s.ending).toMatchObject({ reached: true });
    expect(at(GOAL - 1500, 500, 0).s.ending).toBeNull();
    expect(at(GOAL - 300, 1000, 1500).s.ending).toBeNull();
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

  it('大暴落は、バブルの最後の 3 年だけ。景気がふだんの下限より 15% 落ちる', () => {
    const at = Object.fromEntries(db.eras.map((e) => [e.id, e.phases.map((p) => crashP(Game.start(db, 1).c, p) > 0)]));
    expect(Object.entries(at).filter(([, x]) => x.some(Boolean))).toEqual([['バブル', [false, true]]]);
    const g = Game.start(db, 1);
    g.s.eras[0] = 'バブル';
    g.s.age = 27;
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

  it('バブルは最後の 3 年で偏りが反対になり、大暴落が起きやすくなる', () => {
    const g = Game.start(db, 1);
    g.s.eras[0] = 'バブル';
    const [early, p] = [outlookNow(g.c).keiki.mean, crashP(g.c)];
    g.s.age = 27;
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
        const t = l.age - 20, era = db.era.get(g.s.eras[Math.min(3, Math.floor(t / ACT_YEARS))])!;
        if (era.phases.filter((p) => p.from <= t % ACT_YEARS).at(-1)!.good) expect(bad.has(l.event), `${seed}/${l.age}/${l.event}`).toBe(false);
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
      for (let act = 1; act <= 4; act++) {
        const m = makeMap(db, seed, act);
        m.rows.forEach((row, i) => { if (milestoneAt(db, 20 + (act - 1) * ACT_YEARS + i)) expect(row.map((n) => n.type)).toEqual(['milestone']); });
        m.rows.slice(0, -1).forEach((row, i) => row.forEach((n) => {
          expect(n.next.length).toBeGreaterThan(0);
          for (const j of n.next) expect(m.rows[i + 1][j]).toBeDefined();
        }));
      }
    }
  });
});

describe('大きな出費', () => {
  it('決まった年にかならず通り、Map に先に見える', () => {
    for (let seed = 1; seed <= 30; seed++) {
      expect(makeMap(db, seed, 2).rows[1].map((n) => n.type)).toEqual(['trial']);
    }
  });
  it('着くと、その年の大きな出費が 1 つ起きる。額は持っているお金で増える', () => {
    const g = Game.start(db, 1);
    g.s.age = 31;
    const e = drawTrial(g.c);
    expect(e).toMatchObject({ pile: 'trial', age: 31 });
    const pay = (cash: number) => {
      const c = { ...g.c, s: { ...g.s, cash, holdings: [] } };
      const eff = db.event.get('tr_car')!.options![0].effects[0] as any;
      return money(c, eff.cash, null) / g.s.price;
    };
    expect(pay(0)).toBeCloseTo(-800);
    expect(pay(10000 * g.s.price)).toBeCloseTo(-2000);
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
    for (let seed = 1; !g; seed++) { const x = play(db, seed, POLICIES[2]); if (!x.s.ending!.reached && !x.s.ending!.bankrupt) g = play(db, seed, POLICIES[2], (y) => { if (y.s.phase === 'skill') ages.push(`${y.s.age}${db.skill.get(y.s.candidates[0])!.boss ? 'b' : ''}`); }); }
    expect(ages).toEqual(['25', '30b', '30', '40b', '40', '45', '50b', '55']);
  });
});

const average = (name: string, n = 100) => Array.from({ length: n }, (_, i) => play(db, i, POLICIES.find((p) => p.name === name)!).s.ending!.score).reduce((a, x) => a + x, 0) / n;
it('考えて遊ぶほど点が高い：適当 ＜ 預金だけ ＜ 持ち続ける ＜ おまかせ ＜ 時代を読む', () => {
  const list = ['適当', '預金だけ', 'インデックス', 'おまかせ', '時代を読む'].map((n) => average(n));
  expect(list).toEqual([...list].sort((a, b) => a - b));
}, 60000);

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
    expect(text).toContain('4,000');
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
    while (g.s.phase === 'event') { seen.push(g.s.current!.eventId); g.choose(g.s.current!.options[0]); }
    expect(seen).toContain('job_hunt');
    expect(g.s.holdings.some((h) => h.id === 'job')).toBe(true);
  });
  it('会員などは取引所の年にやめられる', () => {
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
  while (g.s.phase === 'event') g.choose(g.s.current!.options[0]);
  expect(g.s.phase).toBe('market');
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

it('スキルも限定の資産も使わないと、1 億に届くのが遅くなる', () => {
  const age = (name: string) => {
    const ends = Array.from({ length: 200 }, (_, i) => play(db, i, POLICIES.find((p) => p.name === name)!).s.ending!).filter((e) => e.reached);
    return ends.reduce((a, e) => a + e.age, 0) / ends.length;
  };
  expect(age('上級・どちらもなし')).toBeGreaterThan(age('時代を読む・上級') + 1);
}, 60000);

it('流動資産額はロック中を除き、総資産額はロック中も入れる', () => {
  const g = atMarket();
  const liquid = liquidTotal(g.c), total = assetTotal(g.c);
  createHolding(g.c, 'index_fund', { value: 100 });
  createHolding(g.c, 'private_fund', { value: 300 });
  expect(liquidTotal(g.c) - liquid).toBeCloseTo(100);
  expect(assetTotal(g.c) - total).toBeCloseTo(400);
});

describe('取引所', () => {
  it('売り買いできるのは取引所の年だけ。どの期も、はじめと中ごろに必ず通る', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const open = new Map<number, boolean>();
      play(db, seed, POLICIES.find((p) => p.name === 'おまかせ')!, (g) => {
        if (g.s.phase === 'market') { expect(g.trade).toBe(true); open.set(g.s.age, true); }
        if (g.s.phase !== 'map' || g.s.path.length) return;
        const all = g.s.map.rows.map((r, i) => (r.every((n) => n.type === 'market') ? i : -1)).filter((i) => i >= 0);
        expect(all.some((i) => i <= 1), `seed=${seed} 期${g.s.map.act}`).toBe(true);
        expect(all.length, `seed=${seed} 期${g.s.map.act}`).toBeGreaterThanOrEqual(2);
        expect(() => g.buy('index_fund', 100)).toThrow();
      });
      expect(open.size).toBeGreaterThan(2);
    }
  });

  it('cash が足りない年は、流動資産を値動きの小さいものから売って払う。ロック中のものは売らない', () => {
    const g = atMarket();
    g.s.holdings = g.s.holdings.filter((h) => h.id === 'job');
    const calm = createHolding(g.c, 'jgb10', { value: 200 }), wild = createHolding(g.c, 'growth', { value: 5000 }), shut = createHolding(g.c, 'private_fund', { value: 5000 });
    g.s.cash = -pendingTotal(g.c) - 1000;
    const r = g.settle();
    expect(r.bankrupt).toBe(false);
    expect(r.cashAfter).toBeCloseTo(0);
    expect(r.sold.map((x) => x.name)).toEqual([db.asset.get('jgb10')!.name, db.asset.get('growth')!.name]);
    expect(g.s.holdings).not.toContain(calm);
    expect(g.s.holdings).toContain(wild);
    expect(r.sold.reduce((a, x) => a + x.amount, 0)).toBeGreaterThan(900);
    expect(g.s.holdings).toContain(shut);
  });

  it('流動資産を全部売っても足りなければ破産する。ロック中の資産があっても助からない', () => {
    const g = atMarket();
    createHolding(g.c, 'index_fund', { value: 100 });
    createHolding(g.c, 'private_fund', { value: 1e6 });
    g.s.cash = -pendingTotal(g.c) - 2000;
    expect(shortage(g.c).broke).toBeGreaterThan(0);
    expect(g.settle().bankrupt).toBe(true);
  });

  it('おまかせは、向かい風を売り、追い風を買い、今年の払いと 1 年分の生活費を残す', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = atMarket(seed);
      g.s.cash = 5000;
      const bad = createHolding(g.c, 'growth', { value: 300 }), gust = wind(g.c, bad);
      g.applySuggestion();
      expect(g.s.holdings.includes(bad)).toBe(gust >= 0);
      expect(g.s.cash + pendingTotal(g.c)).toBeGreaterThan(0.9 * livingCost(g.c));
      for (const h of g.s.holdings) if (h.boughtThisYear > 0 && h !== bad) expect(wind(g.c, h)).toBe(1);
    }
  });

  it('選択肢のない出来事と選んだ結果は、まとめて決算に出る', () => {
    const g = Game.start(db, 1);
    g.chooseNode(0);
    const o = db.event.get('ms_job')!.options![2];
    g.choose(2);
    expect(g.s.phase).toBe('settlement');
    expect(g.s.report!.news[0]).toMatchObject({ choice: o.label });
    expect(g.s.notes).toEqual([]);
  });

  it('払えない選択肢には、破産のおそれが出る', () => {
    const g = Game.start(db, 1);
    g.chooseNode(0);
    const e = db.events.find((x) => x.options?.some((o) => o.effects.some((f: any) => typeof f.cash === 'number' && f.cash < 0)) && !x.source_asset)!;
    const i = e.options!.findIndex((o) => o.effects.some((f: any) => typeof f.cash === 'number' && f.cash < 0));
    g.s.current!.eventId = e.id;
    g.s.cash = 0;
    g.s.holdings = [];
    expect(g.danger(i)).toBe(true);
    g.s.cash = 1e6;
    expect(g.danger(i)).toBe(false);
  });
});

describe('先に見えるもの', () => {
  it('共働きの札に、配偶者の収入が出る', () => {
    const g = atMarket(), o = db.event.get('fu_spouse_style')!.options!;
    const income = (i: number) => describeEffects(g.c, o[i].effects ?? [], null).filter((x) => /^毎年 cash ＋/.test(x.text)).length;
    expect([income(0), income(1)]).toEqual([1, 0]);
  });
  it('取引所で先に見たファクターは、その年の決算と同じ', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = atMarket(seed), before = rollFactors(g.c).factors;
      g.settle();
      expect(g.s.report!.factors).toEqual(before);
    }
  });
});

describe('その場で作る中身', () => {
  const policy = POLICIES.find((p) => p.name === 'おまかせ')!;
  const stock = (market: any) => ({ things: [{ key: 'a', kind: 'stock', name: '株', text: '株。', market }, { key: 'b', kind: 'skill', name: '技', text: '技。', parts: [{ living: -25 }, { salary: 20 }, { stress: -2 }] }],
    events: [{ key: 'e', name: '題', text: '文', options: [{ label: '株', text: '文', effects: [{ gain: 'a' }] }, { label: '技', text: '文', effects: [{ gain: 'b' }] }] }] });

  it('でたらめな下書きでも、最後まで遊べて、もとの db は変わらない', () => {
    const before = [db.assets.length, db.asset.size, db.events.length, db.skills.length];
    let made = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const g = play(db, seed, policy, (x) => {
        if (![x.s.cash, x.s.stress, ...x.s.holdings.map((h) => h.value)].every(Number.isFinite)) throw new Error(`数がおかしい seed=${seed}`);
        if (x.s.phase === 'event') for (const i of x.s.current!.options) expect(x.chips(i).length).toBeGreaterThan(0);
      }, 2);
      made += g.s.log.filter((l) => l.event.startsWith('made_')).length;
    }
    expect(made).toBeGreaterThan(60);
    expect([db.assets.length, db.asset.size, db.events.length, db.skills.length]).toEqual(before);
  });

  it('お手本は、直すところが値段だけで、保存しても続けられる', () => {
    const g = Game.start(db, 1);
    for (const x of SAMPLES) {
      const got = g.addMade(x.draft, x.years);
      expect('error' in got ? [got.error] : got.fixes.filter((f) => !/値段|固定の値動き/.test(f))).toEqual([]);
    }
    const again = new Game(db, JSON.parse(JSON.stringify(g.s)));
    expect(again.s.queuedEvents.every((x) => again.db.event.has(x.event))).toBe(true);
    expect(again.db.assets.length).toBe(g.db.assets.length);
  });

  it('強すぎるものは、入口の値段か固定の値動きで合わせる。形がおかしければ理由を返す', () => {
    const g = Game.start(db, 1);
    g.addMade(stock({ x: { inflation: 3 }, fixed: 15, yield: 8 }));
    expect(g.db.assets.at(-1)!.mtm!.mu).toBeLessThan(0.05);
    expect(g.db.events.at(-1)!.options![1].effects.find((e) => 'cash' in e)!.cash).toBeLessThan(-300);
    for (const bad of [null, {}, { events: [{}] }, { events: [{ name: '題', text: '文', options: [{ label: 'a', text: 'b', effects: [{ gain: 'なし' }] }] }] }]) expect(g.addMade(bad)).toHaveProperty('error');
  });

  it('条件つきの効果も、運だめしも、手に入れる前に札で見える', () => {
    const g = Game.start(db, 1);
    g.addMade(SAMPLES[1].draft);
    const text = assetChips(g.c, g.db.assets.find((d) => d.name.startsWith('港町のゲスト'))!).map((x) => x.text).join('／');
    expect(text).toMatch(/去年の円安が 5%以上なら　毎年 cash/);
    expect(text).toMatch(/毎年 8% で/);
  });
});

describe('AI が中身を全部作る版', () => {
  const start = () => { const g = Game.start(db, 3, { dream: '港町で猫カフェ', world: '' }); expect(g.waiting).toBe(true); return g; };
  it('1 期分の下書きで、夢・時代・仕事・map ができる。取引所はその期に作った資産だけ', () => {
    const g = start(), got = g.addAct(ACT_SAMPLE);
    expect(got).not.toHaveProperty('error');
    expect(g.waiting).toBe(false);
    expect(g.s.dream).toMatchObject({ kind: 'asset', hold: 3, price: 3000 });
    expect(g.s.eras[0]).toBe('観光ブーム');
    expect(salary(g.c)).toBeCloseTo(260);
    expect(g.s.map.rows.length).toBe(10);
    expect(g.s.map.rows[0][0].type).toBe('market');
    expect(g.s.map.rows[5][0].type).toBe('market');
    expect(g.s.map.rows[DREAM_ROW].map((n) => n.type)).toEqual(['dream']);
    g.chooseNode(0);
    expect(g.s.phase).toBe('market');
    expect(g.s.candidates.every((id) => g.db.asset.get(id)!.tags.includes('made'))).toBe(true);
    expect(g.s.candidates.length).toBe(3);
  });
  it('夢の資産を手に入れ、決めた年数持てばクリア', () => {
    const g = start();
    g.addAct(ACT_SAMPLE);
    g.s.cash = 5000;
    g.s.age = 20 + DREAM_ROW;
    g.s.path = [0, 0, 0, 0, 0, 0, 0, 0];
    g.chooseNode(0);
    g.choose(g.s.current!.options[0]);
    expect(g.s.holdings.some((h) => h.id === g.s.dream!.asset)).toBe(true);
    expect(g.s.ending).toBeNull();
    const h = g.s.holdings.find((x) => x.id === g.s.dream!.asset)!;
    h.heldYears = 3;
    expect(actContext(g.c).dream).toMatchObject({ held: true, holdLeft: 0 });
  });
  it('お金の夢は、総資産が届けばクリア。点は 100 ＋ 残した年数', () => {
    const g = start();
    g.addAct({ ...ACT_SAMPLE, dream: { name: '大金持ち', text: 'お金がほしい。', kind: 'money', amount: 3000 }, things: ACT_SAMPLE.things.filter((t) => t.key !== 'dream') });
    expect(g.s.dream).toMatchObject({ kind: 'money', amount: 3000 });
    g.chooseNode(0);
    g.s.cash = 5000;
    g.settle();
    expect(g.s.ending).toMatchObject({ reached: true, score: 140 });
  });
  it('2 期目は、前の 10 年の選択と今の状況を AI に渡す', () => {
    const g = play(db, 5, POLICIES.find((p) => p.name === 'おまかせ')!, (x) => { if (x.s.age === 30 && x.waiting) { const c = actContext(x.c); expect(c.act).toBe(2); expect(c.dream).not.toBeNull(); expect(c.story.length).toBeGreaterThan(0); } }, 0, true);
    expect(g.s.ending).not.toBeNull();
  });
  it('でたらめな下書きでも、止まらずに 60 歳まで進む', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = play(db, seed, POLICIES[seed % POLICIES.length], undefined, 0, true), e = g.s.ending!;
      expect(e.reached && e.bankrupt).toBe(false);
      if (!e.reached && !e.bankrupt) expect(e.age).toBe(END_AGE);
    }
  });
});
