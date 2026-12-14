from dsl import *

ASSETS = []
def A(**kw):
    ASSETS.append(kw)
    return kw

def mtm(mu=0.0, vol=0.0, **x): return {"mu": mu, "x": x, "vol": vol}
def when_age(lo=None, hi=None): return age(lo, hi)

# ========== 売れる（ロック中を含む）==========
A(id="index_fund", name="インデックス投信", cls="tradable", tags=["stock", "fund"],
  appear={"acts": [1, 2, 3, 4]}, text="国内の株をまるごと少しずつ。景気がよければ増え、悪ければ減る。",
  mtm=mtm(-0.04, 0.04, keiki=1), yield_=0.015)
A(id="high_div", name="高配当株", cls="tradable", tags=["stock", "dividend"],
  appear={"acts": [1, 2, 3, 4]}, text="配当の多い成熟した会社。金利が上がると見向きもされなくなる。",
  mtm=mtm(-0.075, 0.04, keiki=1, kinri=-1), yield_=0.03)
A(id="growth", name="成長株", cls="tradable", tags=["stock"],
  appear={"acts": [1, 2, 3, 4]}, text="夢を買う株。景気の波を 2 倍で受ける。",
  mtm=mtm(-0.08, 0.075, keiki=2, kinri=-1), yield_=0.0)
A(id="foreign_stock", name="外国株", cls="tradable", tags=["stock", "foreign"],
  appear={"acts": [1, 2, 3, 4]}, text="海外の大企業。円が安くなるほど、円で見た値段は上がる。",
  mtm=mtm(-0.045, 0.05, keiki=1, enyasu=1), yield_=0.01, props={"hedged": False},
  mtm_by_prop={"prop": "hedged", "cases": {"true": mtm(-0.03, 0.05, keiki=1)}})
A(id="jgb10", name="国債（10 年）", cls="tradable", tags=["bond"],
  appear={"acts": [1, 2, 3, 4]}, text="国が返す約束。途中の値段は金利と物価で動くが、10 年待てば買った値段が戻る。",
  mtm=mtm(-0.055, 0.005, kinri=-1, inflation=-1), yield_=0.01,
  maturity_years=10, on_maturity=[sell(1.0, of="bought")])
A(id="tips", name="物価連動債", cls="tradable", tags=["bond", "inflation_hedge"],
  appear={"acts": [1, 2, 3, 4]}, text="物価が上がった分だけ増える国債。物価が下がると減る。",
  mtm=mtm(-0.025, 0.01, inflation=1), yield_=0.005,
  maturity_years=10, on_maturity=[sell(1.0)])
A(id="gold", name="金", cls="tradable", tags=["commodity", "inflation_hedge"],
  appear={"acts": [1, 2, 3, 4]}, text="何も生まないが、なくならない。物価が上がる時代と、みんなが怖がる年に光る。",
  mtm=mtm(-0.085, 0.05, inflation=2), yield_=0.0, props={"storage": "home"})
A(id="espp", name="社員持株会", cls="tradable", tags=["stock", "own_company"],
  appear={"acts": [1, 2, 3, 4]}, requires=has("job"), text="勤め先の株。買うと会社が 10% 上乗せしてくれる。会社が傾くと salary と一緒に落ちる。",
  mtm=mtm(-0.11, 0.075, keiki=2), add_job_exposure=True, buy_bonus=0.10, yield_=0.02, lock_on_acquire={"years": 3})
A(id="car", name="車", cls="tradable", tags=["durable"],
  appear={"source": "event"}, text="どこへでも行けて、気が晴れる。値段は毎年下がり、維持費と車検代がかかる。",
  mtm=mtm(-0.15, 0), yield_=0.0, props={"used": False, "age": 0},
  cashflow=[{"amount": -80}], tick=[prop("age", add=1)],
  modifiers=[{"stat": "stress_per_year", "op": "add", "value": -1}])
