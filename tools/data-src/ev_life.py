from common import *

W, FA, L, MO, CH, AU = "work", "family", "life", "money", "chance", "auto"

# ---------- 仕事の山 ----------
E("life_training", "新人研修", W, cond=allc(age(21, 23), has("job"), notc(skill("grit"))), once=True,
  text="新人研修は厳しいと評判だ。夜中まで課題が続く。",
  opts=[O("耐え抜く", [st(2), gskill("grit")], "なんとか耐え抜いた。ちょっとのことでは倒れない体になった。"),
        O("要領よくこなす", [st(-1)], "ほどほどにこなし、同期とよく遊んだ。")])
E("life_study", "資格の勉強", W, cond=allc(age(21, 45), hasnt("self_invest"), hasnt("license"), has("job")),
  text="書店で資格試験の参考書が目に入った。3 年がんばれば、一生使える武器になる。",
  opts=[O("勉強を始める", [gain("self_invest"), st(1)], "毎晩少しずつ勉強を始めた。"),
        O("やめておく", [], "今はそのときじゃない。")])
E("life_job_offer", "転職の誘い", W, cond=allc(age(25, 48), has("job", held_years=rng(2))),
  text="知り合いから、うちに来ないかと声がかかった。条件は悪くない。",
  opts=[O("移る", job_change(12) + [st(1)], "新しい職場に移った。salary は上がったが、慣れるまでは大変だ。"),
        O("今の会社と交渉する", [salp(3, target=JOB)], "誘いの話をしたら、少し salary を上げてくれた。")])
E("life_black_co", "ブラックな職場", W, cond=allc(age(21, 35), has("job"), notc(skill("grit"))), once=True,
  text="終電で帰る日が続く。休日も電話が鳴る。この職場はおかしい。",
  opts=[O("辞めて次を探す", [saltmp(0.5, 1), st(-3)] + job_change(0), "辞表を出した。次の仕事が決まるまで半年は無収入だが、心は軽い。"),
        O("耐える", [rep(3, [cash(120), st(1)]), gskill("grit")], "残業代と引きかえに、3 年耐えることにした。")])
E("life_start_side", "副業を始める", W, cond=allc(age(25, 55), hasnt("side_job")),
  text="週末の時間を使って、何か自分の仕事を始めてみようか。",
  opts=[O("始める", [cash(-180), st(2), gain("side_job")], "小さな副業を始めた。休みは減ったが、毎年少しずつ育っていく。"),
        O("やめておく", [], "本業に集中する。")])
E("life_promo_exam", "昇進試験", W, cond=promo_ok(),
  text="昇進試験の案内が届いた。受かれば一段上がれる。",
  opts=[O("推薦を使って受ける", promote() + [lose(REC), st(1)], "推薦の力で、文句なしの合格だった。", cond=has("recommend")),
        O("受ける", [st(1), chance(0.6, promote(), "合格した。salary が上がる。", [], "不合格だった。また来年。")], "試験を受けた。"),
        O("見送る", [st(-1)], "今年は見送った。ゆっくり眠れる。")])
E("life_transfer", "転勤の内示", W, cond=allc(age(25, 55), has("job")),
  text="地方への転勤の内示が出た。断れば出世は遠のく。",
  opts=[O("単身赴任", [lc(160, 3), st(2), gain("recommend")], "単身赴任が始まった。二重生活はきついが、上司の信頼は得た。", cond=has("spouse")),
        O("引っ越す", [cash(-450), salp(4, target=JOB)], "引っ越した。手当がつき、新しい土地にも慣れてきた。"),
        O("断る", [salp(-4, target=JOB), st(-1)], "転勤を断った。手当は減ったが、暮らしは変わらない。")])
E("life_headhunt", "ヘッドハンティング", W, cond=allc(age(35, 55), has("job", rank=rng(3))),
  text="知らない番号から電話。あなたの実績を高く買いたいという。",
  opts=[O("移る", job_change(20) + [st(2)], "引き抜かれた。期待が大きいぶん、重圧も大きい。"),
        O("残る", [salp(5, target=JOB)], "残ると伝えたら、会社が慌てて salary を上げてくれた。")])
