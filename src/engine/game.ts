// ゲームの進行。画面も sim も、この class だけを使う。
// 状態（state）はただの JSON なので、保存して続きから遊べる。
import type { Chip, Ctx, CurrentEvent, Db, State, Wish } from './types.ts';
import {
  ACT_YEARS, END_AGE, FOREVER, LOAN_YEARS, MANAGED, MONEY, PENSION_AGE, REST_STRESS, AUTO_GAP, SKILL_AGES, SKILL_CHOICES, START_AGE, START_CASH, TRADE_NODES,
} from './rules.ts';
import { shuffle, stream } from './rng.ts';
import { makeActMap, makeMap, milestoneAt } from './map.ts';
import { autoOrder, byUid, chooseOption, drawFromPile, drawTrial, possible, rested, rolls, startEvent } from './events.ts';
import { acquireSkill, addStress, run, silent, worstCash } from './effects.ts';
import { createHolding, removeHolding } from './holdings.ts';
import { actOf, assetTotal, defOf, isLocked, isSalaried, shortage, workMode } from './derive.ts';
import { check } from './cond.ts';
import { setting } from './stats.ts';
import { describe } from './describe.ts';
import { joinMade, readAct, readMade, withMade } from './made.ts';
import { aiMode, progress, reached } from './dream.ts';
import * as market from './market.ts';
import { settle } from './settlement.ts';
import { makeEnding, watchTitles } from './titles.ts';

export const STATE_VERSION = 8;