A(id="reit", name="REIT", cls="tradable", tags=["real_estate", "dividend"],
  appear={"acts": [2, 3, 4]}, text="ビルの家賃を分けてもらう。借金で建てているので、金利にとても弱い。",
  mtm=mtm(-0.11, 0.05, keiki=1, kinri=-2, inflation=1), lock_on_acquire={"years": 1}, yield_=0.035)
A(id="rental", name="投資物件", cls="tradable", tags=["real_estate"],
  appear={"acts": [2, 3, 4]}, text="部屋を貸して家賃をもらう。4 年は売れない。",
  mtm=mtm(-0.05, 0.03, keiki=1, inflation=1), lock_on_acquire={"years": 4}, yield_=mul(0.055, P("occupancy")),
  props={"occupancy": 1.0, "chiku": 0, "sublease": False}, tick=[prop("chiku", add=1)])
A(id="em_stock", name="新興国株", cls="tradable", tags=["stock", "foreign"],
  appear={"acts": [2, 3, 4]}, text="伸び盛りの国の株。よく増え、よく減り、ときどき売れなくなる。",
  mtm=mtm(-0.07, 0.1, keiki=2, enyasu=1), lock_on_acquire={"years": 2}, yield_=0.01)
A(id="high_yield", name="ハイイールド債", cls="tradable", tags=["bond", "credit"],
  appear={"acts": [2, 3, 4]}, text="危ない会社への貸し付け。利子は高いが、景気が悪い年は、返ってこないことがある。",
  mtm=mtm(-0.045, 0.025, keiki=1), lock_on_acquire={"years": 2}, yield_=0.035)
A(id="fx_deposit", name="外貨預金", cls="tradable", tags=["foreign", "cash_like"],
  appear={"acts": [1, 2, 3, 4]}, text="ドルで預ける。円が安くなれば増え、円高になれば減る。",
  mtm=mtm(-0.06, 0, enyasu=1),
  yield_={"era_map": {"高度成長": 0.03, "デフレ": 0.01, "インフレ": 0.02, "バブル": 0.03, "金融緩和": 0.01, "円安": 0.02}})
A(id="structured", name="仕組債", cls="tradable", tags=["bond", "bank_product"],
  appear={"acts": [2, 3, 4]}, text="ふだんは高い利子。景気が −15% まで落ちた年はノックインして、value が半分になり 5 年ロックされる。",
  mtm=mtm(0.0, 0), yield_=0.035, lock_on_acquire={"years": 5}, maturity_years=5, on_maturity=[sell(1.0)])
A(id="jgb_floating", name="個人向け国債（変動）", cls="tradable", tags=["bond", "cash_like"],
  appear={"acts": [3, 4]}, text="値段が動かない国債。利子は金利と一緒に上がる。",
  mtm=mtm(0.0, 0), yield_={"max": [0.003, {"var": "factor_last.kinri"}]},
  lock_on_acquire={"years": 1})
A(id="variable_annuity", name="変額年金保険", cls="tradable", tags=["insurance", "bank_product"],
  appear={"acts": [3, 4]}, text="65 歳から毎年、value の 7% を受け取る。手数料が高く、それまで売れない。",
  mtm=mtm(-0.01, 0.05, keiki=1), fee=0.015, yield_=0.0,
  lock_on_acquire={"until_age": 65}, cashflow=[{"when": age(65), "amount": mul(V(), 0.07), "reduces_value": True}], surrender=0.7)
A(id="listed_own", name="上場した会社の株", cls="tradable", tags=["stock", "own_company"],
  appear={"source": "event"}, text="育てた会社の株。値動きはとても荒い。",
  mtm=mtm(-0.015, 0.15, keiki=3), yield_=0.0, lock_on_acquire={"years": 2})