E("life_early_retire_offer", "早期退職の募集", W, cond=allc(age(45, 58), has("job"), good(False)), once=True,
  text="会社が早期退職を募集している。割増の退職金が出る。",
  opts=[O("応じる", [cash(mul(SAL, 2)), lose(JOB)], "会社を去った。来年から、次の仕事を探してもいいし、探さなくてもいい。"),
        O("残る", [salp(-5, target=JOB)], "会社に残った。手当が削られ、席は少し居心地が悪い。")])
E("life_study_group", "社外の勉強会", W, cond=allc(age(30, 60), has("job"), notc(skill("network"))),
  text="業界の勉強会に誘われた。会費はかかるが、人脈が広がる。",
  opts=[O("入る", [cash(-300), st(1), gskill("network")], "名刺が一気に増えた。転職するとき、きっと役に立つ。"),
        O("入らない", [], "週末は家で休む。")])
E("life_english", "英語の研修", W, cond=allc(age(23, 45), has("job"), notc(skill("english"))),
  text="会社が英語の研修の希望者を募っている。費用は半分が自分持ちだ。",
  opts=[O("受ける", [cash(-380), st(1), gskill("english")], "毎朝 1 時間、半年続けた。海外の客先も任されるようになった。"),
        O("受けない", [], "日本語だけでなんとかなる。")])
E("life_mentor", "後輩の相談", W, cond=allc(age(28, 55), has("job"), notc(skill("charmer"))),
  text="後輩が、会社を辞めたいと相談に来た。",
  opts=[O("とことん付き合う", [cash(-150), st(1), gskill("charmer")], "朝まで話を聞いた。人の扱い方が、少し分かった気がする。"),
        O("自分の仕事をする", [cash(mul(SAL, 0.05))], "今月の成績はよかった。後輩は静かに辞めていった。")])
E("life_rival", "同期の出世", W, cond=allc(age(35, 55), has("job", rank=rng(None, 3))),
  text="同期が先に出世した。正直、悔しい。",
  opts=[O("張り合う", [st(2), gain("recommend")], "負けてたまるか。働きぶりを見た上司が、推薦を約束してくれた。"),
        O("気にしない", [], "人は人、自分は自分だ。")])
E("life_senior_startup", "シニアの起業", W, cond=allc(age(60, 70), hasnt("startup")),
  text="長年の経験を活かして、小さな会社を始めないかと誘われた。",
  opts=[O("始める", [cash(-750), gain("startup")], "60 代で社長になった。"),
        O("やめておく", [], "のんびり暮らすことにした。")])
E("life_back_to_work", "また働きませんか", W, cond=allc(age(22, 62), has("free_life")),
  text="前の仕事を知る人から、手を貸してほしいと頼まれた。",
  opts=[O("働く", [lose({"asset": "free_life"}), new_job(300)], "久しぶりに名刺を持った。朝の電車も、悪くない。"),
        O("今の暮らしを続ける", [], "丁寧に断った。")])

# ---------- 家族の山 ----------
E("life_cohabit", "同棲", FA, cond=allc(age(24, 32), hasnt("spouse")), once=True,
  text="恋人から、一緒に住まないかと言われた。",
  opts=[O("一緒に住む", [cash(-220), lc(-40), st(1)], "二人暮らしが始まった。家賃は半分になったが、一人の時間は減った。"),
        O("まだ早い", [st(-1)], "もう少し一人の時間を大事にする。")])
E("life_omiai", "お見合い", FA, cond=allc(age(30, 40), hasnt("spouse")),
  text="親戚がお見合い写真を持ってきた。結婚すると二人ぶんの生活費がかかり、共働きなら収入が、片方が家を守るなら心のゆとりが増える。",
  opts=[O("会ってみる", [cash(-300), q("fu_spouse_style")], "話してみると気が合った。とんとん拍子で結婚が決まった。"),
        O("断る", [], "丁重にお断りした。")])
E("life_lend_relative", "親戚にお金を貸す", FA, cond=age(30, 60), once=True,
  text="親戚が、どうしても {450} 貸してほしいと頭を下げてきた。お礼はするという。",
  opts=[O("貸す", [cash(-450), later(3, [chance(0.6, [cash(680)], "親戚が、お礼をつけてお金を返しに来た。", [], "あのお金は、もう戻ってこないようだ。")])],
          "お金を貸した。返ってくるかは分からない。"),
        O("断る", [st(1)], "断った。親戚づきあいが少しぎくしゃくした。")])
