// ゲームの進行。画面も sim も、この class だけを使う。
// 状態（state）はただの JSON なので、保存して続きから遊べる。
import type { Chip, Ctx, CurrentEvent, Db, State, Wish } from './types.ts';
import { ACT_YEARS, END_AGE, FOREVER, LOAN_YEARS, MANAGED, MONEY, REST_STRESS, START_AGE, START_CASH } from './rules.ts';
import { shuffle, stream } from './rng.ts';
import { makeActMap, quietMap } from './map.ts';
import { byUid, chooseOption, possible, startEvent } from './events.ts';
import { addStress, run, silent, worstCash } from './effects.ts';
import { createHolding, removeHolding } from './holdings.ts';
import { actOf, assetTotal, defOf, isLocked, isSalaried, shortage, workMode } from './derive.ts';
import { check } from './cond.ts';
import { describe } from './describe.ts';
import { joinMade, readAct, withMade } from './made.ts';
import { progress, reached } from './dream.ts';
import * as market from './market.ts';
import { settle } from './settlement.ts';
import { makeEnding, watchTitles } from './titles.ts';

export const STATE_VERSION = 10;

/** プレイヤーが書いた夢と世界から始める。map は、期の中身（AI の下書き）を足すまで空 */
export function newState(db: Db, seed: number, wish: Wish): State {
  const r = stream(seed, 'eras');
  const s: State = {
    version: STATE_VERSION, seed, phase: 'map', age: START_AGE, cash: START_CASH * MONEY, stress: 0, price: MONEY,
    // 時代は期ごとに AI が作って置きかえる。これは AI が使えなかった期のための予備
    eras: [...db.eras.filter((e) => e.first), ...shuffle(r, db.eras.filter((e) => !e.first))].slice(0, 4).map((e) => e.id),
    map: { act: 1, rows: [] }, path: [], lastFactors: null, thisFactors: null,
    nextUid: 1, rngCount: 0, holdings: [], skills: [], livingAdds: [], livingMults: [], flows: [], salaryMults: [], modifiers: [],
    later: [], repeats: [], queuedEvents: [], shifts: [], offers: [], skillOffers: [], flags: {}, counters: {}, seen: {}, seenAge: {}, log: [], ledger: [],
    current: null, queue: [], notes: [], retries: 0, candidates: [], bets: [], contests: [], lockedSells: 0,
    autoInvestTarget: null, pensionStart: null, pensionMult: 1, everTitles: [], assetTotalLast: 0, report: null, ending: null, history: [], wish,
  };
  return s;
}

export class Game {
  readonly c: Ctx;
  constructor(base: Db, state: State) {
    const db = withMade(base, state.made);
    this.c = { db, s: state };
    // 前の版の保存に、なくなった資産があれば、value を cash にして手放す
    for (const h of [...state.holdings]) if (!db.asset.has(h.id)) { state.cash += h.value; removeHolding(this.c, h); }
    // 年数のない前の版の借金は、借りたばかりと同じ年数にする
    for (const k of ['bank', 'card'] as const) for (const h of state.holdings) if (h.id === MANAGED[k]) h.props.years_left ??= LOAN_YEARS[k];
    state.candidates = state.candidates.filter((id) => db.asset.has(id) || db.skill.has(id));
    if (!db.asset.has(state.autoInvestTarget ?? '')) state.autoInvestTarget = null;
  }
  static start(db: Db, seed: number, wish: Wish) { return new Game(db, newState(db, seed, wish)); }
  get s(): State { return this.c.s; }
  get db(): Db { return this.c.db; }

  // ---------- Map ----------
  get row() { return (this.s.age - START_AGE) % ACT_YEARS; }
  /** 今年選べる node（列の番号） */
  reachable(): number[] {
    const nodes = this.s.map.rows[this.row];
    if (this.row === 0) return nodes.map((_, i) => i);
    return this.s.map.rows[this.row - 1][this.s.path[this.row - 1]].next;
  }