A(id="golf", name="ゴルフ会員権", cls="tradable", tags=["luxury"],
  appear={"eras": ["バブル"]}, text="値上がりしかしないと言われる会員権。バブルの期が終わる年に 60% 下がる。",
  mtm=mtm(-0.05, 0.075, keiki=3), lock_on_acquire={"years": 3}, yield_=0.0, on_era_end={"era": "バブル", "effects": [vpct(-60)]})
A(id="crypto", name="暗号資産", cls="tradable", tags=["speculative"],
  appear={"eras": ["金融緩和", "バブル"]}, text="明日 2 倍になるかもしれないし、半分になるかもしれない。",
  mtm=mtm(-0.055, 0.35, keiki=1), yield_=0.0)
A(id="land", name="土地", cls="tradable", tags=["real_estate"],
  appear={"eras": ["高度成長", "バブル"]}, text="もう増えないもの。景気と物価で大きく上がるが、4 年は売れない。",
  mtm=mtm(-0.07, 0.05, keiki=2, inflation=1), lock_on_acquire={"years": 4}, yield_=0.0,
  props={"location": "suburb"})
A(id="home", name="持ち家", cls="tradable", tags=["real_estate", "home"],
  appear={"source": "event"}, text="家賃がいらなくなる。死ぬまで売れず、value は買った値段のまま。",
  value_fixed=True, yield_=0.0, lock_on_acquire="forever",
  props={"chiku": 0, "location": "suburb", "bank_owned": False}, tick=[prop("chiku", add=1)],
  modifiers=[{"stat": "living_cost_add", "op": "add", "value": -150}])
A(id="dc", name="企業型 DC", cls="tradable", tags=["fund", "pension"],
  appear={"source": "event"}, text="会社が毎年 salary の 5% を積んでくれる。中身はインデックスか国債。60 歳まで売れない。",
  mtm=mtm(-0.005, 0.04, keiki=1), yield_=0.0, lock_on_acquire={"until_age": 60},
  props={"allocation": "index"},
  mtm_by_prop={"prop": "allocation", "cases": {"bond": mtm(0.01, 0.005)}},
  tick=[{"if": {"cond": age(None, 59), "then": [{"value_add": {"target": "self", "amount": mul(SAL, 0.05)}}]}}])
A(id="edu_insurance", name="学資保険", cls="tradable", tags=["insurance"],
  appear={"source": "event"}, text="毎年積み立て、18 年目に {1150} を受け取る。",
  value_fixed=True, yield_=0.0, lock_on_acquire={"years": 18},
  cashflow=[{"amount": -60, "adds_value": True}], maturity_years=18, on_maturity=[cash(1150), lose()], surrender=0.7)

# 流動性が低い分、割のよいもの
A(id="inverse", name="インバース投信", cls="tradable", tags=["fund", "speculative"],
  appear={"acts": [1, 2, 3, 4]}, text="景気が悪いほど増える投信。よい時代に持つと、じりじり減っていく。",
  mtm=mtm(-0.075, 0.04, keiki=-1), yield_=0.0)
A(id="jgb30", name="超長期国債（30 年）", cls="tradable", tags=["bond"],
  appear={"acts": [1, 2, 3, 4]}, text="金利に 2 倍で揺れる国債。金利が下がる時代の主役で、上がる時代は地獄。",
  mtm=mtm(-0.115, 0.02, kinri=-2, inflation=-1), yield_=0.015)
A(id="time_deposit", name="定期預金", cls="tradable", tags=["cash_like"],
  appear={"acts": [1, 2, 3, 4]}, text="3 年預けると、値段は動かず利子だけもらえる。",
  mtm=mtm(0.0, 0), yield_=0.01, lock_on_acquire={"years": 3})
A(id="private_fund", name="未上場株ファンド", cls="tradable", tags=["stock", "fund", "illiquid"],
  appear={"acts": [1, 2, 3, 4]}, text="上場前の会社に投資する。よく増えるが、7 年は何があっても引き出せない。",
  mtm=mtm(-0.03, 0.05, keiki=1), yield_=0.0, lock_on_acquire={"years": 7})