E("life_divorce_crisis", "熟年離婚の危機", FA, cond=allc(age(55, 70), stress(6), has("spouse")),
  text="配偶者から、話があると切り出された。もう限界だという。",
  opts=[O("話し合う", [cash(-750), st(-3, "travel")], "二人で旅に出て、夜通し話した。もう一度やり直せそうだ。"),
        O("別れる", [{"cash_pct": -50}, lose({"asset": "spouse"}), cnt("divorce")], "別々の道を歩むことになった。cash は半分になったが、二人ぶんの生活費もなくなった。")])
E("life_grandchild_tuition", "孫の学費援助", FA, cond=allc(age(65), has("grandchild")), once=True,
  text="孫が進学するという。少し援助してあげたい。",
  opts=[O("出す", [cash(-600), st(-4)], "孫から丁寧なお礼の手紙が届いた。"),
        O("出さない", [], "気持ちだけ伝えた。")])

# ---------- 暮らしの山 ----------
E("life_drinks", "同期の飲み会", L, cond=allc(age(21, 29), has("job")),
  text="同期から飲み会の誘い。今月はもう 3 回目だ。",
  opts=[O("行く", [cash(-120), st(-2)], "愚痴を言い合って笑った。少し気が楽になった。"),
        O("断る", [], "まっすぐ家に帰った。")])
E("life_alone", "一人暮らし", L, cond=age(21, 25), once=True,
  text="今の部屋は会社から遠い。引っ越すか、しばらく実家に戻るか。",
  opts=[O("いい部屋に移る", [lc(50), st(-3)], "駅の近くの、日当たりのいい部屋。家賃は重いが、毎朝が楽だ。"),
        O("実家に戻る", [gain("parents_room")], "お金はたまるが、小言も多い。出たくなったら、いつでも出られる。")])
E("life_want_car", "車がほしい", L, cond=allc(age(21, 60), hasnt("car")),
  text="週末にドライブできたら楽しいだろうな。",
  opts=[O("新車を買う", [cash(-350), gain("car", value=350, paid=350), st(-2)], "ぴかぴかの新車が来た。"),
        O("中古を買う", [cash(-150), gain("car", value=150, paid=150, used=True)], "手ごろな中古車を買った。たまに機嫌が悪い。"),
        O("いらない", [], "電車で十分だ。")])
E("life_pet", "ペットを飼う", L, cond=allc(age(22, 65), hasnt("pet")),
  text="保護犬の譲渡会に立ち寄った。一匹と目が合った。",
  opts=[O("家族に迎える", [gain("pet")], "新しい家族が増えた。帰り道が楽しみになった。"),
        O("飼わない", [], "責任を持てる自信がない。")])
E("life_hobby", "趣味を始める", L, cond=allc(age(21, 65), hasnt("hobby")),
  text="昔からやってみたかったことがある。",
  opts=[O("始める", [cash(-300), gain("hobby")], "道具をそろえて、始めてみた。"),
        O("やめておく", [], "またいつか。")])
E("life_wedding_rush", "友人の結婚式ラッシュ", L, cond=age(25, 32), once=True,
  text="今年は結婚式の招待状が山のように来る。",
  opts=[O("全部出る", [cash(-360), st(-2)], "どの式も幸せそうだった。財布は空っぽだ。"),
        O("半分断る", [cash(-180), st(1)], "断った友人には、少し悪い気がする。")])
E("life_checkup", "精密検査", L, cond=age(35),
  text="健康診断で再検査の紙をもらった。",
  opts=[O("受ける", [cash(-180), st(-1)], "大事には至らなかった。ほっとした。"),
        O("放っておく", [mod("ストレス 5 で体を壊す", "health_break_threshold", 5, years=3, op="min")], "忙しさを理由に放っておいた。")])
E("life_model_house", "マイホーム展示場", L, cond=allc(age(30, 41), notc(skill("house_eye"))),
  text="週末、住宅展示場をのぞいてみた。営業マンが手ぐすねを引いて待っている。",
  opts=[O("何件も見て回る", [st(2), gskill("house_eye")], "足は棒になったが、相場も建て方もよく分かった。"),
        O("アイスだけもらって帰る", [st(-1)], "家はまだ先の話だ。")])
E("life_gym", "ジム通い", L, cond=allc(age(25, 65), hasnt("gym")),
  text="近所にジムができた。",
  opts=[O("入会する", [gain("gym")], "汗を流すと、頭がすっきりする。"),
        O("やめておく", [], "続く気がしない。")])
