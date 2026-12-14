# data/*.json から docs/catalog-v5.md を作る。手で直さない
import json, re, sys
data, out = sys.argv[1], sys.argv[2]
def read(n): return json.load(open(f"{data}/{n}.json", encoding="utf-8"))
assets, skills, events = read("assets")["assets"], read("skills")["skills"], read("events")["events"]
eras = read("eras")["eras"]
NAME = {a["id"]: a["name"] for a in assets}
EV = {e["id"]: e["name"] for e in events}
SK = {s["id"]: s["name"] for s in skills}
F = {"keiki": "景気", "kinri": "金利", "enyasu": "円安", "inflation": "インフレ"}
VAR = {"salary": "salary", "living_cost": "生活費", "price_index": "", "cash": "cash", "stress": "ストレス"}
sg = lambda n: (f"＋{n:g}" if n > 0 else f"−{-n:g}" if n < 0 else "0") if isinstance(n, (int, float)) else f"＋{ex(n)}"
pc = lambda x: sg(round(x * 100, 1)) + "%"
def ex(v):
    if isinstance(v, bool): return "はい" if v else "いいえ"
    if not isinstance(v, dict): return f"{v:g}" if isinstance(v, (int, float)) else str(v)
    k, a = next(iter(v.items()))
    if k == "var": return VAR.get(a, F.get(a.split(".")[-1], a))
    if k == "prop": return a
    if k == "asset_prop": return f"{NAME[a[0]]}の {a[1]}"
    if k == "value": return "value"
    if k == "bought": return "買った値段"
    if k == "mul": return " × ".join(x for x in map(ex, a) if x)
    if k == "add": return "（" + " ＋ ".join(map(ex, a)) + "）"
    if k == "max": return "大きい方（" + "、".join(map(ex, a)) + "）"
    if k == "era_map": return "時代で " + "〜".join(f"{x * 100:g}%" for x in (min(a.values()), max(a.values())))
    if k == "random": return f"{a[0]}〜{a[1]}"
    return "どれか 1 つ"
def tg(t):
    if t in (None, "self"): return ""
    if "asset" in t: return NAME[t["asset"]] + "の"
    return {"stock": "株の仲間の", "real_estate": "不動産の仲間の", "bond": "債券の仲間の"}.get(t.get("tag"), "売れる資産ぜんぶの")
def one(e):
    k = next(x for x in e if x not in ("src", "years", "tag", "target")); v = e[k]
    yr = f"（{e['years']} 年）" if "years" in e else ""
    if k == "cash": return f"cash {sg(v)}"
    if k == "cash_pct": return f"cash {sg(v)}%"
    if k == "stress": return f"ストレス {sg(v)}"
    if k == "happy": return f"幸福度 {sg(v)}"
    if k == "stress_set": return f"ストレスを {v} に"
    if k == "living_cost": return f"毎年の生活費 {sg(v)}{yr}"
    if k == "living_cost_pct": return f"生活費 {sg(v)}%{yr}"
    if k == "flow": return f"毎年 cash {sg(v)}{yr}"
    if k == "salary_pct": return f"salary {sg(v)}%"
    if k == "salary_mult": return f"salary ×{v:g}{yr}"
    if k == "gain_asset": return f"{NAME[v['asset']]}を得る"
    if k == "lose_asset": return f"{tg(v)[:-1] or 'この資産'}を失う"
    if k == "replace_asset": return f"{tg(v['target'])[:-1] or 'この資産'}が{NAME[v['asset']]}に変わる"
    if k == "prop": return f"{tg(v['target'])}{v['key']} " + (sg(v["add"]) if "add" in v else f"→ {ex(v['set'])}")
    if k == "value_pct": return f"{tg(v['target'])}value {sg(v['pct'])}%"
    if k == "lock": return f"{tg(v['target'])[:-1] or 'この資産'}を {v['years']} 年ロック"
    if k == "sell": return f"{tg(v['target'])[:-1] or 'この資産'}を{'買った値段' if v['of'] == 'bought' else 'value'} × {v['mult']:g} で売る"
    if k == "buy": return f"{NAME[v['asset']]}を {ex(v['amount'])} 買う"
    if k == "settle": return "残りを全部返す"
    if k == "chance": return f"{v['p'] * 100:.3g}% で［{fx(v['then'])}］" + (f"、外れ［{fx(v['else'])}］" if v.get("else") else "")
    if k == "if": return f"条件つき［{fx(v['then'])}］" + (f"、ほか［{fx(v['else'])}］" if v.get("else") else "")
    if k == "later": return f"{v['in']} 年後［{fx(v['effects'])}］"
    if k == "repeat": return f"毎年［{fx(v['effects'])}］を {v['years']} 年" if v["years"] < 60 else f"ずっと毎年［{fx(v['effects'])}］"
    if k == "factor_shift": return "、".join(f"{F[f]} {sg(x)}%" for f, x in v["add"].items()) + f"（{v['years']} 年）"
    if k == "market_offer": return f"取引所に{NAME[v['asset']]}"
    if k == "offer_skill": return f"スキル「{SK[v]}」が候補に出る"
    if k == "queue_event": return f"→「{EV[v['event']]}」"
    if k == "yield_mult": return f"配当 ×{v['mult']:g}"
    if k == "yield_add": return f"配当 {pc(v['add'])}"
    if k == "cashflow_add": return f"毎年 cash {sg(v['amount'])}"
    if k == "gain_skill": return f"スキル「{SK[v]}」をもらう"
    if k == "modifier": return v["text"] + (f"（{v['years']} 年）" if "years" in v else "（期の終わりまで）" if "until" in v else "")
    if k == "unlock_chance": return f"毎年 {v['p'] * 100:g}% で解ける"
    if k == "fx_bet": return f"{v['stake']} を{F[v['factor']]} × {v['leverage']} に賭ける"
    if k == "contest": return f"総資産額 ＋{v['min'] * 100:g}% で賞金 {v['prize']}"
    return ""  # flag と counter は記録だけ
