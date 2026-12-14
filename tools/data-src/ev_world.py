from common import *

# 世界の出来事。持っているものや遊び方と関係なく、確率だけで起きる。1 年の event の数の上限に入れない
# 悪い出来事は、景気のよい段階（高度成長、バブルのはじめ 10 年）では起きない
W = "world"
def bad(id, name, p, text, eff, after, **kw): return E(id, name, W, text, p=p, eff=eff, after=after, cond=good(False), **kw)

bad("w_lost", "失われた 5 年", 0.006, "大きな銀行がつぶれた。会社は守りに入り、だれも投資しなくなった。専門家は、長くなると言う。",
  [shift(5, keiki=-10)], "株を持ったまま待つか、逃げるか。")
bad("w_oil", "石油ショック", 0.006, "産油国が石油を止めた。店からトイレットペーパーが消えた。",
  [shift(3, inflation=10, keiki=-5)], "物の値段が急に上がり、景気は冷える。")
bad("w_rate", "金利の急騰", 0.006, "国債が売られ、金利が跳ね上がった。",
  [shift(3, kinri=10)], "金利に弱い資産は、これから毎年大きく下がる。")
bad("w_yen", "急激な円高", 0.006, "世界の投資家が、いっせいに円を買い戻した。",
  [shift(3, enyasu=-15)], "外貨で持つものは、これから毎年大きく下がる。")
bad("w_freeze", "資産の凍結", 0.004, "朝のニュースで、政府が金融取引を止めると発表した。銀行も証券会社もシャッターを下ろしている。",
  [lock(3, target=ALL), {"cash_pct": -20}], "持っている売れる資産が、全部ロックされた。引き出せる cash も減らされた。", once=True)
bad("w_halt", "市場の閉鎖", 0.006, "大規模なシステム障害で、取引所が開かない。復旧のめどは立っていない。",
  [lock(3, target=tagged("stock")), shift(2, keiki=-5)], "株の仲間は、しばらく売れない。")
bad("w_pandemic", "感染症の流行", 0.005, "街から人が消えた。会社も店も閉まっている。",
  [shift(2, keiki=-10), saltmp(0.7, 2), st(2)], "外に出られず、気がめいる。", once=True)
bad("w_tax", "財産税", 0.004, "国の借金を返すため、一度きりの財産税がかかることになった。",
  [{"value_pct": {"target": ALL, "pct": -25}}], "売れる資産の value が、全部減った。", once=True)
bad("w_quake", "大地震", 0.005, "明け方、大きく揺れた。棚のものは全部落ち、水も電気も止まった。",
  [cash(-250), iff({"all": [has("home"), hasnt("fire_ins")]}, [cash(-500, "repair")]), st(2), shift(1, keiki=-10)], "片付けと買い直しに、まとまったお金がいる。", once=True)
bad("w_credit", "信用収縮", 0.006, "銀行が貸したお金を急いで集めはじめた。新しくは貸してくれない。",
  [mod("銀行ローンを新しく借りられない", "loan_limit_mult", 0, years=3, op="mul"), shift(2, keiki=-10)], "手元の cash が少ない人から倒れていく。")
bad("w_realestate", "不動産の総量規制", 0.005, "政府が、不動産への貸し出しに上限をかけた。買い手が消えた。",
  [{"value_pct": {"target": tagged("real_estate"), "pct": -35}}, lock(3, target=tagged("real_estate"))], "不動産の仲間は、値段が下がったうえに売れなくなった。", once=True)
bad("w_downgrade", "国の格下げ", 0.005, "国の信用が引き下げられた。安全なはずの債券が投げ売りされている。",
  [{"value_pct": {"target": tagged("bond"), "pct": -25}}, shift(2, kinri=5, enyasu=5)], "債券の仲間の value が下がった。", once=True)
E("w_tech", "技術革命", W, p=0.02, text="新しい技術が、世界の働き方をいっぺんに変えた。",
  eff=[shift(3, keiki=5)], after="会社の業績は、しばらく上向きそうだ。")
E("w_calm", "物価の落ち着き", W, p=0.02, text="豊作と安い石油で、物の値段が落ち着いてきた。",
  eff=[shift(3, inflation=-5)], after="しばらくは、生活費の上がりがゆるむ。")