A(id="private_reit", name="私募リート", cls="tradable", tags=["real_estate", "dividend", "illiquid"],
  appear={"acts": [1, 2, 3, 4]}, text="値動きが小さく配当の高い不動産。5 年は解約できない。",
  mtm=mtm(-0.025, 0.015, kinri=-1), yield_=0.035, lock_on_acquire={"years": 5})
A(id="solar", name="太陽光発電", cls="tradable", tags=["real_estate", "dividend", "illiquid"],
  appear={"acts": [1, 2, 3, 4]}, text="10 年かけて売電で元を取る。設備は年々古くなる。",
  mtm=mtm(-0.065, 0), yield_=0.07, lock_on_acquire={"years": 10})
A(id="forest", name="森林ファンド", cls="tradable", tags=["commodity", "inflation_hedge", "illiquid"],
  appear={"acts": [1, 2, 3, 4]}, text="木が育つのを待つ。物価と一緒に上がるが、8 年は伐れない。",
  mtm=mtm(-0.02, 0.015, inflation=1), yield_=0.0, lock_on_acquire={"years": 8})

# ========== event でだけ手に入る ==========
# 1 つのファクターに 3〜4 倍で賭ける。8 年で終わる 5 つは、Market の「特別」にも毎年どれか 1 つが並ぶ（event のほうが安い）。合う時代なら一気に増え、外れた時代では溶ける
def X(id, name, text, m, tags, **kw): return A(id=id, name=name, cls="tradable", tags=tags + ["rare"], appear={"source": "event"}, text=text, mtm=m, yield_=0.0, **kw)
X("prime_land", "都心の一等地", "景気に 3 倍で動く土地。8 年たつと、そのときの値段で元の地主に買い戻される。", mtm(-0.16, 0.04, keiki=3, inflation=1), ["real_estate"], lock_on_acquire={"years": 2}, shop={"price": 500, "tier": 0}, maturity_years=8, on_maturity=[sell(1.0)])
X("short_fund", "空売りファンド", "不景気に賭ける、会員だけのファンド。景気がよくなると、あっという間に溶ける。8 年で解散する。", mtm(-0.19, 0.05, keiki=-3), ["fund", "speculative"], shop={"price": 500, "tier": 0}, maturity_years=8, on_maturity=[sell(1.0)])
X("gold_bar", "金塊", "物価に 4 倍で動く、ずっしり重いかたまり。物価が動かない時代は、ただの重し。8 年後に業者が引き取る。", mtm(-0.11, 0.04, inflation=4), ["commodity", "inflation_hedge"], shop={"price": 500, "tier": 0}, maturity_years=8, on_maturity=[sell(1.0)])
X("perpetual", "永久国債", "満期のない国債。8 年後に国が買い取る。金利が下がるほど高くなり、上がれば紙くずに近づく。", mtm(-0.18, 0.03, kinri=-3), ["bond"], shop={"price": 500, "tier": 0}, maturity_years=8, on_maturity=[sell(1.0)])
X("hawaii", "ハワイの別荘", "ドルで値段がつく、8 年契約の別荘の持分。円安で大きく上がる。年に一度の休暇で、心も軽い。", mtm(-0.14, 0.04, enyasu=3), ["real_estate", "foreign"],
  lock_on_acquire={"years": 2}, modifiers=[{"stat": "stress_per_year", "op": "add", "value": -1}], shop={"price": 500, "tier": 0}, maturity_years=8, on_maturity=[sell(1.0)])
X("painting", "名画", "壁に掛けるだけで部屋が変わる。景気と物価の両方で上がるが、買い手は気まぐれだ。", mtm(-0.05, 0.20, keiki=1, inflation=2), ["luxury"],
  modifiers=[{"stat": "stress_per_year", "op": "add", "value": -1}])