  /** この期の中身を、まだ足していない（画面は AI に頼む） */
  get waiting() { return this.s.phase === 'map' && !this.s.map.rows.length; }
  /** 期の 10 年分の下書きを足し、map を作る。読めなければ理由を返す */
  addAct(raw: unknown): { error: string } | { fixes: string[] } {
    const { s, c } = this;
    const got = readAct(c, raw);
    if ('error' in got) return got;
    s.made = joinMade(s.made, got.made);
    c.db = withMade(c.db, got.made);
    if (got.dream) s.dream = got.dream;
    if (got.job) createHolding(c, got.job);
    const act = actOf(s.age);
    s.eras[act - 1] = got.era;
    s.map = makeActMap(act, got.road, s.dream && !reached(c) ? got.dreamEvent : null);
    s.path = [];
    return { fixes: got.fixes };
  }
  /** AI が使えないとき、この期は取引所と休みだけで静かに過ごす */
  useQuiet() { this.s.map = quietMap(actOf(this.s.age)); this.s.path = []; }

  chooseNode(col: number) {
    this.expect('map');
    if (!this.reachable().includes(col)) throw new Error('その node には進めない');
    const { s, c } = this;
    s.path[this.row] = col;
    const node = s.map.rows[this.row][col], type = node.type;

    this.startYear();
    if (node.event) {
      const e = c.db.event.get(node.event)!, self = e.source_asset ? s.holdings.find((h) => h.id === e.source_asset) ?? null : null;
      if (possible(c, e, self)) this.enqueue(startEvent(c, e, self));
      else this.enqueue(notice(e.name, `${e.source_asset ? `「${c.db.asset.get(e.source_asset)!.name}」がないので、` : ''}今年は、何も起きなかった。`, []));
    } else if (type === 'rest') {
      const before = s.stress;
      addStress(c, REST_STRESS);
      const chips: Chip[] = before > s.stress ? [{ text: `ストレス −${before - s.stress}`, tone: 'good' }] : [];
      this.enqueue(notice('休み', '何もしない 1 年。ゆっくり休んだ。', chips));
    } // 取引所の道は event がなく、売り買いができる
    this.advance();
  }
  /** 出る番が来た、その場で作った event。相手の資産やスキルをもう持っていなければ、出さずに捨てる */
  private drawMade(): boolean {
    const { s, c } = this;
    for (;;) {
      const i = s.queuedEvents.findIndex((x) => x.age <= s.age && c.db.event.get(x.event)!.pile === 'made');
      if (i < 0) return false;
      const e = c.db.event.get(s.queuedEvents.splice(i, 1)[0].event)!;
      const self = s.holdings.find((h) => h.id === e.source_asset) ?? null;
      if (!possible(c, e, self)) continue;
      this.enqueue(startEvent(c, e, self));
      return true;
    }
  }
  /** 1 年の中で、このあと見せる event の列に足す */
  private enqueue(e: CurrentEvent) { this.s.queue.push(e); }

  /** 年のはじめ：くり返しの効果、予約した効果 */
  private startYear() {
    const { s, c } = this;
    s.repeats = s.repeats.filter((x) => s.age < x.until);
    for (const r of s.repeats) run(c, r.effects, silent(byUid(c, r.uid), r.label));
    for (const h of [...s.holdings]) (defOf(c, h).luck ?? []).forEach((x, i) => {
      if (stream(s.seed, 'luck', s.age, h.uid, i)() >= x.p || !check(c, x.when, h)) return;
      const r = silent(h, defOf(c, h).name);
      run(c, x.effects, r);
      this.enqueue(notice(r.label, x.text, r.chips));
    });
    const due = s.later.filter((x) => x.age <= s.age);
    s.later = s.later.filter((x) => x.age > s.age);
    for (const l of due) {
      const r = silent(byUid(c, l.uid), l.label);
      run(c, l.effects, r);
      const text = [l.text, ...r.texts].filter(Boolean).join('');
      if (text) this.enqueue(notice(l.label, text, r.chips));
    }
  }

  // ---------- event ----------
  /** 次に選んでもらう event を決める。選択肢のないものは、今年の出来事にまとめる。なければ取引所か決算へ */
  private advance() {
    const { s } = this;
    for (;;) {
      const first = s.queue.shift();
      if (first) {
        if (first.stage === 'result') { this.note(first); continue; }
        s.current = first;
        s.phase = 'event';
        return;
      }
      if (this.drawMade()) continue; // 前の選択の続きは、来た年に出す
      break;
    }
    s.current = null;
    this.mature();
    this.close();
  }
  private note(e: CurrentEvent, choice?: string) {
    this.s.notes.push({ title: e.title, text: e.texts.length ? `${choice ? '' : e.text}${e.texts.join('')}` : e.text, why: e.why, chips: e.chips, choice });
  }
  /** 年の終わり：取引所の年なら売り買いへ。ほかの年は、そのまま決算へ */
  private close() {
    if (this.trade) this.openMarket(); else this.finish();
  }

