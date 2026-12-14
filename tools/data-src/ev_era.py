from common import *

R = "era"
HOME = {"asset": "home"}
def ev(id, name, e, text, opts=None, eff=None, after=None, cond=None, **kw):
    c = era(e) if cond is None else allc(era(e), cond)
    return E(id, name, R, text, opts=opts, eff=eff, after=after, cond=c, **kw)

# 高度成長
ev("era_hg_raise", "毎年の昇給", "高度成長", "会社の業績は右肩上がり。今年も昇給だ。", eff=[salp(8, target=JOB)], after="頑張らなくても salary が上がる時代だ。", cond=allc(has("job"), age(21)))
ev("era_hg_company_house", "社宅", "高度成長", "会社が社宅を用意してくれるという。家賃は格安だが、上司も隣に住んでいる。",
   opts=[O("入る", [gain("shataku")], "家賃がほとんどかからなくなった。休日も気が抜けない。"), O("入らない", [], "自由を選んだ。")], cond=allc(has("job"), hasnt("shataku"), hasnt("home"), hasnt("parents_room")))
ev("era_hg_shinkansen", "新幹線の開通", "高度成長", "新しい駅ができる。郊外の土地が一気に便利になった。",
   eff=[prop("location", set="station", target={"asset": "home", "where": {"location": rng(eq="suburb")}}),
        prop("location", set="station", target={"asset": "land", "where": {"location": rng(eq="suburb")}})],
   after="駅前の土地は、いつか 3 倍で買いたいという人が来る。", cond=anyc(has("home", location="suburb"), has("land", location="suburb")))
ev("era_hg_stock_boom", "株式ブーム", "高度成長", "どこへ行っても株の話。証券会社の前に行列ができている。", eff=[offer("growth", 3)], after="成長株が、しばらく Market に並ぶ。")
ev("era_hg_workaholic", "モーレツ社員", "高度成長", "上司が言う。会社のために身を粉にして働け、と。",
   opts=[O("乗る", promote() + [st(3)], "がむしゃらに働いて、一段上がった。"),
         O("定時で帰る", [st(-1)], "定時で帰る。白い目で見られても気にしない。")], cond=promo_ok())
ev("era_hg_appliances", "三種の神器", "高度成長", "テレビ、洗濯機、冷蔵庫。みんなが買いそろえている。",
   opts=[O("買いそろえる", [cash(-400), lc(-40), st(-2)], "家事がぐっと楽になった。"), O("まだいい", [], "あるもので暮らす。")], once=True)
ev("era_hg_pollution", "公害", "高度成長", "工場の煙で空がかすむ。川の水も濁ってきた。",
   opts=[O("空気清浄機を買う", [cash(-120)], "家の中だけは、空気がきれいだ。"), O("我慢する", [st(1)], "洗濯物が、今日も黒い。")])
# デフレ
ev("era_df_wage_cut", "賃金カット", "デフレ", "会社から、来年から salary を下げると通知があった。", eff=[salp(-12, target=JOB)], after="どこの会社も同じらしい。", cond=allc(has("job"), age(23)), once=True)
ev("era_df_100yen", "100 円ショップ", "デフレ", "何でも 100 円で買える店が近所にできた。", eff=[lcp(-8)], after="生活費が下がった。", once=True)
ev("era_df_auction", "競売物件", "デフレ", "差し押さえられた家が、相場の 6 割で競売に出ている。",
   opts=[O("買う", [cash(-1800), gain("home", value=1800, paid=1800, location="suburb")], "安く家を手に入れた。もう家賃はいらない。"),
         O("見送る", [], "人の不幸で得をする気にはなれない。")], cond=allc(hasnt("home"), age(28), cashc(1000)))
ev("era_df_ice_age", "就職氷河期", "デフレ", "求人がない。転職も、条件が厳しい。",
   eff=[mod("転職の salary が 20% 下がる", "job_change_salary_pct", -20, until_act_end=True)], after="今の仕事を大事にしよう。", cond=allc(has("job"), age(None, 50)), once=True)
ev("era_df_credit_crunch", "貸し渋り", "デフレ", "銀行がお金を貸さなくなった。", eff=[mod("銀行ローンの枠が半分", "loan_limit_mult", 0.5, op="mul", until_act_end=True)], after="借りたいときには、貸してくれない。", once=True)
ev("era_df_restructuring", "肩たたき", "デフレ", "会社が人員削減を始めた。部長に、会議室へ呼ばれた。",
   opts=[O("残る", [salp(-20, target=JOB), st(1)], "会社にしがみついた。salary は下がった。"),
         O("早期退職する", [cash(mul(SAL, 2.5)), lose(JOB)], "割増の退職金をもらって辞めた。来年、次の仕事を探せる。")], cond=allc(has("job"), age(38)), once=True)