# ========== 売れない ==========
A(id="job", name="仕事", cls="non_tradable", tags=["work"],
  appear={"source": "event"}, text="毎年の salary。業界によって、景気や円安で増えたり減ったりする。",
  props={"industry": "sogo", "rank": 1, "salary": 430}, prop_range={"rank": [1, 5]},
  industries={
      "sogo": {"name": "総合職", "salary": 430, "x": {"keiki": 1}, "dc": True},
      "export": {"name": "輸出メーカー", "salary": 410, "x": {"keiki": 1, "enyasu": 1}, "dc": True},
      "domestic": {"name": "内需", "salary": 380, "x": {}, "dc": False},
      "it": {"name": "IT ベンチャー", "salary": 355, "x": {"keiki": 2}, "dc": False, "promotion_mult": 1.5}},
  cashflow=[{"amount": SAL, "kind": "salary"}],
  tick=[{"if": {"cond": age(None, 49), "then": [salp(1, target="self")]}},
        salp(mul(80, {"var": "factor_last.inflation"}), target="self")])
A(id="side_job", name="副業", cls="non_tradable", tags=["work"],
  appear={"source": "event"}, text="小さな自分の仕事。毎年 1 ずつ熟成し、稼ぎが {20} ずつ増える。",
  props={"maturity": 0}, prop_range={"maturity": [0, 5]}, cashflow=[{"amount": mul(add(40, mul(P("maturity"), 20)), PRICE)}],
  tick=[prop("maturity", add=1)], quit=True)
A(id="startup", name="起業した会社", cls="non_tradable", tags=["work", "business"],
  appear={"source": "event"}, text="創業のうちは出ていくばかり。3 年ごとに育ち、上場できれば大きい。",
  props={"stage": "seed", "share": 1.0, "years_in_stage": 0},
  cashflow=[{"when": selfp(stage="seed"), "amount": -150},
            {"when": selfp(stage="growth"), "amount": mul(200, P("share"), PRICE)},
            {"when": selfp(stage="pre_ipo"), "amount": mul(500, P("share"), PRICE)}],
  tick=[prop("years_in_stage", add=1)],
  stages={"order": ["seed", "growth", "pre_ipo"], "years": 3})
A(id="friend_co", name="友人の会社", cls="non_tradable", tags=["business"],
  appear={"source": "event"}, text="毎年 12% で倒産して 0 になる。5 年たつと、毎年 12% で上場して出資の 6 倍になる。",
  props={"invested": 100, "years": 0}, tick=[prop("years", add=1)])
A(id="self_invest", name="自分への投資", cls="non_tradable", tags=["work", "study"],
  appear={"source": "event"}, text="3 年間お金を払って勉強する。終わると試験があり、67% で受かって資格になる。",
  props={"years_left": 3}, cashflow=[{"amount": -100}], tick=[prop("years_left", add=-1)])
A(id="license", name="資格", cls="non_tradable", tags=["work"],
  appear={"source": "event"}, text="持っている間、salary が 8% 高い。", props={"kind": "general"},
  modifiers=[{"stat": "salary_mult", "op": "mul", "value": 1.08}])
A(id="spouse", name="配偶者", cls="non_tradable", tags=["family"],
  appear={"source": "event"}, text="二人ぶんの生活費がかかり、65 歳から年金が入る。共働きなら 64 歳まで収入がある。片方が家を守るなら、家の中が落ち着いて毎年ストレスが下がる。",
  props={"dual": True, "salary": 200},
  cashflow=[{"when": allc(selfp(dual=True), age(None, 64)), "amount": P("salary")},
            {"when": age(65), "amount": 80, "kind": "pension"}],
  modifiers=[{"stat": "living_cost_add", "op": "add", "value": 80, "when": selfp(dual=False)},
             {"stat": "stress_per_year", "op": "add", "value": -1, "when": selfp(dual=False)},
             {"stat": "living_cost_add", "op": "add", "value": 110, "when": selfp(dual=True)}])