E("life_midlife", "中年の危機", L, cond=age(40, 50), once=True,
  text="このままでいいのか。ふと、高級車のカタログを眺めていた。",
  opts=[O("高級車を買う", [cash(-800), gain("car", value=800, paid=800), st(-5)], "エンジンの音が心に響く。"),
        O("我慢する", [st(2)], "カタログを閉じた。ため息が出た。")])
E("life_health_e", "健康診断で E 判定", L, cond=allc(age(45), notc(skill("habit"))),
  text="健康診断の結果は E 判定。医者の顔が険しい。",
  opts=[O("生活を変える", [rep(3, [cash(-100)]), gskill("habit")], "食事を変え、毎朝歩く。体が軽くなってきた。"),
        O("好きに食べる", [st(-2), mod("ストレス 5 で体を壊す", "health_break_threshold", 5, years=5, op="min")], "太く短く。今日の焼肉はうまかった。")])
E("life_donation", "母校に寄付", L, cond=age(50), once=True,
  text="母校から寄付のお願いが届いた。",
  opts=[O("寄付する", [cash(-450), st(-3), cnt("giving")], "銘板に名前が刻まれるらしい。"),
        O("しない", [], "今回は見送った。")])
E("life_back_pain", "腰痛", L, cond=age(40),
  text="朝、起き上がるときに腰に激痛が走った。",
  opts=[O("整体に通う", [cash(-220), st(-1)], "だいぶ楽になった。"),
        O("我慢する", [st(1)], "痛みと付き合っていくしかない。")])
E("life_world_trip", "世界一周", L, cond=age(60), once=True,
  text="世界一周の船旅のパンフレット。一生に一度の旅だ。",
  opts=[O("行く", [cash(-900), st(-5, "travel"), cnt("world_trip")], "100 日かけて世界を回った。見たことのない景色ばかりだった。"),
        O("行かない", [], "家でのんびりするのも悪くない。")])
E("life_volunteer", "地域のボランティア", L, cond=age(60),
  text="町内会から、子供の見守りを手伝ってほしいと頼まれた。道具代は自分持ちだ。",
  opts=[O("引き受ける", [cash(-90), st(-2), cnt("giving")], "子供たちに名前を覚えてもらった。"),
        O("断る", [], "体力に自信がない。")])
E("life_nursing_visit", "老人ホームの見学", L, cond=allc(age(68, 71), hasnt("care_home_ticket")),
  text="パンフレットで見た老人ホームを見学できるという。予約金を払えば、入るときに安くなる。",
  opts=[O("予約する", [cash(-220), gain("care_home_ticket")], "予約金を払った。これで行き先には困らない。"),
        O("行かない", [], "まだ早い。")])
E("life_shukatsu", "終活", L, cond=allc(age(70), hasnt("ending_note")),
  text="エンディングノートを買ってきた。専門の人に手伝ってもらえば、きれいに片づく。",
  opts=[O("身の回りを整理する", [cash(-380), gain("ending_note")], "書類も持ち物も整理した。肩の荷が下りた。"),
        O("まだいい", [], "考えるのはまた今度。")])
E("life_exercise", "体操教室", L, cond=age(65),
  text="公民館で体操教室が開かれている。",
  opts=[O("通う", [cash(-90), st(-2)], "顔なじみが増えた。"), O("行かない", [], "家で過ごす。")])
E("life_phone_plan", "スマホ料金の見直し", L, once=True,
  text="スマホの料金が高すぎる気がする。",
  opts=[O("格安プランに変える", [lc(-20), st(1)], "安くなった。昼休みは少しつながりにくい。"),
        O("最新機種に替える", [cash(-220), st(-2)], "写真がきれいに撮れる。料金は見ないことにした。")])
E("life_subscription", "サブスク地獄", L, once=True,
  text="カードの明細を見たら、入った覚えのないサブスクがずらり。",
  opts=[O("全部解約する", [lc(-25), st(1)], "生活費は下がった。夜がちょっと退屈だ。"),
        O("1 つに絞って使い倒す", [gain("subsc")], "いちばん好きなものだけ残した。帰ってからの楽しみができた。")])
E("life_cooking", "料理教室", L, cond=notc(skill("home_cook")), once=True,
  text="駅前の料理教室の体験に誘われた。",
  opts=[O("通う", [cash(-300), gskill("home_cook")], "疲れた日も、外食に逃げなくなった。"), O("通わない", [], "コンビニで十分だ。")])