ev("era_df_cheap_food", "外食が安い", "デフレ", "牛丼もハンバーガーも値下げ合戦だ。", eff=[lcp(-6)], after="生活費が下がった。", once=True)
# インフレ
ev("era_in_price_hike", "値上げラッシュ", "インフレ", "スーパーの値札が毎月変わる。",
   opts=[O("安い店を探して回る", [st(1), gskill("frugal")], "広告を見比べて、自転車で 3 軒回る。", cond=notc(skill("frugal"))), O("いつもの店で買う", [lcp(8)], "レジで、ため息が出た。")], once=True)
ev("era_in_rate_rise", "変動金利の上昇", "インフレ", "住宅ローンを変動金利で借りていた。その金利が上がった。",
   eff=[prop("payment", add=100, target={"asset": "mortgage", "where": {"rate_type": rng(eq="variable")}}), st(1)],
   after="毎年の返済が増えた。", cond=has("mortgage", rate_type="variable"), once=True, weight=4)
ev("era_in_union", "賃上げ交渉", "インフレ", "組合が賃上げを求めてストライキを呼びかけている。",
   opts=[O("組合で戦う", [salp(12, target=JOB), st(2)], "交渉は成功した。"),
         O("任せる", [salp(3, target=JOB)], "組合に任せた。少しだけ上がった。")], cond=allc(has("job"), age(22)))
ev("era_in_gold_boom", "金ブーム", "インフレ", "お金の価値が下がるなら、金を持て。テレビがそう叫んでいる。", eff=[offer("gold", 3)], after="金が、しばらく Market に並ぶ。")
ev("era_in_hoarding", "買いだめ", "インフレ", "来月また値上がりするらしい。今のうちに買っておくか。",
   opts=[O("買いだめする", [cash(-400), lc(-200, 3)], "押し入れが日用品でいっぱいになった。"), O("しない", [], "必要な分だけ買う。")], once=True)
ev("era_in_tips_issue", "物価連動債の新発", "インフレ", "物価に連動する国債が新しく出た。", eff=[offer("tips", 3)], after="物価連動債が、しばらく Market に並ぶ。")
ev("era_in_rent_up", "家賃の値上げ", "インフレ", "大家から、来月から家賃を上げると通知が来た。",
   opts=[O("受け入れる", [lc(70)], "払うしかない。"), O("安い部屋に引っ越す", [cash(-300), st(1)], "駅から遠くなったが、家賃は前と同じだ。")], cond=allc(hasnt("home"), hasnt("parents_room")), once=True)
# バブル（はじめの 10 年に悪いことは起きない）
ev("era_bb_jiage", "地上げ屋", "バブル", "黒い車の男が、あなたの家と土地を 3 倍で買いたいと言う。",
   opts=[O("売る", [sell(3.0, of="bought", target={"asset": "home", "where": {"location": rng(eq="station")}}),
                   sell(3.0, of="bought", target={"asset": "land", "where": {"location": rng(eq="station")}}), cnt("redevelop")],
           "買った値段の 3 倍で売れた。"),
         O("断る", [], "ここは自分の場所だ。")], cond=allc(anyc(has("home", location="station"), has("land", location="station")), good()))
ev("era_bb_zaitech", "財テク", "バブル", "銀行が、いくらでも貸すと言ってくる。", eff=[mod("銀行ローンの枠が 2.5 倍", "loan_limit_mult", 2.5, op="mul", until_act_end=True)], after="隣の人も、その隣の人も借りている。", once=True, cond=good())
ev("era_bb_entertain", "接待漬け", "バブル", "毎晩のように接待。タクシーチケットが財布にあふれている。",
   opts=[O("とことん付き合う", [lc(60), st(-1), gain("recommend")], "生活は派手になったが、上司に気に入られた。"), O("一次会で帰る", [], "終電のある時間に帰った。")], cond=allc(has("job"), age(26), good()), once=True)
ev("era_bb_resort", "リゾートマンション", "バブル", "スキー場の近くのマンションが飛ぶように売れている。", eff=[offer("rental", 3)], after="投資物件が、しばらく Market に並ぶ。", cond=good())
ev("era_bb_golf", "ゴルフ会員権の勧誘", "バブル", "営業マンが、会員権は値上がりしかしないと言う。", eff=[offer("golf", 3)], after="バブルの期が終わる年に 60% 下がることは、教えてくれなかった。", cond=good())
ev("era_bb_bonus", "ボーナスの大盤振る舞い", "バブル", "会社の業績は過去最高。ボーナスが分厚い。", eff=[cash(mul(SAL, 0.7))], after="封筒が、机の上で立った。", cond=allc(has("job"), good()))
ev("era_bb_omen", "崩れはじめた相場", "バブル", "株価が下がりはじめた。みんな、すぐ戻ると言っている。",
   opts=[O("下がると読む", [offer("inverse", 3), st(1)], "景気が悪いほど増える投信を教えてもらった。"), O("安くなった株を探す", [offer("index_fund", 3)], "まだ上がると信じることにした。")], cond=good(False))