A(id="child", name="子供", cls="non_tradable", tags=["family"],
  appear={"source": "event"}, text="21 歳まで毎年お金がかかり、18 歳で教育費。22 歳からは学力が高いほど仕送りが増える。",
  props={"age": 0, "gakuryoku": 2, "pay_rate": 25, "edu_cost": 1000, "half_years": 0},
  prop_range={"gakuryoku": [0, 5]},
  cashflow=[{"when": selfp(age=rng(None, 21)), "amount": -100},
            {"when": selfp(age=18), "amount": mul(-1, P("edu_cost"), PRICE)},
            {"when": selfp(age=rng(22, None), half_years=0), "amount": mul(P("gakuryoku"), P("pay_rate"), PRICE)},
            {"when": selfp(age=rng(22, None), half_years=rng(1)), "amount": mul(P("gakuryoku"), P("pay_rate"), 0.5, PRICE)}],
  tick=[{"if": {"cond": selfp(age=rng(22)), "then": [prop("half_years", add=-1)]}}, prop("age", add=1)])
A(id="parents", name="実家", cls="non_tradable", tags=["family"],
  appear={"source": "start"}, text="親が暮らしている。57 歳ごろに介護、66 歳で相続が来る。",
  props={"parent_age": 48, "gifted": False}, tick=[prop("parent_age", add=1)])
A(id="pet", name="ペット", cls="non_tradable", tags=["family", "comfort"],
  appear={"source": "event"}, text="毎日の癒やし。えさ代と病院代がかかり、別れはつらい。",
  props={"age": 0}, cashflow=[{"amount": -60}], tick=[prop("age", add=1)],
  modifiers=[{"stat": "stress_per_year", "op": "add", "value": -1}])
A(id="hobby", name="趣味", cls="non_tradable", tags=["comfort"],
  appear={"source": "event"}, text="没頭できる時間。道具と会費がかかる。腕前 5 になると、仕事になることもある。",
  props={"skill": 0}, prop_range={"skill": [0, 5]}, cashflow=[{"amount": -45}], quit=True,
  tick=[chance(0.4, [prop("skill", add=1)], "腕が上がった")],
  modifiers=[{"stat": "stress_per_year", "op": "add", "value": -1}])
A(id="medical_ins", name="医療保険", cls="non_tradable", tags=["insurance"],
  appear={"source": "event", "acts": [1, 2, 3, 4]}, text="体を壊したとき、cash が減らない。医療費も 3 分の 1 ですむ。",
  cashflow=[{"amount": -40}], quit=True)
A(id="fire_ins", name="火災保険", cls="non_tradable", tags=["insurance"],
  appear={"source": "event", "acts": [1, 2, 3, 4]}, text="水害と地震の修繕費がかからなくなる。",
  cashflow=[{"amount": -30}], quit=True)

