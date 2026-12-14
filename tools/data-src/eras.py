# 時代。期（15 年）ごとに 1 つ。同じ人生に同じ時代は 2 度来ない
# phases：期の何年目（0〜14）から、どの偏りになるか。偏りは毎年かならず、2d6 の表の値に足す（%）
# crash：その段階で、毎年大暴落（景気がさらに −15%）が起きる確率。書かなければ起きない。good：景気のよい段階。悪い出来事（world の悪いもの、リストラなど）は起きない
ERAS = []
def bias(keiki=0, kinri=0, enyasu=0, inflation=0): return {"keiki": keiki, "kinri": kinri, "enyasu": enyasu, "inflation": inflation}
def P(from_, name, b, crash=None, good=False): return {"from": from_, "name": name, "bias": b, **({"crash": crash} if crash else {}), "good": good}
# first：第 1 期はいつもこの時代（1 つだけ）
def ERA(id, text, hint, deposit, loan, phases, first=False): ERAS.append({"id": id, "text": text, "hint": hint, "deposit": deposit, "loan": loan, "phases": phases, **({"first": True} if first else {})})

ERA("高度成長", "作れば売れる。会社も salary も伸びる。お金を借りたい人が多く、金利は上がり続ける。",
    "株と土地の時代。国債のように金利で値下がりするものは、15 年かけて大きく減る。", 0.01, 1.5,
    [P(0, "ずっと", bias(keiki=10, kinri=5), good=True)], first=True)
ERA("デフレ", "物が売れず、値段も salary も下がっていく。会社はお金をため込み、だれも借りない。",
    "株は持っているだけで減っていく。国債と現金が強い。リストラに備えたい。", 0.0, 1.0,
    [P(0, "ずっと", bias(keiki=-10, kinri=-5, enyasu=-10, inflation=-5))])
ERA("インフレ", "物の値段が毎年上がる。salary は遅れてしか上がらない。中央銀行は金利を上げ続ける。",
    "現金と国債は溶ける。金と物価連動債だけが物価についていく。景気は悪い。", 0.01, 2.0,
    [P(0, "ずっと", bias(keiki=-5, kinri=10, inflation=5))])
ERA("バブル", "株も土地も、上がるから買う、買うから上がる。だれもがこの先も続くと信じている。",
    "最初の 10 年はよく増え、悪い出来事も起きない。最後の 5 年は崩れ、大暴落（景気がさらに −15%）も来る。いつ降りるかがすべて。", 0.0, 1.0,
    [P(0, "ふくらむ 10 年", bias(keiki=10), good=True), P(10, "はじける 5 年", bias(keiki=-15, kinri=-5), 0.25)])
ERA("金融緩和", "中央銀行がお金を刷り、金利は下がり続ける。景気はよくならず、円はじわじわ安くなる。",
    "金利が下がると上がる資産（REIT、国債、高配当株）の時代。預金は増えない。借金は安い。", 0.0, 0.5,
    [P(0, "ずっと", bias(keiki=-5, kinri=-10, enyasu=5))])
ERA("円安", "円の値打ちが下がり続ける。輸入品が高くなり、国内の景気は冷える。",
    "外貨で持つものが強い。国内の株だけだと置いていかれる。", 0.0, 1.0,
    [P(0, "ずっと", bias(keiki=-5, enyasu=10, inflation=5))])

# 期のはじめに、時代の説明と一緒に 1 画面で出す。年齢についてのひとこと
ACTS = [
    {"title": "社会人になる", "text": "20 歳。持っているのは、少しの cash と、たっぷりの時間。給料の使い道を、初めて自分で決める。"},
    {"title": "働き盛り", "text": "35 歳。同期の顔ぶれも、暮らしぶりも、ばらばらになってきた。家、子供、昇進。大きなお金が動く 15 年が始まる。"},
    {"title": "人生の折り返し", "text": "50 歳。残りの年数を数えるようになった。salary がある年は、あと 15 回。1 億円まで、あといくらか。"},
    {"title": "老後が始まる", "text": "65 歳。明日から salary はない。ここからは、持っている資産に働いてもらう。80 歳まで歩ききる。"}]
