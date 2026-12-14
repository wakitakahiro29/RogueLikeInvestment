from common import *

M = "milestone"

E("ms_job", "就職", M, age_at=20,
  text="春。スーツに袖を通す。会社によって salary の揺れ方が違う。波が大きいほど、よい時代に大きく伸びる。",
  eff=[gain("scholarship"), st(1)],
  opts=[
    O("総合職", [gain("job", industry="sogo", salary=mul(430, PRICE), rank=1), gain("dc", value=0)],
      "大きな会社の総合職。景気がよければ salary も上がる。会社の DC も始まった。"),
    O("輸出メーカー", [gain("job", industry="export", salary=mul(410, PRICE), rank=1), gain("dc", value=0)],
      "輸出メーカーに入った。円安の年は、会社も salary も元気になる。"),
    O("内需の会社", [gain("job", industry="domestic", salary=mul(380, PRICE), rank=1)],
      "地味だが安定した会社。景気が悪くても salary はあまり変わらない。"),
    O("IT ベンチャー", [gain("job", industry="it", salary=mul(355, PRICE), rank=1)],
      "小さな IT ベンチャー。景気の波を 2 倍で受けるが、昇進は早い。会社がつぶれることもある。")])

E("ms_marriage", "結婚", M, age_at=27,
  text="長く付き合ってきた人がいる。結婚すると二人ぶんの生活費がかかる。そのかわり、共働きなら毎年 {200} の収入、片方が家を守るなら毎年ストレス −1。どちらにするかは、次に決める。",
  opts=[
    O("式を挙げる", [cash(-300), st(-1), q("fu_spouse_style")],
      "盛大な式になった。財布は軽くなったが、気持ちは晴れやかだ。"),
    O("地味婚にする", [cash(-100), q("fu_spouse_style")],
      "家族だけで食事会をした。浮いたお金は、二人の暮らしに回す。"),
    O("結婚しない", [],
      "一人で生きていくと決めた。身軽さは、それだけで一つの資産だ。")])

E("ms_children", "子供", M, age_at=34,
  text="家族を増やすかどうか。子供はお金がかかるが、22 歳を過ぎると支えてくれる。",
  opts=[
    O("1 人", [gain("child"), q("fu_edu_insurance")], "元気な子が生まれた。これから 22 年、毎年の出費が増える。"),
    O("2 人", [gain("child"), later(2, [gain("child")], "2 人目が生まれた。"), q("fu_edu_insurance")],
      "1 人目が生まれた。2 年後にはもう 1 人来る予定だ。"),
    O("持たない", [], "子供は持たないと決めた。そのぶん、時間とお金は自分たちに使える。")])

E("ms_house", "家", M, age_at=42,
  text="家賃を払い続けるか、家を買うか。買った家は死ぬまで売れないが、家賃は浮く。",
  opts=[
    O("駅近の家を買う", [cash(-800), iff(skill("house_eye"), [cash(300)]), gain("home", value=3900, paid=3900, location="station"),
                       gain("mortgage", paid=-3100, payment=mul(150, PRICE)), q("fu_mortgage_type")],
      "駅から歩いて 5 分。高かったが、この立地はいつか化けるかもしれない。"),
    O("郊外の家を買う", [cash(-600), iff(skill("house_eye"), [cash(300)]), gain("home", value=3000, paid=3000, location="suburb"),
                       gain("mortgage", paid=-2400, payment=mul(120, PRICE)), q("fu_mortgage_type")],
      "郊外の一軒家。庭がある。通勤は少し長くなった。"),
    O("川沿いの家を買う", [cash(-500), iff(skill("house_eye"), [cash(300)]), gain("home", value=2400, paid=2400, location="river"),
                        gain("mortgage", paid=-1900, payment=mul(95, PRICE)), q("fu_mortgage_type")],
      "川の見える安い家。眺めはいいが、大雨の日は少し怖い。"),
    O("賃貸のまま", [], "身軽な賃貸を続ける。家賃は払い続けるが、どこへでも行ける。"),
    O("実家に戻る", [gain("parents_room")],
      "実家に戻った。生活費はぐっと下がったが、毎日少しずつ気をつかう。", cond=hasnt("parents_room"))])

E("ms_career", "キャリアの岐路", M, age_at=49,
  text="会社での立ち位置が決まる年。上を目指すか、腕で生きるか、外に出るか。",
  opts=[
    O("管理職になる", promote() + [st(2)],
      "部下が増えた。salary は上がったが、眠れない夜も増えた。", cond=has("job", rank=rng(None, 4))),
    O("専門職を選ぶ", [salp(3.5, target=JOB)], "現場に残る道を選んだ。salary は少し上がり、心は穏やかだ。", cond=has("job")),
    O("早期退職する", [cash(mul(SAL, 2)), lose(JOB)],
      "割増の退職金を受け取って会社を出た。来年からは、次の仕事を探してもいいし、探さなくてもいい。", cond=has("job")),
    O("独立する", [iff(has("side_job"), [replace("startup", target={"asset": "side_job"})], [gain("startup")]), lose(JOB)],
      "看板を掲げた。会社の名刺はもうない。", cond=anyc(has("side_job"), has("license"))),
    O("また会社で働く", [lose({"asset": "free_life"}), new_job(340, 2)], "50 を前に、もう一度名刺を持った。", cond=has("free_life"))])

