import json, os, sys, collections
import dsl
import happy
import ev_milestone, ev_life, ev_era, ev_asset, ev_chance, ev_world, ev_rare, ev_trial  # noqa: 中で dsl.EVENTS に積む
from assets import ASSETS, PROP_LABELS, PROP_MONEY, PROP_VALUES
from eras import ERAS as ERA_LIST, ACTS
from titles import ENDINGS, LIVES
from skills import SKILLS
import scenes

EVENTS = dsl.EVENTS
PILES = {"milestone", "followup", "work", "family", "life", "money", "era", "chance", "auto", "world", "trial"}
COND_KEYS = {"age", "era", "stress", "happy", "cash", "self", "has", "not", "any", "all", "has_skill", "last_factor",
             "factor_this_year", "counter", "flag", "count_class",
             "passive_income_ratio", "tradable_kinds", "year_in_act", "good_times", "asset_worth", "stress_at_least_threshold",
             "reached", "bankrupt", "asset_share"}
RANGE_KEYS = {"min", "max", "eq", "mod"}
EFFECTS = {"cash", "cash_pct", "stress", "happy", "stress_set", "living_cost", "living_cost_pct", "flow", "salary_pct",
           "salary_mult", "gain_asset", "lose_asset", "prop", "value_pct", "value_add", "lock", "unlock_chance",
           "sell", "buy", "chance", "later", "repeat", "modifier", "market_offer", "counter", "flag", "queue_event",
           "offer_skill", "settle", "replace_asset", "if", "yield_mult", "yield_add", "cashflow_add", "gain_skill",
           "fx_bet", "contest", "factor_shift"}
AUX = {"src", "years", "tag", "target"}
EXPR = {"var", "prop", "value", "bought", "mul", "add", "max", "min", "era_map", "random", "random_choice", "asset_prop"}
VARS = {"salary", "living_cost", "price_index", "cash", "stress", "age", "asset_total", "liquid_total",
        "factor_last.keiki", "factor_last.kinri", "factor_last.enyasu", "factor_last.inflation"}
FACTORS = {"keiki", "kinri", "enyasu", "inflation"}
ERAS = {e["id"] for e in ERA_LIST}

SALARY_SRC = {"promotion", "job_change"}          # salary_pct の src
CASHFLOW_KINDS = {"salary", "pension"}            # 資産の cashflow の kind
ENGINE_FLAGS = {"work_until", "auto_invest_paused"}  # エンジンが読む flag

errs = happy.apply(EVENTS)  # 幸福度の増減は happy.py の表から足す
asset_ids = {a["id"] for a in ASSETS}
skill_ids = {s["id"] for s in SKILLS}
event_ids = [e["id"] for e in EVENTS]
dup = [k for k, v in collections.Counter(event_ids).items() if v > 1]
if dup: errs.append(f"重複した event id: {dup}")
event_ids = set(event_ids)
stats_used = collections.Counter()

def err(where, msg): errs.append(f"{where}: {msg}")

def chk_expr(x, w):
    if isinstance(x, (int, float, str, bool)) or x is None: return
    if isinstance(x, list):
        for y in x: chk_expr(y, w)
        return
    if not isinstance(x, dict): return err(w, f"式が変 {x}")
    if len(x) != 1 or next(iter(x)) not in EXPR: return err(w, f"知らない式 {x}")
    k, v = next(iter(x.items()))
    if k == "var" and v not in VARS: err(w, f"知らない var {v}")
    if k == "asset_prop" and v[0] not in asset_ids: err(w, f"知らない資産 {v[0]}")
    if k == "era_map":
        for e in v:
            if e not in ERAS: err(w, f"知らない時代 {e}")
    if k in ("mul", "add", "max", "min"):
        for y in v: chk_expr(y, w)

def chk_range(r, w):
    if not isinstance(r, dict) or not set(r) <= RANGE_KEYS: err(w, f"範囲が変 {r}")

def chk_target(t, w):
    if t == "self": return
    if isinstance(t, dict) and t.get("asset") in asset_ids:
        for k, r in t.get("where", {}).items(): chk_range(r, w)
        return
    if isinstance(t, dict) and t and set(t) <= {"class", "tag"}:
        if "class" in t and t["class"] not in {"tradable", "non_tradable", "liability"}: err(w, f"知らない class {t}")
        if "tag" in t and t["tag"] not in {x for a in ASSETS for x in a["tags"]}: err(w, f"知らない tag {t}")
        return
    err(w, f"target が変 {t}")