# event で手に入る、見える「印」と、続いていること。裏で flag を立てる代わりに、資産として持たせる
def T(id, name, text, tags=("ticket",), cls="non_tradable", **kw): return A(id=id, name=name, cls=cls, tags=list(tags), appear={"source": "event"}, text=text, **kw)
def stress_year(n): return {"stat": "stress_per_year", "op": "add", "value": n}
def living(n): return {"stat": "living_cost_add", "op": "add", "value": n}
def fade(y): return dict(props={"years_left": y}, tick=[prop("years_left", add=-1)], expire_when=selfp(years_left=rng(None, 0)))
T("recommend", "上司の推薦", "昇進試験に必ず受かる。1 回使うとなくなる。", ["work", "ticket"])
T("care_home_ticket", "老人ホームの予約", "施設に入るとき、毎年の費用が {50} 安くなる。")
T("ending_note", "エンディングノート", "書類も持ち物も片づいて、心が軽い。", ["comfort"], modifiers=[stress_year(-1)])
T("gym", "ジムの会員", "汗を流すと頭がすっきりする。会費がかかる。", ["comfort"], cashflow=[{"amount": -50}], modifiers=[stress_year(-1)], quit=True)
T("subsc", "見放題のサブスク", "映画も音楽も見放題。気は晴れるが、毎年の払いは続く。", ["comfort"], cashflow=[{"amount": -35}], modifiers=[stress_year(-1)], quit=True)
T("shataku", "社宅", "家賃はほとんどかからない。となりに上司が住んでいて、休日も気が抜けない。", ["work"], modifiers=[living(-100), stress_year(1)], quit=True)
T("parents_room", "実家暮らし", "家賃がかからない。小言が多く、気をつかう。", ["family"], modifiers=[living(-80), stress_year(1)], quit=True)
T("grandchild", "孫", "顔を見るだけで元気が出る。おこづかいとお祝いがかかる。", ["family"], cashflow=[{"amount": -30}], modifiers=[stress_year(-1)])
T("free_life", "仕事をしない暮らし", "salary はないが、毎日が自分の時間。やめると、次の年に求人が来る。", ["comfort"], modifiers=[stress_year(-1)], quit=True)
T("allowance", "親への仕送り", "年金だけでは暮らせない親に、毎年送る。", ["family"], cashflow=[{"amount": -50}])
T("minpaku", "民泊", "空いた部屋に旅行者を泊める。知らない人の出入りに気をつかう。", ["business"], cashflow=[{"amount": 180}], modifiers=[stress_year(1)], quit=True)
T("restaurant", "飲食店の持分", "繁盛している店の利益を、毎年分けてもらう。", ["business"], cashflow=[{"amount": 220}], **fade(12))

T("racehorse", "競走馬", "えさ代は高いが、毎年 15% で大きなレースに勝つ。走れるのは 6 年。", ["comfort", "rare"], cashflow=[{"amount": -100}], quit=True, **fade(6))
T("patent", "特許", "あなたの発明を使う会社が、毎年使用料を払う。10 年で切れる。", ["business", "rare"], cashflow=[{"amount": 260}], **fade(10))
T("royalty", "ベストセラーの印税", "書いた本が売れ続けている。15 年は入ってくる。", ["business", "rare"], cashflow=[{"amount": 150}], **fade(15))

# ========== 大金で買うもの（富裕層マーケット）==========
# price は 20 歳の物価。売れる資産は、price が最低の額で、それより多くも買える
def Z(id, price, tier, **kw): return A(id=id, appear={"source": "shop"}, shop={"price": price, "tier": tier}, **kw)
Z("office_tower", 4000, 2, name="自分のビル", cls="tradable", tags=["real_estate", "dividend", "rare"], text="一等地に建つ、自分の名前のビル。家賃が毎年たっぷり入る。",
  mtm=mtm(-0.03, 0.03, keiki=1, inflation=1), yield_=0.06, lock_on_acquire={"years": 4})
Z("oil_field", 15000, 3, name="油田", cls="tradable", tags=["commodity", "inflation_hedge", "rare"], text="海の底から石油をくみ上げる権利。物価が上がるほど、もうかる。",
  mtm=mtm(-0.07, 0.06, inflation=3, enyasu=1), yield_=0.05, lock_on_acquire={"years": 3})
Z("ball_club", 20000, 3, name="プロ野球の球団", cls="non_tradable", tags=["business", "rare"], text="勝っても負けても、毎日が楽しい。入場料とグッズの売り上げも入る。", cashflow=[{"amount": 2000}], modifiers=[stress_year(-1)])
Z("island", 100000, 4, name="自分の島", cls="non_tradable", tags=["comfort", "rare"], text="地図に名前がのる、自分だけの島。畑と海があり、お金を使う場所がない。", modifiers=[stress_year(-3), living(-400)])
Z("rocket", 300000, 4, name="月へ行くロケット", cls="non_tradable", tags=["comfort", "rare"], text="窓から、丸い地球が見える。もう、小さなことでは悩まない。", modifiers=[stress_year(-5)])