E("ms_care", "親の介護", M, age_at=57,
  text="親が一人で暮らすのが難しくなってきた。誰が、どう支えるか。",
  opts=[
    O("自分で介護する", [rep(5, [cash(-80, "care"), st(1)])], "週末は実家に通う日々が始まった。お金より、体がきつい。"),
    O("施設に入ってもらう", [rep(5, [cash(-200, "care")])], "いい施設が見つかった。費用は重いが、親は安心して暮らしている。"),
    O("兄弟に任せる", [prop("gifted", set=True, target={"asset": "parents"}), st(1)],
      "兄弟に頭を下げて任せた。そのぶん、相続でもらえるものは半分になる。", cond=has("parents", gifted=False))])

E("ms_retire", "定年", M, age_at=64,
  text="定年の日が来た。退職金を受け取る。ここから先をどう働くか。",
  eff=[iff(has("job"), [cash(mul(SAL, 2.5))])],
  opts=[
    O("再雇用で 70 歳まで働く", [saltmp(0.5, 6), setflag("work_until", 70), st(1)],
      "同じ机で、半分の salary で働き続ける。肩書きはなくなった。", cond=has("job")),
    O("引退する", [lose(JOB), st(-4)], "長い仕事人生が終わった。明日から目覚ましはいらない。")])

E("ms_old_home", "老後の住まい", M, age_at=72,
  text="体が少しずつ言うことを聞かなくなってきた。どこで老後を過ごすか。",
  opts=[
    O("今の家に住み続ける", [], "慣れた家がいちばん落ち着く。"),
    O("家を売って施設に入る", [sell(1.0, of="bought", target={"asset": "home"}), iff(has("care_home_ticket"), [lc(80)], [lc(130)]), st(-4)],
      "家を買った値段で手放し、施設に移った。毎月の費用はかかるが、何かあっても安心だ。", cond=has("home", bank_owned=False)),
    O("子供と同居する", [lc(-60), st(2)], "子供の家に移った。にぎやかだが、少し気をつかう。", cond=has("child", gakuryoku=rng(3)))])

E("ms_inherit", "相続", M, age_at=66,
  text="親を見送った。遺してくれたものを、どう受け取るか決める。",
  opts=[
    O("お金で受け取る", [iff(has("parents", gifted=True), [cash(350)], [cash(700)]), lose({"asset": "parents"})], "相続の手続きが終わった。"),
    O("親の家を受け取る", [gain("home", value=mul(1500, PRICE), paid=0, location="suburb"), lose({"asset": "parents"})],
      "親の家を受け継いだ。思い出の詰まった家だ。", cond=allc(hasnt("home"), has("parents", gifted=False)))])

E("ms_last", "人生の締めくくり", M, age_at=79,
  text="ここまで来た。最後の 1 年を、どう使うか。",
  opts=[
    O("夢だった旅に出る", [cash(-500), st(-5, "travel"), cnt("world_trip")], "朝日の昇る海を見た。これでもう、思い残すことはない。"),
    O("世話になった人に贈る", [cash(-500), st(-5), cnt("giving", 2)], "一人ひとりに手紙を書き、少しずつ贈り物をした。"),
    O("いつもどおりに過ごす", [], "朝起きて、お茶をいれる。いつもの 1 年だ。")])

# ---------- 続きの event（節目などから呼ばれる。山には入らない）----------
F = "followup"
E("fu_spouse_style", "共働きにする？", F,
  text="これからの働き方を二人で話し合う。あとから変えられることもある。",
  opts=[
    O("共働き", [gain("spouse", dual=True)], "二人とも働き続ける。家計は楽だが、家の中は少し慌ただしい。"),
    O("片方が家を守る", [gain("spouse", dual=False)], "片方が家を守ることにした。収入は増えないが、家に帰るとほっとする。")])
E("fu_edu_insurance", "学資保険の勧誘", F,
  text="保険の営業が来た。毎年 {60} 払えば、18 年後に {1150} になって戻ってくるという。",
  opts=[
    O("入る", [gain("edu_insurance", value=0)], "学資保険に入った。18 年間、解約しなければ確実に増える。"),
    O("入らない", [], "自分で積み立てることにした。")])
E("fu_mortgage_type", "金利のタイプ", F,
  text="住宅ローンの金利を選ぶ。変動は返済が 30 安いが、インフレの時代に来る「変動金利の上昇」で毎年の返済が 100 増える。",
  opts=[
    O("固定金利", [prop("rate_type", set="fixed", target={"asset": "mortgage"})], "返済額はずっと同じ。金利が上がっても眠れる。"),
    O("変動金利", [prop("rate_type", set="variable", target={"asset": "mortgage"}), prop("payment", add=mul(-30, PRICE), target={"asset": "mortgage"})],
      "今は返済が少し軽い。金利が上がった年は覚悟が要る。")])
