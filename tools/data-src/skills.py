from dsl import *

SKILLS = []
def S(id, name, group, text, mods=None, on_acquire=None, boss=False, source=None):
    s = {"id": id, "name": name, "group": group, "boss": boss, "text": text, "modifiers": mods or []}
    if source: s["source"] = source
    if on_acquire: s["on_acquire"] = on_acquire
    SKILLS.append(s)
def M(stat, value, op="add", when=None, **f):
    m = {"stat": stat, "op": op, "value": value}
    if when: m["when"] = when
    if f: m["filter"] = f
    return m

# 節約
S("frugal", "節約家", "節約", "生活費 −10%", [M("living_cost_mult", 0.9, "mul")])
S("minimalist", "ミニマリスト", "節約", "売れない資産が 3 つ以下なら生活費 −15%",
  [M("living_cost_mult", 0.85, "mul", when={"count_class": {"non_tradable": rng(None, 3)}})])
S("home_cook", "自炊派", "節約", "ストレスで増える生活費が半分", [M("stress_living_cost_mult", 0.5, "mul")])
S("poikatsu", "ポイ活", "節約", "生活費が下がる event の効果が 2 倍", [M("event_effect_mult", 2, "mul", effect="living_cost_down")])
# 複利
S("compound", "複利の魔法", "複利", "上がった年、上がり幅が持った年数 × 1.5% 大きくなる（30 年まで）",
  [M("gain_mult_per_held_year", 0.015, cap_years=30)])
S("auto_invest", "積立", "複利", "毎年 salary の 10% で、決めた資産を自動で買う", [M("auto_invest_salary_ratio", 0.10)])
S("dollar_cost", "ドルコスト", "複利", "景気が −10% 以下だった次の年は、積立が 2 倍",
  [M("auto_invest_mult", 2, "mul", when=lastf(keiki=rng(None, -10)))])
S("div_aristocrat", "配当貴族", "複利", "配当 3% 以上の資産は、持った年数 × 0.3% 配当が増える（+2% まで）",
  [M("yield_add_per_held_year", 0.003, min_yield=0.03, cap=0.02)])
S("fi", "経済的自立", "複利", "配当・利子（65 歳からは年金も）が生活費の半分以上なら生活費 −15%",
  [M("living_cost_mult", 0.85, "mul", when={"passive_income_ratio": rng(0.5)})])
# メンタル
S("steel_mind", "鋼のメンタル", "メンタル", "資産が大きく減っても、ストレスが上がらない", [M("stress_gain_mult", 0, "mul", src="crash")])
S("crash_hunter", "暴落ハンター", "メンタル", "景気が −15% まで落ちた次の年に買った分は、その年の決算で +20%",
  [M("new_buy_bonus", 0.20, when=lastf(keiki=rng(None, -15)))])
S("stop_loss", "損切り上手", "メンタル", "ロック中の資産を value の半分で売れる", [M("locked_sell_ratio", 0.5, "max")])
S("positive", "ポジティブ", "メンタル", "毎年ストレス −1", [M("stress_per_year", -1)])
# 借金
S("debt_master", "借金上手", "借金", "銀行ローンの金利が半分", [M("loan_rate_mult", 0.5, "mul")])
S("bank_friend", "銀行との付き合い", "借金", "銀行ローンの枠が 2 倍", [M("loan_limit_mult", 2, "mul")])
S("credit", "信用力", "借金", "カードローンの枠 {100} → {300}、金利 15% → 10%",
  [M("card_loan_limit", 300, "max"), M("card_loan_rate", 0.10, "min")])
# 情報
S("eye", "目利き", "情報", "Market の候補が 3 つから 4 つ", [M("market_offer_count", 1)])
S("newspaper", "新聞好き", "情報", "Market のとき、今年の景気の 2d6 の目だけ先に見える",
  [M("preview_factor", "keiki", "set")])
S("insider", "業界通", "情報", "仕事と同じ業界の株（社員持株会、成長株）は景気の倍率 +1",
  [M("exposure_add", 1, factor="keiki", asset_ids=["espp", "growth"])])
S("realtor_eye", "不動産屋の目", "情報", "投資物件の空室と滞納の event が来ない",
  [M("event_weight_mult", 0, "mul", event_ids=["rental_vacancy", "rental_arrears"])])
S("inflation_fighter", "インフレ・ファイター", "情報", "インフレ +10% 以上の年、金と物価連動債の上がりが 2 倍",
  [M("gain_mult", 2, "mul", when={"factor_this_year": {"inflation": rng(10)}}, asset_ids=["gold", "tips"])])
