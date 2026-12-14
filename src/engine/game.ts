// ゲームの進行。画面も sim も、この class だけを使う。
// 状態（state）はただの JSON なので、保存して続きから遊べる。
import type { Chip, Ctx, CurrentEvent, Db, EventDef, State } from './types.ts';
import {
  ACT_YEARS, END_AGE, FOREVER, LOAN_YEARS, MANAGED, PENSION_AGE, REST_STRESS, AUTO_CHANCE_MAX, SKILL_AGES, SKILL_CHOICES, START_AGE, START_CASH,
} from './rules.ts';
import { shuffle, stream } from './rng.ts';
import { makeMap, milestoneAt } from './map.ts';
import { autoOrder, byUid, chooseOption, drawFromPile, drawTrial, possible, rested, rolls, startEvent } from './events.ts';
import { acquireSkill, addStress, run, silent } from './effects.ts';
import { createHolding, removeHolding } from './holdings.ts';
import { assetTotal, defOf, isLocked, isSalaried, workMode } from './derive.ts';
import { setting } from './stats.ts';
import { describe } from './describe.ts';
import { eventOf, MADE_EVERY } from './made.ts';
import * as market from './market.ts';
import { settle } from './settlement.ts';
import { makeEnding, watchTitles } from './titles.ts';

export const STATE_VERSION = 4;

export function newState(db: Db, seed: number): State {
  const r = stream(seed, 'eras');
  const s: State = {
    version: STATE_VERSION, seed, phase: 'map', age: START_AGE, cash: START_CASH, stress: 0, price: 1,
    eras: [...db.eras.filter((e) => e.first), ...shuffle(r, db.eras.filter((e) => !e.first))].slice(0, 4).map((e) => e.id), // 第 1 期は決まっている。同じ時代は 2 度来ない
    map: makeMap(db, seed, 1), path: [], lastFactors: null, thisFactors: null,
    nextUid: 1, rngCount: 0, holdings: [], skills: [], livingAdds: [], livingMults: [], flows: [], salaryMults: [], modifiers: [],
    later: [], repeats: [], queuedEvents: [], shifts: [], offers: [], skillOffers: [], flags: {}, counters: {}, seen: {}, seenAge: {}, log: [], ledger: [],
    current: null, queue: [], autoList: null, autoChanceCount: 0, candidates: [], bets: [], contests: [], lockedSells: 0,
    autoInvestTarget: null, pensionStart: null, pensionMult: 1, everTitles: [], assetTotalLast: 0, report: null, ending: null, history: [],
  };
  const c = { db, s };
  for (const d of db.assets) if (d.appear.source === 'start') createHolding(c, d.id);
  return s;
}

export class Game {
  readonly c: Ctx;
  constructor(db: Db, state: State) {
    this.c = { db, s: state };
    // 前の版の保存に、なくなった資産があれば、value を cash にして手放す
    for (const h of [...state.holdings]) if (!db.asset.has(h.id)) { state.cash += h.value; removeHolding(this.c, h); }
    // 年数のない前の版の借金は、借りたばかりと同じ年数にする
    for (const k of ['bank', 'card'] as const) for (const h of state.holdings) if (h.id === MANAGED[k]) h.props.years_left ??= LOAN_YEARS[k];
    state.candidates = state.candidates.filter((id) => db.asset.has(id) || db.skill.has(id));
    if (!db.asset.has(state.autoInvestTarget ?? '')) state.autoInvestTarget = null;
  }
  static start(db: Db, seed: number) { return new Game(db, newState(db, seed)); }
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

  /** この node の event は、その場で作る番か。作るなら山の名前を返す */
  madePile(col: number): string | null {
    const type = this.s.map.rows[this.row][col].type;
    return type in this.db.themes && ((this.s.roads ?? 0) + 1) % MADE_EVERY === 0 ? type : null;
  }