/** wish があれば、中身を全部 AI が作る版。map は、期の中身を足すまで空 */
export function newState(db: Db, seed: number, wish?: Wish): State {
  const r = stream(seed, 'eras');
  const s: State = {
    version: STATE_VERSION, seed, phase: 'map', age: START_AGE, cash: START_CASH * MONEY, stress: 0, price: MONEY,
    eras: [...db.eras.filter((e) => e.first), ...shuffle(r, db.eras.filter((e) => !e.first))].slice(0, 4).map((e) => e.id), // 第 1 期は決まっている。同じ時代は 2 度来ない
    map: wish ? { act: 1, rows: [] } : makeMap(db, seed, 1), path: [], lastFactors: null, thisFactors: null,
    nextUid: 1, rngCount: 0, holdings: [], skills: [], livingAdds: [], livingMults: [], flows: [], salaryMults: [], modifiers: [],
    later: [], repeats: [], queuedEvents: [], shifts: [], offers: [], skillOffers: [], flags: {}, counters: {}, seen: {}, seenAge: {}, log: [], ledger: [],
    current: null, queue: [], autoList: null, lastAuto: -99, notes: [], retries: 0, candidates: [], bets: [], contests: [], lockedSells: 0,
    autoInvestTarget: null, pensionStart: null, pensionMult: 1, everTitles: [], assetTotalLast: 0, report: null, ending: null, history: [],
  };
  if (wish) { s.wish = wish; return s; }
  const c = { db, s };
  for (const d of db.assets) if (d.appear.source === 'start') createHolding(c, d.id);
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
  static start(db: Db, seed: number, wish?: Wish) { return new Game(db, newState(db, seed, wish)); }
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

  /** AI が中身を作る版で、この期の中身をまだ足していない */
  get waiting() { return aiMode(this.c) && this.s.phase === 'map' && !this.s.map.rows.length; }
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
  /** AI が使えないとき、この期は、ふつうの中身で進める */
  useClassic() { this.s.map = makeMap(this.db, this.s.seed, actOf(this.s.age)); this.s.path = []; }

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
    } else if (type === 'milestone') {
      const e = milestoneAt(c.db, s.age)!;
      // 前の event で早く来ていた節目は、もう一度は出さない
      if (s.seen[e.id]) this.drawNode('life'); else this.enqueue(startEvent(c, e, null));
    } else if (type === 'trial') this.enqueue(startEvent(c, drawTrial(c), null));
    else if (type === 'rest') {
      const before = s.stress;
      addStress(c, REST_STRESS);
      const chips: Chip[] = before > s.stress ? [{ text: `ストレス −${before - s.stress}`, tone: 'good' }] : [];
      this.enqueue(notice('休み', '何もしない 1 年。ゆっくり休んだ。', chips));
    } else if (!TRADE_NODES.includes(type)) this.drawNode(type); // 取引所の道は event がなく、売り買いができる
    this.advance();
  }
  /** 下書きから作った中身を、この人生に足す。はじめの event は、years 年後から、山の event の代わりに出る */
  addMade(raw: unknown, years = 1): { error: string } | { fixes: string[] } {
    const got = readMade(this.c, raw);
    if ('error' in got) return got;
    this.s.made = joinMade(this.s.made, got.made);
    this.c.db = withMade(this.c.db, got.made);
    this.s.queuedEvents.push({ age: this.s.age + years, event: got.first, uid: null });
    return { fixes: got.fixes };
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
  private drawNode(pile: string) {
    if (this.drawMade()) return;
    const hit = drawFromPile(this.c, pile);
    if (hit) this.enqueue(startEvent(this.c, hit.event, hit.self));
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
    const { s, c } = this;
    for (;;) {
      const first = s.queue.shift();
      if (first) {
        if (first.stage === 'result') { this.note(first); continue; }
        s.current = first;
        s.phase = 'event';
        return;
      }
      const i = s.queuedEvents.findIndex((x) => x.age <= s.age && c.db.event.get(x.event)!.pile !== 'made'); // その場で作った event は、山から引くときに出す
      if (i >= 0) {
        const [x] = s.queuedEvents.splice(i, 1);
        const e = c.db.event.get(x.event)!;
        const self = e.source_asset ? byUid(c, x.uid) ?? s.holdings.find((h) => h.id === e.source_asset) ?? null : null;
        this.enqueue(startEvent(c, e, self));
        continue;
      }
      if (aiMode(c) && this.drawMade()) continue; // 前の選択の続きは、来た年に出す
      s.autoList ??= aiMode(c) ? [] : autoOrder(c);
      const next = s.autoList.shift();
      if (next) {
        const e = c.db.event.get(next.event)!;
        const self = byUid(c, next.uid);
        const counted = e.chance !== undefined && e.pile !== 'world'; // 世界の出来事は数の上限に入れない
        if (counted && (this.trade || s.age - s.lastAuto < AUTO_GAP)) continue;
        if (!possible(c, e, self) || !rolls(c, e, next.uid) || (e.chance !== undefined && !rested(c, e))) continue;
        if (counted) s.lastAuto = s.age;
        this.enqueue(startEvent(c, e, self));
        continue;
      }
      break;
    }
    s.current = null;
    this.mature();
    if (this.offerPension() || this.offerSkills(false)) return;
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

  // ---------- 年金・スキル ----------
  private offerPension(): boolean {
    const { s } = this;
    if (s.age < PENSION_AGE || s.pensionStart !== null) return false;
    if (!this.pensionOption()) { s.pensionStart = PENSION_AGE; return false; }
    s.phase = 'pension';
    return true;
  }
  pensionOption() { return setting<{ start_age: number; mult: number }>(this.c, 'pension_option'); }
  choosePension(late: boolean) {
    this.expect('pension');
    const o = this.pensionOption()!;
    this.s.pensionStart = late ? o.start_age : PENSION_AGE;
    this.s.pensionMult = late ? o.mult : 1;
    if (!this.offerSkills(false)) this.close();
  }

  private offerSkills(boss: boolean): boolean {
    const { s, db } = this;
    if (aiMode(this.c) || (!boss && !SKILL_AGES.includes(s.age))) return false;
    const pool = db.skills.filter((k) => k.boss === boss && !k.source && !s.skills.includes(k.id)).map((k) => k.id);
    const forced = boss ? [] : [...new Set(s.skillOffers)].filter((id) => pool.includes(id));
    const rest = shuffle(stream(s.seed, 'skill', s.age, String(boss)), pool.filter((id) => !forced.includes(id)));
    s.candidates = [...forced, ...rest].slice(0, SKILL_CHOICES);
    if (!s.candidates.length) return false;
    if (!boss) s.skillOffers = [];
    s.phase = 'skill';
    return true;
  }
  chooseSkill(id: string | null) {
    this.expect('skill');
    const { s, c } = this;
    if (id !== null) {
      if (!s.candidates.includes(id)) throw new Error('候補にないスキル');
      acquireSkill(c, id);
    }
    s.candidates = [];
    // boss スキルは決算のあと（次の期の map の前）、ふつうのスキルは決算の前
    if (this.db.skill.get(id ?? '')?.boss || s.autoList === null) s.phase = 'map';
    else this.close();
  }

  // ---------- 取引所 ----------
  private get node() { return this.s.map.rows[this.row][this.s.path[this.row]]?.type; }
  /** 今年は取引所に入れるか */
  get trade() { return TRADE_NODES.includes(this.node); }
  /** 今年は富裕層マーケットか。特別なものだけが並び、ふつうの資産は買えない */
  get rich() { return this.node === 'rich'; }
  private openMarket() {
    this.s.candidates = this.rich ? [] : market.makeOffers(this.c);
    this.s.shop = this.rich ? market.makeShop(this.c) : [];
    if (!this.rich) this.s.offers = [];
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
  /** 富裕層マーケットに並んでいるものを買う */
  buyShop(id: string, amount = 0) {
    this.expect('market');
    if (!market.payShop(this.c, id, amount)) return false;
    if (this.db.skill.has(id)) acquireSkill(this.c, id);
    return true;
  }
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
    s.autoList = null;
    const report = settle(c);
    watchTitles(c);
    s.phase = 'settlement';
    if (s.dream) s.best = Math.max(s.best ?? 0, progress(c, report.goalAfter));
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
      s.map = aiMode(c) ? { act, rows: [] } : makeMap(this.db, s.seed, act);
      s.path = [];
      this.offerSkills(true);
    }
  }
  get assetTotal() { return assetTotal(this.c); }

  private expect(phase: State['phase']) {
    if (this.s.phase !== phase) throw new Error(`今は ${this.s.phase} の画面で、${phase} の操作はできない`);
  }
}
const notice = (title: string, text: string, chips: Chip[]): CurrentEvent =>
  ({ eventId: null, title, text, why: '', uid: null, stage: 'result', options: [], texts: [], chips });