def chk_cond(c, w):
    if not isinstance(c, dict): return err(w, f"条件が変 {c}")
    for k, v in c.items():
        if k not in COND_KEYS: err(w, f"知らない条件 {k}"); continue
        if k in ("age", "stress", "happy", "cash", "passive_income_ratio", "tradable_kinds", "year_in_act"): chk_range(v, w)
        elif k == "era":
            for e in v:
                if e not in ERAS: err(w, f"知らない時代 {e}")
        elif k == "self":
            for _, r in v.items(): chk_range(r, w)
        elif k == "has":
            if v.get("asset") not in asset_ids: err(w, f"知らない資産 {v.get('asset')}")
            for _, r in v.get("where", {}).items(): chk_range(r, w)
        elif k == "not": chk_cond(v, w)
        elif k in ("any", "all"):
            for y in v: chk_cond(y, w)
        elif k == "has_skill":
            if v not in skill_ids: err(w, f"知らないスキル {v}")
        elif k in ("last_factor", "factor_this_year"):
            for f, r in v.items():
                if f not in FACTORS: err(w, f"知らないファクター {f}")
                chk_range(r, w)
        elif k in ("asset_share", "asset_worth"):
            if v.get("asset") not in asset_ids: err(w, f"知らない資産 {v.get('asset')}")
            chk_range(v.get("range"), w)
        elif k == "counter":
            for _, r in v.items(): chk_range(r, w)
        elif k == "count_class":
            for _, r in v.items(): chk_range(r, w)

def chk_mod(m, w):
    stats_used[m["stat"]] += 1
    if m.get("when"): chk_cond(m["when"], w)
    if m.get("op") != "set": chk_expr(m.get("value"), w)
    f = m.get("filter", {})
    for a in f.get("asset_ids", []):
        if a not in asset_ids: err(w, f"知らない資産 {a}")
    for e in f.get("event_ids", []):
        if e not in event_ids: err(w, f"知らない event {e}")

def chk_effects(effs, w, settlement=False):
    if not isinstance(effs, list): return err(w, "effects は list")
    for e in effs:
        main = [k for k in e if k in EFFECTS]
        rest = [k for k in e if k not in EFFECTS and k not in AUX]
        if len(main) != 1 or rest: err(w, f"効果が変 {e}"); continue
        k = main[0]; v = e[k]
        if settlement and k in ("cash", "cash_pct", "flow", "living_cost", "living_cost_pct", "sell"):
            err(w, f"決算の event で cash を動かしている {k}")
        if k in ("cash", "living_cost", "flow", "cash_pct"): chk_expr(v, w)
        if k == "gain_asset":
            if v["asset"] not in asset_ids: err(w, f"知らない資産 {v['asset']}")
            chk_expr(v.get("value"), w); chk_expr(v.get("paid"), w)
            for _, pv in v.get("props", {}).items(): chk_expr(pv, w)
        if k == "lose_asset": chk_target(v, w)
        if k in ("prop", "value_pct", "lock", "sell", "unlock_chance", "yield_mult", "yield_add", "cashflow_add", "value_add"):
            chk_target(v["target"], w)
            for kk in ("add", "set", "amount"):
                if kk in v: chk_expr(v[kk], w)
        if k == "salary_pct": chk_expr(v, w)
        if k == "happy" and (not isinstance(v, int) or not v or abs(v) > 3): err(w, f"happy は −3〜3 の整数 {v}")
        if k == "factor_shift":
            if not set(v.get("add", {})) <= FACTORS or not v.get("years"): err(w, f"factor_shift が変 {v}")
            if any(x % 5 for x in v.get("add", {}).values()): err(w, "factor_shift は 5 刻み")
        if k == "salary_pct" and "target" in e: chk_target(e["target"], w)
        if k == "salary_pct" and "src" in e and e["src"] not in SALARY_SRC: err(w, f"知らない src {e['src']}")
        if k == "buy":
            if v["asset"] not in asset_ids: err(w, f"知らない資産 {v['asset']}")
            chk_expr(v["amount"], w)
        if k == "market_offer" and v["asset"] not in asset_ids: err(w, f"知らない資産 {v['asset']}")
        if k == "queue_event" and v["event"] not in event_ids: err(w, f"知らない event {v['event']}")
        if k in ("offer_skill", "gain_skill") and v not in skill_ids: err(w, f"知らないスキル {v}")
        if k == "settle": chk_target(v, w)
        if k == "replace_asset":
            if v["asset"] not in asset_ids: err(w, f"知らない資産 {v['asset']}")
            chk_target(v["target"], w)
        if k == "chance":
            if not v.get("then_text"): err(w, "chance に then_text がない")
            if v.get("else") and not v.get("else_text"): err(w, "chance に else_text がない")
            chk_effects(v["then"], w, settlement); chk_effects(v.get("else", []), w, settlement)
        if k == "later": chk_effects(v["effects"], w)
        if k == "repeat": chk_effects(v["effects"], w)
        if k == "if":
            chk_cond(v["cond"], w); chk_effects(v["then"], w, settlement); chk_effects(v.get("else", []), w, settlement)
        if k == "modifier":
            chk_mod(v, w)
            if not v.get("text"): err(w, "modifier に、画面に出す text がない")
        # 裏で動く flag は作らない。player に見える資産かスキルで持たせる
        if k == "flag" and v["key"] not in ENGINE_FLAGS: err(w, f"見えない flag {v['key']}。資産かスキルにする")