  /** made：その場で作った event（made.ts の readMade を通したもの）。なければ、いつも通り山から引く */
  chooseNode(col: number, made?: EventDef) {
    this.expect('map');
    if (!this.reachable().includes(col)) throw new Error('その node には進めない');
    const { s, c } = this;
    s.path[this.row] = col;
    const type = s.map.rows[this.row][col].type;
    const own = made && this.madePile(col) === made.pile ? made : null;

    this.startYear();
    if (type === 'milestone') {
      const e = milestoneAt(c.db, s.age)!;
      // 前の event で早く来ていた節目は、もう一度は出さない
      if (s.seen[e.id]) this.drawNode('life'); else this.enqueue(startEvent(c, e, null));
    } else if (type === 'trial') this.enqueue(startEvent(c, drawTrial(c), null));
    else if (type === 'rest') {
      const before = s.stress;
      addStress(c, REST_STRESS);
      const chips: Chip[] = before > s.stress ? [{ text: `ストレス −${before - s.stress}`, tone: 'good' }] : [];
      this.enqueue(notice('休み', '何もしない 1 年。ゆっくり休んだ。', chips));
    } else if (type !== 'rich') { // 富裕層の道は event がなく、Market の品ぞろえが変わる
      s.roads = (s.roads ?? 0) + 1;
      if (own) { (s.made ??= {})[own.id] = own; this.enqueue(startEvent(c, own, null)); } else this.drawNode(type);
    }
    this.advance();
  }
  private drawNode(pile: string) {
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
    const due = s.later.filter((x) => x.age <= s.age);
    s.later = s.later.filter((x) => x.age > s.age);
    for (const l of due) {
      const r = silent(byUid(c, l.uid), l.label);
      run(c, l.effects, r);
      const text = [l.text, ...r.texts].filter(Boolean).join(' ');
      if (text) this.enqueue(notice(l.label, text, r.chips));
    }
  }

  // ---------- event ----------
  /** 次に見せるものを決める。なければ Market へ */
  private advance() {
    const { s, c } = this;
    for (;;) {
      if (s.queue.length) { s.current = s.queue.shift()!; s.phase = 'event'; return; }
      const i = s.queuedEvents.findIndex((x) => x.age <= s.age);
      if (i >= 0) {
        const [x] = s.queuedEvents.splice(i, 1);
        const e = c.db.event.get(x.event)!;
        const self = e.source_asset ? byUid(c, x.uid) ?? s.holdings.find((h) => h.id === e.source_asset) ?? null : null;
        this.enqueue(startEvent(c, e, self));
        continue;
      }
      if (!s.autoList) { s.autoList = autoOrder(c); s.autoChanceCount = 0; }
      const next = s.autoList.shift();
      if (next) {
        const e = c.db.event.get(next.event)!;
        const self = byUid(c, next.uid);
        const counted = e.chance !== undefined && e.pile !== 'world'; // 世界の出来事は数の上限に入れない
        if (counted && s.autoChanceCount >= AUTO_CHANCE_MAX) continue;
        if (!possible(c, e, self) || !rolls(c, e, next.uid) || (e.chance !== undefined && !rested(c, e))) continue;
        if (counted) s.autoChanceCount++;
        this.enqueue(startEvent(c, e, self));
        continue;
      }
      break;
    }
    s.current = null;
    this.mature();
    if (this.offerPension() || this.offerSkills(false)) return;
    this.openMarket();
  }

  chips(option: number): Chip[] {
    const cur = this.s.current!;
    const list = describe(this.c, eventOf(this.c, cur.eventId!)!.options![option].effects, byUid(this.c, cur.uid));
    return list.length ? list : [{ text: '何も変わらない', tone: 'plain' }];
  }
  choose(option: number) {
    this.expect('event');
    const cur = this.s.current!;
    if (cur.stage !== 'choose' || !cur.options.includes(option)) throw new Error('その選択肢は選べない');
    chooseOption(this.c, cur, option);
  }
  next() {
    this.expect('event');
    if (this.s.current!.stage === 'choose') throw new Error('先に選ぶ');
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
    if (!this.offerSkills(false)) this.openMarket();
  }

  private offerSkills(boss: boolean): boolean {
    const { s, db } = this;
    if (!boss && !SKILL_AGES.includes(s.age)) return false;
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
    // boss スキルは決算のあと（次の期の map の前）、ふつうのスキルは Market の前
    if (this.db.skill.get(id ?? '')?.boss || s.autoList === null) s.phase = 'map';
    else this.openMarket();
  }

  // ---------- Market ----------
  /** 今年は富裕層マーケットか。特別なものだけが並び、ふつうの資産は買えない */
  get rich() { return this.s.map.rows[this.row][this.s.path[this.row]]?.type === 'rich'; }
  private openMarket() {
    this.s.candidates = this.rich ? [] : market.makeOffers(this.c);
    this.s.shop = this.rich ? market.makeShop(this.c) : [];
    this.s.phase = 'market';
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
    const { s, c } = this;
    s.candidates = [];
    s.autoList = null;
    const report = settle(c);
    watchTitles(c);
    s.phase = 'settlement';
    if (report.bankrupt) s.ending = makeEnding(c, false);
    else if (s.age >= END_AGE) s.ending = makeEnding(c, true);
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
      s.map = makeMap(this.db, s.seed, act);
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