# 仕事
S("climber", "出世頭", "仕事", "昇進の salary アップが 2 倍", [M("promotion_salary_mult", 2, "mul")])
S("job_hopper", "転職上手", "仕事", "転職しても段階が下がらない", [M("keep_rank_on_job_change", True, "set")])
S("side_hustler", "副業の鬼", "仕事", "副業の熟成が 2 倍速", [M("prop_gain_mult", 2, "mul", asset_ids=["side_job"], key="maturity")])
S("lifelong", "生涯現役", "仕事", "65 歳を過ぎても仕事を続けられる（salary 半分、毎年ストレス +1）",
  [M("work_after_65", {"salary_mult": 0.5, "stress_per_year": 1}, "set")])
S("pension_wise", "年金上手", "仕事", "年金を 70 歳からにでき、そのとき年金 ×1.4",
  [M("pension_option", {"start_age": 70, "mult": 1.4}, "set")])
S("charmer", "人たらし", "仕事", "人間関係の event でストレスが上がらない",
  [M("stress_gain_mult", 0, "mul", src="relationship")])
# 家族
S("edu_parent", "教育熱心", "家族", "子供の学力が上がる event の効果 +1",
  [M("prop_gain_add", 1, asset_ids=["child"], key="gakuryoku")])
S("doting", "子煩悩", "家族", "子供がいる年はストレス −1", [M("stress_per_year", -1, when=has("child"))])
S("filial", "親孝行", "家族", "介護の費用が半分",
  [M("event_effect_mult", 0.5, "mul", effect="care_cost")])
# 健康・住まい
S("health_nut", "健康オタク", "健康", "体を壊すのはストレス 9 から", [M("health_break_threshold", 9, "max")])
S("diy", "DIY 好き", "住まい", "家の修繕費が半分。持ち家でくつろぐ出来事「自分の城」（ストレス −2）が、2 倍起きやすくなる",
  [M("event_effect_mult", 0.5, "mul", effect="repair_cost"), M("event_weight_mult", 2, "mul", event_ids=["home_castle"])])
# boss
S("fire", "FIRE 宣言", "boss", "仕事を手放す。ストレスが 0 になり、以後は上がり方が半分。生活費 −20%",
  [M("stress_gain_mult", 0.5, "mul"), M("living_cost_mult", 0.8, "mul")],
  on_acquire=[lose({"asset": "job"}), gain("free_life"), setstress(0)], boss=True)
S("entrepreneur", "起業家精神", "boss", "起業した会社を持つ（副業があれば会社に変わる）。ステージが 1 年早く進む",
  [M("stage_years_add", -1, asset_ids=["startup"])],
  on_acquire=[iff(has("side_job"), [replace("startup", target={"asset": "side_job"})], [gain("startup")])], boss=True)
S("all_in", "一点集中", "boss", "売れる資産が 1 種類だけなら、その value の動きが 1.5 倍（上も下も）",
  [M("value_change_mult", 1.5, "mul", when={"tradable_kinds": rng(None, 1)})], boss=True)
S("investor_eye", "投資家の眼", "boss", "Market の候補が 5 つ。毎年 1 つ、ロック中の資産を value で売れる",
  [M("market_offer_count", 2), M("locked_sell_ratio", 1.0, "max", per_year=1)], boss=True)

# event だけでもらえるもの（年齢でもらうスキルの候補には出ない）
def G(id, name, group, text, mods): S(id, name, group, text, mods, source="event")
def worth(asset, lo): return {"asset_worth": {"asset": asset, "range": rng(lo)}}
G("grit", "根性", "仕事", "体を壊すストレスの値が 1 高くなる", [M("health_break_threshold", 1)])
G("habit", "健康習慣", "健康", "体を壊すストレスの値が 2 高くなる", [M("health_break_threshold", 2)])
G("network", "人脈", "仕事", "転職したときの salary が、さらに 15% 上がる", [M("job_change_salary_pct", 15)])
G("english", "英語力", "仕事", "salary ＋6%", [M("salary_mult", 1.06, "mul")])
G("house_eye", "住まいの目利き", "住まい", "家を買うとき {300} 安くなる。修繕費 −30%", [M("event_effect_mult", 0.7, "mul", effect="repair_cost")])
G("light", "身軽な一人暮らし", "節約", "配偶者も子供もいない年は、生活費 −8%",
  [M("living_cost_mult", 0.92, "mul", when={"all": [hasnt("spouse"), hasnt("child")]})])
G("skeptic", "疑う目", "情報", "詐欺の event が来ない", [M("event_weight_mult", 0, "mul", event_ids=["life_sns_fraud", "life_phone_fraud", "ch_unlisted", "ch_ico"])])
G("yutai", "優待生活", "複利", "高配当株を {400} 以上持つ年は、生活費 −12%",
  [M("living_cost_mult", 0.88, "mul", when=worth("high_div", 400))])
