# 称号 ＝ 前半（終わり方）＋ 後半（生き方）
# 前半は上から順に見て、最初に当てはまったもの。後半は当てはまったもののうち rarity がいちばん大きいもの
# timing: "end" は人生の終わりに判定。"ever" は毎年の決算のあとに判定し、一度でも当てはまれば取れる
# 中身（資産やスキル）は AI が作るので、id を名指しする称号は作らない
ENDINGS, LIVES = [], []
def END(id, name, cond): ENDINGS.append({"id": id, "name": name, "cond": cond})
def L(id, name, group, rarity, text, cond, timing="end"):
    LIVES.append({"id": id, "name": name, "group": group, "rarity": rarity, "timing": timing, "text": text, "cond": cond})
def rng(lo=None, hi=None): return {k: v for k, v in (("min", lo), ("max", hi)) if v is not None}
def age(lo=None, hi=None): return {"age": rng(lo, hi)}
def allc(*c):
    out = {}
    for x in c: out.update(x)
    return out
def reached(v=True): return {"reached": v}
def bankrupt(v=True): return {"bankrupt": v}

END("flash", "あっという間に夢をかなえた", allc(reached(), age(None, 34)))
END("prime", "働き盛りに夢をかなえた", allc(reached(), age(35, 44)))
END("steady", "こつこつ夢をかなえた", allc(reached(), age(45, 54)))
END("late", "ぎりぎりで夢をかなえた", reached())
END("young", "若気の至りの", allc(bankrupt(), age(None, 29)))
END("halfway", "志半ばの", allc(bankrupt(), age(30, 44)))
END("almost", "あと一歩の", bankrupt())
END("calm", "夢の途中の", bankrupt(False))

L("dividend", "配当生活者", "お金", 40, "配当・利子が生活費を超えた年がある", {"passive_income_ratio": rng(1)}, "ever")
L("debt", "借金王", "お金", 44, "銀行ローンを枠いっぱい借りた年が 5 年以上", {"counter": {"loan_max_years": rng(5)}})
L("rich", "現金の山", "お金", 35, "cash を 1 億円以上持って終わる", {"cash": rng(10000)})
L("many", "目利きの投資家", "お金", 30, "値動きする資産を 5 種類以上持って終わる", {"tradable_kinds": rng(5)})
L("zen", "ストレス知らず", "暮らし", 25, "ストレス 0 で終わる", {"stress": rng(None, 0)})
L("burn", "燃えつきかけた人", "暮らし", 20, "ストレス 8 以上で終わる", {"stress": rng(8)})
L("ordinary", "ふつうの人", "—", 0, "どれにも当てはまらない", {})