E("life_declutter", "断捨離", L, cond=allc(age(28), notc(skill("minimalist"))), once=True,
  text="部屋を見回すと、使っていないものばかりだ。",
  opts=[O("思い切って捨てる", [st(2), gskill("minimalist")], "思い出の品も手放した。これからは、持たない暮らしだ。"),
        O("フリマで売る", [cash(180)], "思ったより高く売れた。でも、またすぐ物は増えそうだ。")])
E("life_temple", "座禅の会", L, cond=allc(age(35), stress(3), notc(skill("positive"))),
  text="友人が、山のお寺の座禅の会に誘ってくれた。1 年かけて通うらしい。",
  opts=[O("通う", [cash(-750), gskill("positive")], "足はしびれたが、腹が立つことが減った。"), O("行かない", [], "足がしびれそうだ。")])

# ---------- お金の山 ----------
E("life_senior_tip", "先輩の投資の話", MO, cond=allc(age(21, 30), has("job")),
  text="先輩が、この成長株は絶対に上がると熱く語っている。",
  opts=[O("乗る", [buy("growth", 150)], "成長株を {150} 買った。"), O("聞き流す", [], "笑ってうなずいておいた。")])
E("life_repay_scholarship", "奨学金の繰り上げ返済", MO, cond=allc(age(22, 34), has("scholarship"), cashc(400)),
  text="手元にお金があるうちに、奨学金を全部返してしまおうか。",
  opts=[O("一括で返す", [settle({"asset": "scholarship"}), st(-1)], "奨学金を返し終えた。肩の荷が下りた。"),
        O("そのまま", [], "毎年少しずつ返していく。")])
E("life_newspaper", "新聞の勧誘", MO, cond=allc(age(22), notc(skill("newspaper"))), once=True,
  text="経済新聞の営業が来た。景気の先が読めるようになるという。",
  opts=[O("とる", [lc(30), gskill("newspaper")], "毎朝読むことにした。市場の空気が、少し早く分かる。"), O("断る", [], "ニュースはスマホで見る。")])
E("life_seminar", "投資セミナー", MO, cond=allc(age(25, 65), notc(skill("eye"))),
  text="駅前で投資セミナーのチラシを渡された。無料の会と、高額の塾がある。",
  opts=[O("無料の会に行く", [mod("Market の候補が 1 つ増える", "market_offer_count", 1, years=1), st(1)], "しつこく勧誘されたが、知らなかった商品を教えてもらった。"),
        O("高額の塾に入る", [cash(-600), chance(0.5, [gskill("eye")], "先生は本物だった。商品を見る目が変わった。", [cnt("fraud")], "中身はネットに書いてあることばかりだった。")], "{600} を払った。"),
        O("行かない", [], "チラシを捨てた。")])
E("life_retire_money", "退職金の運用相談", MO, cond=age(64, 67), once=True,
  text="銀行から、退職金の運用について相談に来ないかと電話があった。任せてくれれば、お礼の cash が付くという。",
  opts=[O("銀行に任せる", [cash(220), buy("structured", mul({"var": "cash"}, 0.4))],
          "担当者のすすめるまま、仕組債を買った。"),
        O("自分でやる", [], "自分で考えて運用する。")])
E("life_sns_fraud", "SNS のもうけ話", MO, cond=age(22, 65),
  text="有名人の写真付きの広告。元本はすぐ 5 倍になるという。",
  opts=[O("乗る", [cash(-380), chance(0.08, [cash(1880)], "まさか、本当に振り込まれた。", [cnt("fraud"), gskill("skeptic")], "翌週、アカウントは消えていた。高い授業料だった。")], "{380} を振り込んだ。"),
        O("無視する", [], "うまい話には裏がある。")])
E("life_phone_fraud", "息子からの電話？", MO, cond=allc(age(65), has("child", age=rng(20))),
  text="子供を名乗る声から、事故を起こしたので今すぐお金がいると電話。",
  opts=[O("話を聞く", [chance(1 / 4, [cash(-750), cnt("fraud"), gskill("skeptic")], "慌てて振り込んでしまった。振り込め詐欺だった。", [st(-2)], "おかしいと気づき、本当の子供にかけ直した。久しぶりに長く話せた。")],
          "受話器を握りなおした。"),
        O("切る", [], "黙って電話を切った。")])