G("landlord", "大家の信用", "複利", "投資物件を {500} 以上持つ年は、銀行ローンの枠が 2 倍、金利 −30%",
  [M("loan_limit_mult", 2, "mul", when=worth("rental", 500)), M("loan_rate_mult", 0.7, "mul", when=worth("rental", 500))])
G("shareholder", "長期の株主", "複利", "インデックス投信を {600} 以上持つ年は、毎年ストレス −1。資産が大きく減ってもストレスが上がらない",
  [M("stress_per_year", -1, when=worth("index_fund", 600)), M("stress_gain_mult", 0, "mul", src="crash")])
G("gold_owner", "金庫番", "複利", "金を {300} 以上持つ年は、生活費 −6%", [M("living_cost_mult", 0.94, "mul", when=worth("gold", 300))])
G("longevity", "健康長寿", "健康", "医療費の event が来ない", [M("event_weight_mult", 0, "mul", event_ids=["life_medical_bill"])])

# 時代を当てた人の力。合う年だけ強く、その時代の限定の資産と組み合わせると、もっと強い
def boom(id, name, cond, rare, rare_name, **f):
    w = {"factor_this_year": f}
    G(id, name, "相場", f"{cond}の年、value の上がり幅が 1.3 倍。{rare_name}なら 3.5 倍",
      [M("gain_mult", 1.3, "mul", when=w), M("gain_mult", 3.5 / 1.3, "mul", when=w, asset_ids=[rare])])
boom("wave_rider", "波乗り", "景気 +10% 以上", "prime_land", "都心の一等地", keiki=rng(10))
boom("bear_king", "売り方の帝王", "景気 −10% 以下", "short_fund", "空売りファンド", keiki=rng(None, -10))
boom("rate_wizard", "金利の魔術師", "金利 −5% 以下", "perpetual", "永久国債", kinri=rng(None, -5))
boom("yen_child", "円安の申し子", "円安 +5% 以上", "hawaii", "ハワイの別荘", enyasu=rng(5))
boom("price_guard", "物価の番人", "インフレ +5% 以上", "gold_bar", "金塊", inflation=rng(5))
G("speculator", "相場師", "相場", "売れる資産ぜんぶの値動きが 1.3 倍（上も下も）", [M("value_change_mult", 1.3, "mul")])
G("seer", "千里眼", "情報", "Market の候補が 3 つ増える", [M("market_offer_count", 3)])
G("tycoon", "仕事の鬼", "仕事", "salary ＋25%。毎年ストレス +1", [M("salary_mult", 1.25, "mul"), M("stress_per_year", 1)])
G("hermit", "隠者", "節約", "生活費 −25%。salary −20%", [M("living_cost_mult", 0.75, "mul"), M("salary_mult", 0.8, "mul")])

# 大金で買うもの（富裕層マーケット）。price は 20 歳の物価。tier ごとに 1 つずつ並ぶ
def B(id, name, price, tier, text, mods):
    S(id, name, "特別", text, mods, source="shop")
    SKILLS[-1]["shop"] = {"price": price, "tier": tier}
B("secretary", "専属の秘書", 1000, 1, "毎年ストレス −1", [M("stress_per_year", -1)])
B("home_doctor", "専属の医師", 800, 1, "体を壊すストレスの値が 2 高くなる。ストレスで増える生活費が半分", [M("health_break_threshold", 2), M("stress_living_cost_mult", 0.5, "mul")])
B("researcher", "お抱えの調査員", 800, 1, "Market の候補が 2 つ増える", [M("market_offer_count", 2)])
B("futurist", "未来学者の顧問", 1000, 1, "次の時代が何か、時代の画面で分かる", [M("preview_era", True, "set")])
B("private_bank", "プライベートバンク", 3000, 2, "銀行ローンの枠が 3 倍、金利が半分", [M("loan_limit_mult", 3, "mul"), M("loan_rate_mult", 0.5, "mul")])
B("fund_manager", "専属のファンドマネージャー", 4000, 2, "value の上がり幅が 1.25 倍", [M("gain_mult", 1.25, "mul")])
B("hedge_desk", "守りの専門チーム", 4000, 2, "value の下がり幅が 4 割小さくなる", [M("loss_mult", 0.6, "mul")])
B("foundation", "自分の財団", 12000, 3, "生活費 −35%。毎年ストレス −1", [M("living_cost_mult", 0.65, "mul"), M("stress_per_year", -1)])
B("trading_system", "自動売買システム", 20000, 3, "value の上がり幅が 1.3 倍、下がり幅が 2 割小さくなる", [M("gain_mult", 1.3, "mul"), M("loss_mult", 0.8, "mul")])
B("world_network", "世界を動かす人脈", 100000, 4, "value の上がり幅が 1.5 倍、下がり幅が半分", [M("gain_mult", 1.5, "mul"), M("loss_mult", 0.5, "mul")])
