# 資産運用人生ゲーム：データを書くための小さな helper
# ここで作った dict がそのまま JSON になる。語彙は schema.md と同じ。

# ---------- 数の式 ----------
SAL = {"var": "salary"}          # 今年の salary（仕事の資産の合計）
LC = {"var": "living_cost"}      # 今年の生活費
def P(key): return {"prop": key}            # 自分（event を連れてきた資産）のプロパティ
def V(): return {"value": "self"}           # 自分の value
def BOUGHT(): return {"bought": "self"}     # 自分の買った値段
def mul(*a): return {"mul": list(a)}
def add(*a): return {"add": list(a)}

# ---------- 条件 ----------
def rng(lo=None, hi=None, eq=None, mod=None):
    r = {}
    if lo is not None: r["min"] = lo
    if hi is not None: r["max"] = hi
    if eq is not None: r["eq"] = eq
    if mod is not None: r["mod"] = mod
    return r
def age(lo=None, hi=None): return {"age": rng(lo, hi)}
def era(*e): return {"era": list(e)}
def stress(lo=None, hi=None): return {"stress": rng(lo, hi)}
def cashc(lo=None, hi=None): return {"cash": rng(lo, hi)}
def selfp(**kw): return {"self": {k: (v if isinstance(v, dict) else rng(eq=v)) for k, v in kw.items()}}
def has(asset, count=None, **where):
    h = {"asset": asset}
    if where: h["where"] = {k: (v if isinstance(v, dict) else rng(eq=v)) for k, v in where.items()}
    if count: h["count"] = count
    return {"has": h}
def hasnt(asset, **where): return {"not": has(asset, **where)}
def skill(sid): return {"has_skill": sid}
def lastf(**kw): return {"last_factor": {k: v for k, v in kw.items()}}
def thisf(**kw): return {"factor_this_year": {k: v for k, v in kw.items()}}
def counter(key, lo=None, hi=None): return {"counter": {key: rng(lo, hi)}}
def flag(key, val=True): return {"flag": {key: val}}
def allc(*c):
    out = {}
    for x in c:
        for k, v in x.items():
            if k in out:
                out.setdefault("all", []).append({k: v})
            else:
                out[k] = v
    return out
def anyc(*c): return {"any": list(c)}
def notc(c): return {"not": c}

# ---------- 効果 ----------
def iff(cond, then, els=None):
    d = {"cond": cond, "then": then}
    if els is not None: d["else"] = els
    return {"if": d}
def aprop(asset, key): return {"asset_prop": [asset, key]}
PRICE = {"var": "price_index"}
def cash(n, src=None):
    e = {"cash": n}
    if src: e["src"] = src
    return e
def st(n, src=None):
    e = {"stress": n}
    if src: e["src"] = src
    return e
def lc(n, years=None):
    e = {"living_cost": n}
    if years: e["years"] = years
    return e
def lcp(p, years=None):
    e = {"living_cost_pct": p}
    if years: e["years"] = years
    return e
def flow(n, years=None, tag=None):
    e = {"flow": n}
    if years: e["years"] = years
    if tag: e["tag"] = tag
    return e
def salp(p, target=None, src=None):
    e = {"salary_pct": p}
    if target: e["target"] = target
    if src: e["src"] = src
    return e
def saltmp(m, years): return {"salary_mult": m, "years": years}
def gain(asset, value=None, paid=None, **props):
    g = {"asset": asset}
    if value is not None: g["value"] = value
    if paid is not None: g["paid"] = paid
    if props: g["props"] = props
    return {"gain_asset": g}
def lose(target="self"): return {"lose_asset": target}
def prop(key, add=None, set=None, target="self"):
    e = {"target": target, "key": key}
    if add is not None: e["add"] = add
    if set is not None: e["set"] = set
    return {"prop": e}
def vpct(p, target="self"): return {"value_pct": {"target": target, "pct": p}}
def lock(years, target="self"): return {"lock": {"target": target, "years": years}}
def sell(mult=1.0, of="value", target="self"): return {"sell": {"target": target, "mult": mult, "of": of}}
def buy(asset, amount): return {"buy": {"asset": asset, "amount": amount}}
def chance(p, then, then_text, els=None, else_text=None):
    c = {"p": p, "then": then, "then_text": then_text}
    if els is not None: c["else"] = els
    if else_text is not None: c["else_text"] = else_text
    return {"chance": c}
def later(n, effs, text=None):
    l = {"in": n, "effects": effs}
    if text: l["text"] = text
    return {"later": l}
def rep(years, effs): return {"repeat": {"years": years, "effects": effs}}
def mod(text, stat, value, years=None, op="add", until_act_end=False, **f):  # text：画面に出す説明
    m = {"stat": stat, "op": op, "value": value, "text": text}
    if years: m["years"] = years
    if until_act_end: m["until"] = "act_end"
    if f: m["filter"] = f
    return {"modifier": m}
ALL = {"class": "tradable"}      # 売れる資産ぜんぶ（value が動かないものは除く）
def tagged(tag): return {"class": "tradable", "tag": tag}
def shift(years, **add): return {"factor_shift": {"add": add, "years": years}}
def offer(asset, years=1): return {"market_offer": {"asset": asset, "years": years}}
def cnt(key, n=1): return {"counter": {"key": key, "add": n}}
def setflag(key, val=True, years=None):
    f = {"key": key, "value": val}
    if years: f["years"] = years
    return {"flag": f}
def q(eid, in_years=0): return {"queue_event": {"event": eid, "in": in_years}}
def offer_skill(sid): return {"offer_skill": sid}
def gskill(sid): return {"gain_skill": sid}      # スキルをその場でもらう
def good(v=True): return {"good_times": v}        # 今の時代の段階が「景気のよい段階」か
def settle(target="self"): return {"settle": target}
def replace(asset, target="self", **props):
    r = {"target": target, "asset": asset}
    if props: r["props"] = props
    return {"replace_asset": r}
def setstress(n): return {"stress_set": n}

# ---------- 組み立て ----------
def O(label, eff, after, cond=None):
    o = {"label": label, "effects": eff, "text": after}
    if cond: o["cond"] = cond
    return o

EVENTS = []
def E(id, name, pile, text, opts=None, cond=None, src=None, p=None, timing=None,
      eff=None, after=None, weight=None, once=None, age_at=None):
    e = {"id": id, "name": name, "pile": pile}
    if src: e["source_asset"] = src
    if age_at is not None: e["age"] = age_at
    if cond: e["cond"] = cond
    if p is not None: e["chance"] = p
    if timing: e["timing"] = timing
    if weight is not None: e["weight"] = weight
    if once is not None: e["once"] = once
    e["text"] = text
    if eff: e["effects"] = eff
    if opts: e["options"] = opts
    else:
        e.setdefault("effects", [])
        e["after"] = after or ""
    EVENTS.append(e)
    return e