# ---------- チャンスの山 ----------
E("life_lottery", "宝くじ", CH,
  text="年末ジャンボの売り場に長い列。",
  opts=[O("{75} 買う", [cash(-75), chance(0.01, [cash(10000), cnt("lottery")], "当たった。手がふるえる。", [], "かすりもしなかった。")], "結果発表の日を待つ。"),
        O("買わない", [], "夢は自分で作るものだ。")])
E("life_reunion_startup", "同窓会の起業話", CH, cond=allc(age(28, 45), hasnt("friend_co")),
  text="同窓会で、昔の友人が会社を立ち上げたと聞いた。出資者を探しているらしい。",
  opts=[O("出資する", [cash(-300), gain("friend_co", paid=300, invested=mul(300, PRICE))], "友人の夢に賭けた。"),
        O("断る", [], "応援だけしておく。")])

# ---------- 自動 ----------
E("job_hunt", "仕事を探す", AU, cond=allc(age(21, 62), hasnt("job"), hasnt("startup"), hasnt("free_life")),
  text="今は仕事がない。求人の紙をめくりながら、この先をどう働くか考える。",
  opts=[O("契約の仕事につく", [new_job(230)], "salary は低めだが、すぐに働き始められた。"),
        O("正社員に応募する", [chance(0.6, [new_job(340)], "採用の連絡が来た。", [st(1)], "不採用だった。来年また探す。")], "履歴書を送った。", cond=age(None, 44)),
        O("正社員に応募する", [chance(0.35, [new_job(340, 2)], "経験を買われて採用された。", [st(1)], "年齢の壁は厚かった。来年また探す。")], "履歴書を送った。", cond=age(45)),
        O("仕事をしない", [gain("free_life")], "しばらく働かないと決めた。手持ちのお金で暮らしていく。")])
E("life_post_cut", "役職定年", AU, cond=allc(age(55, 55), has("job", rank=rng(3))), once=True,
  text="55 歳。役職から外れる日が来た。", eff=[salp(-20, target=JOB), st(-2)],
  after="肩書きは消えた。salary は減ったが、肩の荷も下りた。")
E("life_grandchild", "孫が生まれる", AU, cond=allc(age(52), has("child", age=rng(25)), hasnt("grandchild")), p=0.12, once=True,
  text="子供から、赤ちゃんが生まれたと連絡があった。", eff=[gain("grandchild"), st(-2)],
  after="孫を抱いた。小さな手が指を握った。")
E("life_forties", "四十代の暮らし", AU, cond=age(40, 40), once=True,
  text="40 歳。付き合いも、住まいも、体の手入れも、若いころのようにはいかない。", eff=[lc(240)],
  after="これから毎年の生活費が重くなる。")
E("life_fifties", "五十代の暮らし", AU, cond=age(50, 50), once=True,
  text="50 歳。冠婚葬祭、家電の買い替え、健康のための出費。暮らしがまた少し重くなる。", eff=[lc(560)],
  after="これから毎年の生活費が重くなる。")
E("life_accident_payout", "もらい事故", AU, p=0.01,
  text="信号待ちで後ろから追突された。", eff=[cash(450), st(1)], after="けがは軽かった。示談金が入った。")
E("life_burglary", "空き巣", AU, p=0.01,
  text="帰宅すると、部屋が荒らされていた。",
  eff=[cash(-220), iff(has("gold", storage="home"), [vpct(-50, target={"asset": "gold", "where": {"storage": rng(eq="home")}})])],
  after="警察を呼んだ。盗られたものは戻ってこない。")
E("life_longevity", "健康長寿", AU, cond=allc(age(72), stress(None, 3)), once=True,
  text="主治医に、この年でこの数値は立派だと言われた。ストレスをためなかったおかげだ。",
  eff=[gskill("longevity")], after="これからも医療費の心配はなさそうだ。")
E("life_alone_time", "一人の時間", AU, cond=allc(age(36, 36), hasnt("spouse"), hasnt("child")), once=True,
  text="36 歳の誕生日。一人で静かに過ごした。", eff=[gskill("light")], after="身軽に暮らすコツが、すっかり身についていた。")
E("life_medical_bill", "医療費", AU, cond=age(60), p=0.07,
  text="持病の治療で、まとまった医療費がかかる。", eff=[iff(has("medical_ins"), [cash(-150)], [cash(-450)])], after="治療は順調だ。")