def gives(o):
    """選択肢の中身に、得と損のどちらがあるか（おおまか）"""
    return bool(o["effects"])

pile_count = collections.Counter()
for e in EVENTS:
    w = e["id"]
    pile_count[e["pile"]] += 1
    if e["pile"] not in PILES: err(w, f"知らない山 {e['pile']}")
    if e.get("source_asset") and e["source_asset"] not in asset_ids: err(w, "知らない source_asset")
    if not e.get("text"): err(w, "選ぶ前のテキストがない")
    if e.get("cond"): chk_cond(e["cond"], w)
    st = e.get("timing") == "settlement"
    chk_effects(e.get("effects", []), w, st)
    if "options" in e:
        for o in e["options"]:
            if not o.get("text"): err(w, f"選んだあとのテキストがない（{o['label']}）")
            if o.get("cond"): chk_cond(o["cond"], w)
            chk_effects(o["effects"], w, st)
        if not any(gives(o) for o in e["options"]): err(w, "どの選択肢も何も起きない")
    elif not e.get("after") and not any("chance" in x for x in e.get("effects", [])):
        err(w, "選択肢がなく、あとのテキストもない")
    if e["pile"] == "world" and ("chance" not in e or e.get("source_asset")): err(w, "世界の出来事には chance が要る。source_asset は付けない")
    if e["pile"] in ("milestone", "trial") and "age" not in e: err(w, "節目と大きな出費には age が要る")

# 選択肢の得がスキルのとき、もう持っている人には得がなくなる。そういう人には起こさない
givers = collections.Counter(x["gain_skill"] for e in EVENTS for o in e.get("options", []) for x in o["effects"] if "gain_skill" in x)
pool = {s["id"] for s in SKILLS if not s.get("source")}
for e in EVENTS:
    for o in e.get("options", []):
        for k in [x["gain_skill"] for x in o["effects"] if "gain_skill" in x]:
            guard = json.dumps({"not": {"has_skill": k}})[1:-1]
            if guard not in json.dumps([e.get("cond"), o.get("cond")]) and (k in pool or givers[k] > 1 or not e.get("once")):
                err(e["id"], f"スキル {k} を持っている人にも起きる。cond に notc(skill(\"{k}\")) を足す")

trial_ages = collections.defaultdict(list)
for e in EVENTS:
    if e["pile"] == "trial": trial_ages[e.get("age")].append(e)
for a, l in trial_ages.items():
    if all(e.get("cond") for e in l): errs.append(f"{a} 歳の大きな出費に、条件なしで起きるものがない")
    if any(e["pile"] == "milestone" and e.get("age") == a for e in EVENTS): errs.append(f"{a} 歳に節目と大きな出費が重なっている")

if len(ACTS) != 4: errs.append("期のひとこと（ACTS）は 4 つ")
if len(ERA_LIST) < 4: errs.append("時代は 4 つ以上要る（1 つの人生で重ならない）")
if sum(1 for e in ERA_LIST if e.get("first")) != 1: errs.append("first の時代は 1 つだけ")
for e in ERA_LIST:
    w = "era:" + e["id"]
    if not e["phases"] or e["phases"][0]["from"] != 0: err(w, "phases は 0 年目から始める")
    for ph in e["phases"]:
        if set(ph["bias"]) != FACTORS or any(x % 5 for x in ph["bias"].values()): err(w, f"bias が変 {ph['bias']}")