# ========== 負 ==========

T("vacant_house", "客の来ない古民家", "管理費だけがかかる。5 年たつと、町が引き取ってくれる。", ["burden"], cls="liability", cashflow=[{"amount": -40}], **fade(5))
T("bad_mark", "始末書", "大きなミスの記録。持っている間は昇進できない。", ["burden"], cls="liability", **fade(2))
T("insomnia", "不眠", "夜、眠れない。しばらく続く。", ["burden"], cls="liability", modifiers=[stress_year(1)], **fade(2))
A(id="scholarship", name="奨学金", cls="liability", tags=["debt"],
  appear={"source": "event"}, text="35 歳まで毎年返す。",
  props={"years_left": 15}, cashflow=[{"amount": -40}], tick=[prop("years_left", add=-1)],
  balance=mul(40, P("years_left")), expire_when=selfp(years_left=rng(None, 0)))
A(id="mortgage", name="住宅ローン", cls="liability", tags=["debt"],
  appear={"source": "event"}, text="25 年かけて返す。はじめの 10 年は減税がある。",
  props={"years_left": 25, "payment": 120, "rate_type": "fixed", "tax_credit_years": 10},
  cashflow=[{"amount": mul(-1, P("payment"))},
            {"when": selfp(tax_credit_years=rng(1, None)), "amount": 40}],
  tick=[prop("years_left", add=-1), prop("tax_credit_years", add=-1)],
  balance=mul(P("payment"), P("years_left")), expire_when=selfp(years_left=rng(None, 0)))
A(id="bank_loan", name="銀行ローン", cls="liability", tags=["debt"], engine_managed=True,
  appear={"source": "market"}, text="次の年から 10 年、利子こみで毎年同じくらいの額を返す。金利は時代で変わる。")
A(id="card_loan", name="カードローン", cls="liability", tags=["debt"], engine_managed=True,
  appear={"source": "market"}, text="だれでも少しだけ借りられる。金利がとても高い。3 年後に一括で返す。それまでは毎年、利子だけ払う。")

# key 名の整理（yield は Python の予約語なので yield_ で書いた）
for a in ASSETS:
    if "yield_" in a: a["yield"] = a.pop("yield_")
    a["class"] = a.pop("cls")

# 画面に出すプロパティの名前と、値の名前（ここにないプロパティは画面に出さない）
PROP_LABELS = {
    "rank": "役職", "industry": "業界", "maturity": "熟成", "stage": "ステージ", "share": "持分", "dual": "働き方", "age": "年齢",
    "gakuryoku": "学力", "pay_rate": "仕送り（学力 1 ごと）", "parent_age": "親の年齢", "gifted": "生前贈与", "skill": "腕前",
    "years_left": "残り年数", "payment": "毎年の返済", "rate_type": "金利", "location": "立地", "chiku": "築年数",
    "occupancy": "入居率", "hedged": "為替ヘッジ", "storage": "置き場所", "allocation": "運用先", "balance": "残高",
    "invested": "出資した額", "salary": "salary", "edu_cost": "教育費", "half_years": "仕送りが半分になる年数"}
PROP_VALUES = {
    "rank": {"1": "一般", "2": "主任", "3": "課長", "4": "部長", "5": "役員"},
    "gifted": {"true": "受け取った", "false": "まだ"},
    "industry": {"sogo": "総合職", "export": "輸出", "domestic": "内需", "it": "IT"},
    "stage": {"seed": "創業", "growth": "成長", "pre_ipo": "上場前"},
    "dual": {"true": "共働き", "false": "片方が家を守る"},
    "rate_type": {"fixed": "固定", "variable": "変動"},
    "location": {"station": "駅近", "suburb": "郊外", "river": "川沿い"},
    "hedged": {"true": "あり", "false": "なし"},
    "storage": {"home": "家", "bank": "貸金庫"},
    "allocation": {"index": "インデックス", "bond": "国債"}}
