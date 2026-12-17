# 資産。中身（投資先・店・仕事など）は AI が期ごとに作るので、ここにはエンジンが持つ借金だけを置く
ASSETS = []
def A(**kw):
    ASSETS.append(kw)

A(id="bank_loan", name="銀行ローン", cls="liability", tags=["debt"], engine_managed=True,
  appear={"source": "market"}, text="次の年から 10 年、利子こみで毎年同じくらいの額を返す。金利は時代で変わる。")
A(id="card_loan", name="カードローン", cls="liability", tags=["debt"], engine_managed=True,
  appear={"source": "market"}, text="だれでも少しだけ借りられる。金利がとても高い。3 年後に一括で返す。それまでは毎年、利子だけ払う。")

for a in ASSETS:
    a["class"] = a.pop("cls")

# 画面に出すプロパティの名前と、値の名前（ここにないプロパティは画面に出さない）
PROP_LABELS = {"years_left": "残り年数", "payment": "毎年の返済", "balance": "残高", "salary": "salary"}
# 20 歳の物価で持っている額。画面には今の物価で出す
PROP_MONEY = []
PROP_VALUES = {}