def chk_shop(x, source, w):
    p = x.get("shop")
    if source == "shop" and not p: err(w, "source: shop には、shop の値段が要る")
    if p and not (p["price"] > 0 and p["tier"] in (0, 1, 2, 3, 4)): err(w, f"shop が変 {p}")

for a in ASSETS:
    w = "asset:" + a["id"]
    for k in ("spread", "collateral", "sale_delay"):
        if k in a: err(w, f"{k} はもう使わない。流動性の低さは lock_on_acquire で書く")
    if "surrender" in a and not 0 < a["surrender"] <= 1: err(w, "surrender は 0〜1")
    chk_shop(a, a["appear"].get("source"), w)
    for m in a.get("modifiers", []): chk_mod(m, w)
    for c in a.get("cashflow", []):
        chk_expr(c["amount"], w)
        if c.get("when"): chk_cond(c["when"], w)
        if c.get("kind") and c["kind"] not in CASHFLOW_KINDS: err(w, f"知らない kind {c['kind']}")
    for k, r in a.get("prop_range", {}).items():
        if k not in a.get("props", {}): err(w, f"prop_range のプロパティがない {k}")
        if not (isinstance(r, list) and len(r) == 2 and r[0] <= r[1]): err(w, f"prop_range が変 {r}")
    chk_effects(a.get("tick", []), w)
    chk_effects(a.get("on_maturity", []), w)
    for x in a.get("luck", []):
        if not 0 < x["p"] <= 1 or not x.get("text"): err(w, "luck には、確率 p と text が要る")
        if x.get("when"): chk_cond(x["when"], w)
        chk_effects(x["effects"], w)
    chk_expr(a.get("yield"), w)
for s in SKILLS:
    w = "skill:" + s["id"]
    chk_shop(s, s.get("source"), w)
    for m in s["modifiers"]: chk_mod(m, w)
    chk_effects(s.get("on_acquire", []), w)

for t in ENDINGS + LIVES:
    w = "title:" + t["id"]
    chk_cond(t["cond"], w)
    if t.get("timing", "end") not in ("end", "ever"): err(w, "timing が変")
if len({t["id"] for t in ENDINGS}) != len(ENDINGS) or len({t["id"] for t in LIVES}) != len(LIVES): errs.append("重複した称号 id")

ICONS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../art/icons.json"), encoding="utf-8"))
errs += scenes.check(EVENTS, ICONS)

if errs:
    print("\n".join(errs)); sys.exit(1)

out = sys.argv[1]
meta = {"version": "v5", "money_scale": "数だけで書いた金額は 20 歳の物価。エンジンが物価指数を掛ける。式で書いた金額（salary や value から作ったもの）は掛けない"}
json.dump({**meta, "events": EVENTS}, open(f"{out}/events.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({**meta, "prop_labels": PROP_LABELS, "prop_values": PROP_VALUES, "prop_money": PROP_MONEY, "assets": ASSETS}, open(f"{out}/assets.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({**meta, "skills": SKILLS}, open(f"{out}/skills.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({"version": "v5", "endings": ENDINGS, "lives": LIVES}, open(f"{out}/titles.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({"version": "v6", "eras": ERA_LIST, "acts": ACTS}, open(f"{out}/eras.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({"conditions": sorted(COND_KEYS), "effects": sorted(EFFECTS), "expressions": sorted(EXPR), "vars": sorted(VARS),
           "stats": sorted(stats_used), "piles": sorted(PILES),
           "salary_src": sorted(SALARY_SRC), "cashflow_kinds": sorted(CASHFLOW_KINDS), "engine_flags": sorted(ENGINE_FLAGS)}, open(f"{out}/vocab.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({"piles": scenes.PILES, "events": scenes.EVENTS, "sizes": {k: v for k, v in scenes.SIZES.items() if k in ICONS}, "icons": ICONS}, open(f"{out}/scenes.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("eras", len(ERA_LIST))
print("events", len(EVENTS), dict(pile_count))
print("assets", len(ASSETS), collections.Counter(a["class"] for a in ASSETS))
print("skills", len(SKILLS))
print("stats", sorted(stats_used))