# 金融緩和
ev("era_qe_refi", "低金利の借り換え", "金融緩和", "住宅ローンを低い金利に借り換えられるという。",
   opts=[O("借り換える", [cash(-200), prop("payment", add=-70, target={"asset": "mortgage"})], "毎年の返済が減った。"), O("そのまま", [], "手続きが面倒だ。")], cond=has("mortgage", years_left=rng(5)), once=True)
ev("era_qe_crypto", "暗号資産ブーム", "金融緩和", "同僚が暗号資産で億り人になったらしい。", eff=[offer("crypto", 3)], after="暗号資産が、しばらく Market に並ぶ。")
ev("era_qe_zero_down", "頭金ゼロの不動産投資", "金融緩和", "頭金なし、全額ローンで投資物件が買えるという。", eff=[offer("rental", 2), mod("銀行ローンの枠が 2.5 倍", "loan_limit_mult", 2.5, op="mul", years=2)], after="銀行がどんどん貸してくれる。返すのは自分だ。", once=True, cond=has("job"))
ev("era_qe_tsumitate", "つみたてブーム", "金融緩和", "積立投資が流行っている。証券会社の説明会に、若い人が列をつくっている。",
   opts=[O("始める", [cash(-50), gskill("auto_invest")], "毎年 salary の一部が、自動で投資に回る。"), O("自分のペースで買う", [], "買うときは自分で決めたい。")], cond=allc(has("job"), notc(skill("auto_invest"))), once=True)
ev("era_qe_stock_high", "株高", "金融緩和", "お金があふれて、株価がぐんぐん上がる日がある。", eff=[offer("index_fund", 2), offer("foreign_stock", 2)], after="株が、しばらく Market に並ぶ。")
ev("era_qe_side_ok", "副業解禁", "金融緩和", "会社が副業を解禁した。",
   opts=[O("さっそく始める", [gain("side_job"), st(1)], "道具は会社のおさがり。元手なしで始められた。"), O("本業に集中する", [salp(2, target=JOB)], "まじめさが評価された。")], cond=allc(has("job"), hasnt("side_job")), once=True)
ev("era_qe_scam_wave", "投資詐欺の横行", "金融緩和", "近所の人が、投資詐欺にあったらしい。詐欺の手口を教える講座が開かれている。",
   opts=[O("講座に行く", [cash(-80), gskill("skeptic")], "手口を知れば、こわくない。"), O("自分は大丈夫", [mod("SNS のもうけ話が 2 倍来る", "event_weight_mult", 2, until_act_end=True, op="mul", event_ids=["life_sns_fraud"])], "広告が増えてきた気がする。")], cond=notc(skill("skeptic")), once=True)
# 円安
ev("era_yw_export_bonus", "輸出企業の賞与", "円安", "円安で輸出企業は空前の利益。", eff=[cash(mul(SAL, 0.7))], after="ボーナスが入った。", cond=has("job", industry="export"))
ev("era_yw_import_price", "輸入品の値上げ", "円安", "輸入品が軒並み値上がりした。",
   opts=[O("国産に切り替える", [st(1)], "チーズとワインは、しばらくお預けだ。"), O("買い続ける", [lcp(8)], "好きなものは、やめられない。")], once=True)
ev("era_yw_inbound", "インバウンド", "円安", "外国人観光客が町にあふれている。空いた部屋を民泊にできそうだ。",
   opts=[O("民泊を始める", [cash(-150), gain("minpaku")], "最初の客は、朝ごはんの味噌汁に感動していた。"),
         O("やめておく", [], "家は家族のものだ。")], cond=allc(has("home"), hasnt("minpaku")), once=True)
ev("era_yw_foreign_buyer", "外国人投資家の不動産買い", "円安", "海外の投資家が、あなたの家を 2 倍で買いたいと言ってきた。",
   opts=[O("売る", [sell(2.0, of="bought", target=HOME), cnt("redevelop")], "買った値段の 2 倍で売れた。賃貸に引っ越す。"), O("断る", [], "思い出の家だ。")], cond=has("home"))
ev("era_yw_travel_cost", "海外旅行が高い", "円安", "円安で海外旅行の費用が跳ね上がった。", eff=[mod("旅行で下がるストレスが半分", "event_effect_mult", 0.5, until_act_end=True, op="mul", effect="travel_stress")], after="近場の温泉で我慢しよう。", once=True)
ev("era_yw_fx_boom", "外貨預金ブーム", "円安", "銀行の窓口に、外貨預金のポスターが貼られている。", eff=[offer("fx_deposit", 3)], after="外貨預金が、しばらく Market に並ぶ。")
ev("era_yw_overseas", "海外赴任の打診", "円安", "海外支社への赴任を打診された。手当は外貨で出る。",
   opts=[O("行く", [mod("円安の年は salary が増える（円安 ×2）", "salary_exposure_add", 2, years=3, factor="enyasu"), st(2)], "3 年間、海外で働く。"),
         O("断る", [], "日本に残る。")], cond=allc(has("job"), age(25, 55)), once=True)