  chips(option: number): Chip[] {
    const cur = this.s.current!;
    const list = describe(this.c, this.db.event.get(cur.eventId!)!.options![option].effects, byUid(this.c, cur.uid));
    return list.length ? list : [{ text: '何も変わらない', tone: 'plain' }];
  }
  /** これを選ぶと、今年の決算で破産しかねないか（運しだいのものは、外れたときで見る） */
  danger(option: number): boolean {
    const cur = this.s.current!;
    const worst = worstCash(this.c, this.db.event.get(cur.eventId!)!.options![option].effects, byUid(this.c, cur.uid));
    return worst < 0 && shortage(this.c, worst).broke > 0;
  }
  choose(option: number) {
    this.expect('event');
    const cur = this.s.current!;
    if (cur.stage !== 'choose' || !cur.options.includes(option)) throw new Error('その選択肢は選べない');
    chooseOption(this.c, cur, option);
    this.note(cur, this.db.event.get(cur.eventId!)!.options![option].label);
    this.advance();
  }

  /** 満期 */
  private mature() {
    for (const h of [...this.s.holdings]) {
      const d = defOf(this.c, h);
      if (d.maturity_years && d.on_maturity && h.heldYears >= d.maturity_years && !isLocked(this.c, h)) {
        run(this.c, d.on_maturity, silent(h, `${d.name}の満期`));
      }
    }
  }

  // ---------- 取引所 ----------
  private get node() { return this.s.map.rows[this.row][this.s.path[this.row]]?.type; }
  /** 今年は取引所に入れるか */
  get trade() { return this.node === 'market'; }
  private openMarket() {
    this.s.candidates = market.makeOffers(this.c);
    this.s.offers = [];
    this.s.phase = 'market';
  }
  /** おまかせで入れ替える */
  suggest() { return market.suggest(this.c); }
  applySuggestion() {
    this.expect('market');
    const x = this.suggest();
    for (const h of x.sell) market.sell(this.c, h.uid, h.value);
    for (const b of x.buy) market.buy(this.c, b.id, b.amount);
  }
  autoInvestChoices() { return market.autoInvestChoices(this.c); }
  setAutoInvest(id: string | null) {
    this.expect('market');
    if (id === null) this.s.flags.auto_invest_paused = { value: true, until: FOREVER };
    else { delete this.s.flags.auto_invest_paused; this.s.autoInvestTarget = id; }
  }
  buy(id: string, amount: number) { this.expect('market'); return market.buy(this.c, id, amount); }
  sell(uid: number, amount: number) { this.expect('market'); return market.sell(this.c, uid, amount); }
  /** 会員や暮らし方を、自分からやめる */
  quit(uid: number) {
    this.expect('market');
    const h = byUid(this.c, uid);
    if (h && defOf(this.c, h).quit) removeHolding(this.c, h);
  }
  borrow(kind: market.LoanKind, amount: number) { this.expect('market'); return market.borrow(this.c, kind, amount); }

  // ---------- 決算 ----------
  settle() {
    this.expect('market');
    return this.finish();
  }
  private finish() {
    const { s, c } = this;
    s.candidates = [];
    const report = settle(c);
    watchTitles(c);
    s.phase = 'settlement';
    s.best = Math.max(s.best ?? 0, progress(c, report.goalAfter));
    if (report.bankrupt || reached(c, report.goalAfter) || s.age >= END_AGE) s.ending = makeEnding(c);
    return report;
  }
  nextYear() {
    this.expect('settlement');
    const { s, c } = this;
    if (s.ending) { s.phase = 'end'; return; }
    s.phase = 'map';
    // salary の出なくなった仕事は手放す
    if (!workMode(c).works) for (const h of [...s.holdings]) if (isSalaried(defOf(c, h))) removeHolding(c, h);
    if (this.row === 0) {
      const act = (s.age - START_AGE) / ACT_YEARS + 1;
      s.map = { act, rows: [] }; // 次の 10 年は、画面が AI に頼んでから足す
      s.path = [];
    }
  }
  get assetTotal() { return assetTotal(this.c); }

  private expect(phase: State['phase']) {
    if (this.s.phase !== phase) throw new Error(`今は ${this.s.phase} の画面で、${phase} の操作はできない`);
  }
}
const notice = (title: string, text: string, chips: Chip[]): CurrentEvent =>
  ({ eventId: null, title, text, why: '', uid: null, stage: 'result', options: [], texts: [], chips });
