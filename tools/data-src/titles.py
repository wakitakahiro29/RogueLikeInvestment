from dsl import *

# 称号 ＝ 前半（終わり方）＋ 後半（生き方）
# 前半は上から順に見て、最初に当てはまったもの。後半は当てはまったもののうち rarity がいちばん大きいもの
# timing: "end" は人生の終わりに判定。"ever" は毎年の決算のあとに判定し、一度でも当てはまれば取れる
ENDINGS, LIVES = [], []
def END(id, name, cond): ENDINGS.append({"id": id, "name": name, "cond": cond})
def L(id, name, group, rarity, text, cond, timing="end"):
    LIVES.append({"id": id, "name": name, "group": group, "rarity": rarity, "timing": timing, "text": text, "cond": cond})
def reached(v=True): return {"reached": v}
def bankrupt(v=True): return {"bankrupt": v}
def share(asset, lo): return {"asset_share": {"asset": asset, "range": rng(lo)}}

END("flash", "あっという間の", allc(reached(), age(None, 44)))
END("prime", "働き盛りの", allc(reached(), age(45, 54)))
END("steady", "こつこつ型の", allc(reached(), age(55, 64)))
END("late", "大器晩成の", reached())
END("young", "若気の至りの", allc(bankrupt(), age(None, 29)))
END("halfway", "志半ばの", allc(bankrupt(), age(30, 49)))
END("almost", "あと一歩の", allc(bankrupt(), age(50, 64)))
END("old", "老後に力尽きた", bankrupt())
END("calm", "穏やかに暮らした", bankrupt(False))

L("founder", "上場企業の創業者", "event", 90, "起業した会社が上場した", counter("ipo", 1))
L("redevelop", "再開発成金", "event", 80, "再開発か地上げで家か土地を売った", counter("redevelop", 1))
L("lottery", "宝くじ長者", "event", 100, "宝くじが当たった", counter("lottery", 1))
L("edu", "教育熱心な親", "event", 70, "子供 2 人とも学力 5", has("child", count=rng(2), gakuryoku=rng(5)), "ever")
L("president", "会社の役員", "event", 45, "仕事で役員になった", has("job", rank=rng(5)), "ever")
L("hopper", "転職の達人", "event", 65, "転職 4 回以上", counter("job_change", 4))
L("world", "世界を見た人", "event", 40, "世界一周に行った", counter("world_trip", 1))
L("burnout", "燃え尽きた人", "event", 50, "燃え尽きが 2 回", counter("burnout", 2))
L("fraud", "詐欺のカモ", "event", 55, "詐欺に 2 回乗った", counter("fraud", 2))
L("giver", "みんなに愛された人", "event", 46, "寄付・ボランティア・贈り物を 2 回以上", counter("giving", 2))
L("family", "家族思い", "event", 48, "家族の event でストレスを 15 回下げた", counter("stress_down.family", 15))
L("working", "生涯現役", "event", 72, "75 歳まで salary をもらった", allc(age(75), has("job")), "ever")
L("landlord", "大家さん", "資産", 42, "投資物件を 3 つ以上持って終わる", has("rental", count=rng(3)))
L("land", "地主", "資産", 60, "土地と持ち家を両方持って終わる", {"all": [has("land"), has("home")]})
L("index", "インデックスの申し子", "資産", 30, "総資産の 8 割以上がインデックス投信", share("index_fund", 0.8))
L("gold", "金の亡者", "資産", 35, "総資産の半分以上が金", share("gold", 0.5))
L("dividend", "配当生活者", "資産", 20, "配当・利子が生活費を超えた年がある", allc(age(None, 64), {"passive_income_ratio": rng(1)}), "ever")
L("crypto", "暗号資産の夢追い人", "資産", 85, "暗号資産の value が買った値段の 10 倍になった", has("crypto", value_ratio=rng(10)), "ever")
L("knockin", "仕組債の被害者", "資産", 62, "ノックインを 2 回", counter("knock_in", 2))
L("bankbest", "窓口のお得意様", "資産", 25, "仕組債を 3 回以上買った", counter("buy.structured", 3))
L("company", "会社と一蓮托生", "資産", 58, "社員持株会を 30 年持った", has("espp", held_years=rng(30)), "ever")
L("fire", "FIRE 達成者", "スキル", 52, "FIRE 宣言を取って 1 億に届いた", allc(reached(), skill("fire")))
L("debt", "借金王", "スキル", 44, "銀行ローンを枠いっぱい借りた年が 10 年以上", counter("loan_max_years", 10))
L("allin", "一点突破の勇者", "スキル", 54, "一点集中を取って 1 億に届いた", allc(reached(), skill("all_in")))
L("frugal", "節約の鬼", "スキル", 75, "節約家・ミニマリスト・自炊派を全部取った", {"all": [skill("frugal"), skill("minimalist"), skill("home_cook")]})
L("club_owner", "球団オーナー", "大金", 82, "プロ野球の球団を買った", counter("gain.ball_club", 1))
L("giver_big", "名前を残した人", "大金", 81, "自分の財団を作った", skill("foundation"))
L("island", "島の主", "大金", 92, "自分の島を買った", counter("gain.island", 1))
L("moon", "月へ行った人", "大金", 98, "月へ行くロケットを買った", counter("gain.rocket", 1))
L("alone", "孤高の投資家", "生き方", 28, "結婚も子供もなく 1 億に届いた",
  allc(reached(), {"not": {"any": [counter("gain.spouse", 1), counter("gain.child", 1)]}}))
L("happy", "幸せ者", "生き方", 47, "幸福度 9 以上で、破産せずに終わる", allc(bankrupt(False), {"happy": rng(9)}))
L("miser", "さびしい大金持ち", "生き方", 49, "幸福度 2 以下で 1 億に届いた", allc(reached(), {"happy": rng(None, 2)}))
L("ordinary", "平凡な会社員", "—", 0, "どれにも当てはまらない", {})