def fx(l): return "、".join(x for x in map(one, l) if x) or "変わらない"
o = []
w = o.append
def table(head, rows):
    w("| " + " | ".join(head) + " |"); w("| " + " | ".join("---" for _ in head) + " |")
    for r in rows: w("| " + " | ".join(str(x).replace("|", "／") for x in r) + " |")
    w("")
w("# 資産・スキル・event カタログ\n")
w(f"`npm run data` が `data/*.json` から作る一覧。手で直さない。資産 {len(assets)}、スキル {len(skills)}、event {len(events)}、時代 {len(eras)}。金額は 20 歳の物価。\n")
w("## 時代\n")
table(["時代", "いつ", "景気", "金利", "円安", "インフレ", "大暴落（年）", "預金の利子", "借金の金利"],
      [[e["id"], p["name"], *(sg(p["bias"][f]) + "%" if p["bias"][f] else "0" for f in F), f"{p['crash'] * 100:g}%" if p.get("crash") else "—", f"{e['deposit'] * 100:g}%", f"×{e['loan']:g}"] for e in eras for p in e["phases"]])
w("## 資産：売れる\n")
def lockt(a):
    l = a.get("lock_on_acquire")
    return "—" if not l else "ずっと" if l == "forever" else f"{l['years']} 年" if "years" in l else f"{l['until_age']} 歳まで"
def out_(a):
    ap = a["appear"]
    return "・".join(ap["eras"]) if ap.get("eras") else f"期 {min(ap['acts'])} から" if ap.get("acts") else ("" if ap.get("source") == "shop" else "event・") + f"富裕層 {a['shop']['price']:,} から" if a.get("shop") else "event"
def brings(a): return "、".join(e["name"] for e in events if e.get("source_asset") == a["id"]) or "—"
def yd(a):
    y = a.get("yield", 0)
    return (f"{y * 100:g}%" if y else "0") if isinstance(y, (int, float)) else ex(y)
table(["資産", "出る", "ファクター", "固定（年）", "配当・利子", "ぶれ", "ロック", "連れてくる event"],
      [[a["name"], out_(a), " ".join(f"{F[f]}×{x:g}".replace("-", "−") for f, x in a.get("mtm", {}).get("x", {}).items()) or "—",
        pc(a.get("mtm", {}).get("mu", 0) - a.get("fee", 0)) if a.get("mtm") else "—", yd(a), f"±{a.get('mtm', {}).get('vol', 0) * 100:g}%",
        lockt(a), brings(a)]
       for a in assets if a["class"] == "tradable"])
w("## 資産：売れない・負\n")
table(["資産", "中身", "毎年の cash", "連れてくる event"], [[a["name"], a["text"], "、".join(sg(f["amount"]) for f in a.get("cashflow", [])) or "—", brings(a)] for a in assets if a["class"] != "tradable"])
w("## スキル\n")
table(["スキル", "系統", "もらい方", "効果"], [[s["name"], s["group"], "期の終わり" if s["boss"] else "event" if s.get("source") == "event" else f"富裕層 {s['shop']['price']:,}" if s.get("shop") else "25・30・40・45・55 歳", s["text"]] for s in skills])
PILES = [("milestone", "節目"), ("trial", "大きな出費"), ("followup", "続き"), ("world", "世界の出来事"), ("work", "仕事の山"), ("family", "家族の山"), ("life", "暮らしの山"), ("money", "お金の山"), ("era", "時代の山"), ("chance", "チャンスの山"), ("auto", "自動")]
for p, name in PILES:
    l = [e for e in events if e["pile"] == p]
    w(f"## event：{name}（{len(l)}）\n")
    def where(e):
        x = [NAME[e["source_asset"]]] if e.get("source_asset") else []
        if "age" in e: x.append(f"{e['age']} 歳")
        c = e.get("cond", {})
        if "era" in c: x.append("・".join(c["era"]))
        if c.get("good_times") is False: x.append("景気のよい段階では起きない")
        if "age" in c:
            lo, hi = c["age"].get("min"), c["age"].get("max")
            x.append(f"{lo} 歳" if lo == hi else f"{lo or ''}〜{hi or ''} 歳")
        if "chance" in e: x.append(f"年 {e['chance'] * 100:.3g}%")
        if e.get("once"): x.append("1 回だけ")
        return "、".join(x) or "いつでも"
    def body(e):
        b = [fx(e["effects"])] if e.get("effects") else []
        b += [f"**{x['label']}**：{fx(x['effects'])}" for x in e.get("options", [])]
        return "<br>".join(b) or "変わらない"
    table(["event", "出る条件（主なもの）", "中身"], [[e["name"], where(e), body(e)] for e in l])
open(out, "w", encoding="utf-8").write(re.sub(r"\{(\d+)\}", r"\1", "\n".join(o)))  # {300} は 20 歳の物価の金額
