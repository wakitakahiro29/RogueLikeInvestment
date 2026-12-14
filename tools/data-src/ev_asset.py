from common import *

AU, W, FA, L, MO = "auto", "work", "family", "life", "money"
SETTLE = "settlement"
RARE = 0.03

def A(id, name, src, pile, text, **kw):
    return E(id, name, pile, text, src=src, **kw)

# ---------- 売れる資産 ----------
A("idx_panic", "暴落で手放したくなる", "index_fund", AU, "ニュースは悲鳴ばかり。持っている投信を全部売ってしまいたい。", cond=allc(lastf(keiki=rng(None, -15)), notc(skill("steel_mind"))),
  opts=[O("売る", [sell(), st(-1)], "全部売った。もう値動きを見なくていい。"), O("持ち続ける", [st(2, "crash"), gskill("steel_mind")], "歯を食いしばって持ち続けた。次の暴落は、もう怖くない。")])
A("idx_quit_tsumitate", "積立をやめたくなる", "index_fund", AU, "3 年続けて下がっている。積み立てる意味があるのか。", cond=allc(selfp(down_streak=rng(3)), skill("auto_invest"), notc(skill("dollar_cost"))), once=True,
  opts=[O("やめる", [setflag("auto_invest_paused"), st(-1)], "積立を止めた。取引所で、いつでもまた始められる。"), O("続ける", [st(1), gskill("dollar_cost")], "安く買えていると信じて続ける。")])
A("idx_holder", "長期の株主", "index_fund", AU, "気づけば、インデックス投信を 5 年も持ち続けている。値動きに一喜一憂しなくなった。", cond=allc(selfp(held_years=rng(5)), {"asset_worth": {"asset": "index_fund", "range": rng(300)}}), once=True,
  eff=[gskill("shareholder")], after="たくさん持つほど、心が落ち着く。")
A("hd_div_cut", "減配", "high_div", AU, "業績悪化で、配当を半分にするという発表。", cond=lastf(keiki=rng(None, -10)), p=0.2,
  eff=[{"yield_mult": {"target": "self", "mult": 0.5, "years": 1}}], after="今年の配当は半分になった。")
A("hd_div_up", "増配", "high_div", AU, "長く持ってくれた株主に報いたいと、会社が配当を増やした。", cond=selfp(held_years=rng(mod=5)),
  eff=[{"yield_add": {"target": "self", "add": 0.005}}], after="持っている限り、配当が増えたままになる。")
A("hd_yutai", "株主優待", "high_div", AU, "段ボールいっぱいのお米と、食事券が届いた。株主優待を使いこなせば、暮らしがまるごと安くなるらしい。", cond={"asset_worth": {"asset": "high_div", "range": rng(150)}}, once=True,
  eff=[gskill("yutai")], after="優待のカレンダーを作った。")
A("gr_hit", "新製品ヒット", "growth", AU, "持っている会社の新製品が爆発的に売れている。", p=RARE, timing=SETTLE, eff=[vpct(50)], after="株価が跳ね上がった。")
A("gr_fraud", "粉飾決算", "growth", AU, "持っている会社が、何年も決算をごまかしていたと発覚した。", p=0.02, timing=SETTLE, cond=good(False), eff=[vpct(-60), st(1)], after="株価は見る影もない。")
A("gr_tob", "TOB", "growth", AU, "大企業が、持っている会社を買収すると発表した。", p=0.02, eff=[sell(1.3)], after="高い値段で買い取られ、cash になった。")
A("fs_coup", "外国の政変", "foreign_stock", AU, "投資先の国で政変。外国人の売買が止められた。", p=0.015, eff=[lock(5)], after="しばらくは、待つしかない。")
A("fs_hedge", "為替ヘッジの勧誘", "foreign_stock", MO, "証券会社が、為替の影響を消すヘッジをすすめてくる。", cond=selfp(hedged=False),
  opts=[O("ヘッジする", [prop("hedged", set=True)], "円安でも円高でも、値段が動かなくなった。そのかわり毎年 1% 取られる。"),
        O("しない", [], "為替の波にそのまま乗る。")])
A("bond_maturity", "満期", "jgb10", AU, "国債が満期を迎えた。", cond=selfp(held_years=rng(eq=10)),
  opts=[O("受け取る", [sell(1.0, of="bought")], "買った値段がそのまま戻ってきた。"),
        O("同じものに乗り換える", [sell(1.0, of="bought"), buy("jgb10", BOUGHT())], "新しい 10 年国債に乗り換えた。")])
A("gold_theft", "盗難", "gold", AU, "家に置いていた金が、半分なくなっていた。", cond=selfp(storage="home"), p=RARE, eff=[vpct(-50), st(2)], after="貸金庫に預けておけばよかった。")
A("gold_safe", "貸金庫", "gold", MO, "銀行に貸金庫を借りないかとすすめられた。家に置いた金は、毎年 3% の確率で盗まれる。", cond=selfp(storage="home"),
  opts=[O("借りる", [prop("storage", set="bank"), {"cashflow_add": {"target": "self", "amount": -15}}], "金を銀行に預けた。"), O("家に置く", [], "タンスの奥にしまっておく。")])
A("gold_keeper", "金庫番", "gold", AU, "金を 5 年持ち続けた。金の売り買いで、暮らしの小さな穴を埋めるのがうまくなった。", cond=allc(selfp(held_years=rng(5)), {"asset_worth": {"asset": "gold", "range": rng(150)}}), once=True,
  eff=[gskill("gold_owner")], after="金は、持っているだけで頼もしい。")
A("espp_scandal", "会社の不祥事", "espp", AU, "勤め先の不祥事がニュースのトップに。", p=0.02, cond=allc(has("job"), good(False)),
  eff=[vpct(-50), salp(-5, target=JOB), st(2)], after="社内の空気も重い。")
A("espp_boom", "業績好調", "espp", AU, "勤め先が過去最高益。", cond=allc(has("job"), lastf(keiki=rng(10))), p=0.15,
  eff=[vpct(20), cash(mul(SAL, 0.1))], after="持株が上がり、ボーナスも出た。")
A("espp_acquired", "会社が買収される", "espp", AU, "勤め先が大手に買収されることになった。", p=0.015, cond=has("job"),
  eff=[sell(1.5), prop("industry", set=IND, target=JOB)], after="持株は高く買い取られた。会社の看板も変わった。")
A("car_breakdown", "故障", "car", AU, "車が動かなくなった。", p=0.08, cond=anyc(selfp(used=True), selfp(age=rng(5))),
  opts=[O("直す", [cash(-220, "repair")], "修理に出した。"), O("売る", [sell()], "中古の値段で手放した。")])
A("car_accident", "事故", "car", AU, "交差点で接触事故を起こしてしまった。", p=0.015, eff=[cash(-450), st(2)], after="けが人はいなかったが、修理代がかさんだ。")
A("reit_offering", "増資", "reit", AU, "REIT が新しく投資口を発行すると発表した。", p=RARE, timing=SETTLE, eff=[vpct(-10)], after="1 口あたりの価値が薄まった。")
A("rental_vacancy", "空室", "rental", AU, "入居者が出ていった。次が決まらない。", p=0.08, cond=selfp(sublease=False),
  eff=[{"yield_mult": {"target": "self", "mult": 0, "years": 1}}], after="今年は家賃が入らない。")
A("rental_arrears", "家賃の滞納", "rental", AU, "入居者が家賃を払わなくなった。", p=0.03, cond=selfp(sublease=False),
  opts=[O("退去してもらう", [cash(-150), st(1)], "揉めた末に出ていってもらった。"),
        O("待つ", [{"yield_mult": {"target": "self", "mult": 0.5, "years": 1}}], "今年の家賃は半分しか入らない。")])
A("rental_repair", "大規模修繕", "rental", AU, "買ってから 15 年。外壁と屋上の大規模修繕が必要になった。", cond=selfp(chiku=rng(mod=15)), eff=[cash(-450, "repair")], after="修繕費を払った。")
A("rental_buyer", "高値の買い手", "rental", MO, "あなたの物件を相場より高く買いたいという人が現れた。", cond=lastf(keiki=rng(5)),
  opts=[O("売る", [sell(1.3)], "相場の 1.3 倍で売れた。"), O("断る", [], "まだ持っておく。")])
A("rental_sublease", "サブリースの勧誘", "rental", MO, "管理会社が、空室があっても毎年決まった家賃を払うと言う。空室は年 8%、滞納は年 3% で起きる。", cond=selfp(sublease=False),
  opts=[O("任せる", [prop("sublease", set=True), prop("occupancy", set=0.8)], "家賃は 2 割減ったが、空室の心配はなくなった。"), O("自分で管理する", [], "自分で入居者を探す。")])
A("rental_credit", "大家の信用", "rental", AU, "大家を 3 年続けた。銀行の担当者の態度が、目に見えて変わった。", cond=selfp(held_years=rng(3)), once=True,
  eff=[gskill("landlord")], after="家賃の入る人には、銀行は貸したがる。")
A("em_capital_control", "資本規制", "em_stock", AU, "投資先の国が、海外へのお金の持ち出しを禁止した。", p=0.03, eff=[lock(5)], after="値段は見えるのに、引き出せない。")
A("em_currency_crisis", "通貨危機", "em_stock", AU, "投資先の国の通貨が暴落した。", cond=lastf(enyasu=rng(None, -10)), p=0.3, timing=SETTLE, eff=[vpct(-40)], after="逃げ遅れた。")
A("em_boom", "急成長", "em_stock", AU, "投資先の国の経済が急成長している。", p=RARE, timing=SETTLE, eff=[vpct(60)], after="毎日のように高値を更新した。")
A("hy_default", "デフォルト", "high_yield", AU, "持っている債券の発行体が破綻した。", cond=thisf(keiki=rng(None, -10)), p=0.2, timing=SETTLE,
  eff=[vpct(-60), {"yield_mult": {"target": "self", "mult": 0, "years": 99}}], after="利子も止まった。")
A("fx_nightmare", "円高の悪夢", "fx_deposit", AU, "急激な円高。外貨預金がみるみる目減りしている。", cond=lastf(enyasu=rng(None, -10)), p=0.4,
  opts=[O("売る", [sell(), st(-1)], "損を確定させた。これ以上は減らない。"), O("待つ", [st(1)], "円安に戻るのを待つ。")])
A("sb_call", "早期償還", "structured", AU, "景気がよかったので、仕組債が早く返ってきた。", cond=lastf(keiki=rng(10)), eff=[sell(1.0, of="bought"), cash(mul(BOUGHT(), 0.08))], after="買った値段と 1 年分の利子が戻ってきた。")
A("sb_knock_in", "ノックイン", "structured", AU, "景気が大きく落ちて、仕組債がノックインした。", cond=thisf(keiki=rng(None, -15)), timing=SETTLE,
  eff=[vpct(-50), lock(5), st(2), cnt("knock_in")], after="契約書の小さな字に、ちゃんと書いてあった。")
A("va_cancel", "解約したい", "variable_annuity", MO, "変額年金保険を解約すれば、今すぐ cash になる。", cond=age(None, 64),
  opts=[O("解約する", [cash(mul(V(), 0.8)), lose()], "value の 8 割を受け取った。"), O("我慢する", [], "65 歳まで待つ。")])
A("lo_activist", "大株主として", "listed_own", MO, "株主総会の季節。大株主として経営に口を出せる。",
  opts=[O("口を出す", [st(2), chance(0.6, [vpct(20)], "改革がうまくいった。", [vpct(-10)], "経営陣とこじれた。")], "経営陣に改革を迫った。"), O("任せる", [], "経営陣を信じる。")])
A("golf_settai", "接待ゴルフ", "golf", W, "取引先から接待ゴルフに誘われた。", cond=allc(has("job"), age(26)),
  opts=[O("行く", [cash(-150), gain("recommend")], "取引先と打ち解けた。話を聞いた上司が、推薦を約束してくれた。"), O("行かない", [], "週末はゆっくり過ごす。")])
A("cr_exchange_fail", "取引所の破綻", "crypto", AU, "使っていた取引所がハッキングされ、破綻した。", p=RARE, eff=[lose(), st(2)], after="画面の数字は、もう開かない。")
A("cr_halving", "半減期", "crypto", AU, "4 年に 1 度の半減期が来た。新しく出回る量が半分になる。", cond=selfp(held_years=rng(mod=4)), timing=SETTLE, eff=[vpct(60)], after="値段が跳ね上がった。")
A("cr_password", "パスワード紛失", "crypto", AU, "ウォレットのパスワードを忘れた。", p=0.02,
  eff=[lock(99), {"unlock_chance": {"target": "self", "p": 0.2}}], after="毎年、ふと思い出すかもしれない。")
A("land_jiage", "地上げ", "land", AU, "あなたの土地を 3 倍で買いたいという業者が来た。", cond=selfp(location="station"), p=0.08,
  opts=[O("売る", [sell(3.0, of="bought"), cnt("redevelop")], "買った値段の 3 倍で売れた。"), O("断る", [], "土地は手放さない。")])

# ---------- 仕事 ----------
A("job_promotion", "昇進", "job", AU, "まじめな働きぶりが認められ、辞令が出た。", cond=promo_self(), p=0.07,
  eff=promote("self") + [st(1)], after="肩書きが変わった。名刺を刷りなおす。")
A("job_rotation", "異動", "job", AU, "別の部署への異動が決まった。", p=0.02, cond=allc(age(23), selfp(held_years=rng(3))),
  eff=[prop("industry", set=IND)], after="仕事の業界が変わった。")
A("job_boss_gacha", "上司ガチャ", "job", AU, "新しい上司がやってきた。", p=0.06,
  eff=[chance(0.5, [st(-2, "relationship")], "話の分かる上司だった。", [st(2, "relationship")], "外れだった。毎日が憂うつだ。")], after="")
A("job_big_project", "大型案件", "job", W, "大きなプロジェクトのリーダーを任されそうだ。", cond=selfp(rank=rng(3)),
  opts=[O("受ける", [cash(mul(SAL, 0.25)), st(2)], "やり切った。ボーナスが出た。"), O("断る", [], "今は無理をしない。")])
A("job_big_mistake", "大きなミス", "job", AU, "寝不足のまま進めた大事な取引で、大きなミスをしてしまった。", cond=allc(stress(5), hasnt("bad_mark")), p=0.06,
  eff=[st(1), gain("bad_mark")], after="始末書を書いた。しばらくは昇進できそうにない。")
A("job_restructure", "リストラ", "job", AU, "不景気で業績が落ち、会社が人を減らし始めた。", cond=allc(age(35), lastf(keiki=rng(None, -10)), good(False)), p=0.06, once=True,
  opts=[O("残る", [salp(-12, target="self"), st(1)], "会社には残れたが、salary は下がった。"), O("早期退職する", [cash(mul(SAL, 1.5)), lose()], "割増の退職金をもらって辞めた。来年、次の仕事を探せる。")])
A("job_bankrupt", "会社の倒産", "job", AU, "勤めていたベンチャーが倒産した。", cond=allc(selfp(industry="it"), good(False)), p=0.02,
  eff=[cash(mul(SAL, 0.5)), lose(), st(2)], after="失業手当が出た。来年、次の仕事を探す。")
A("sj_viral", "バズる", "side_job", AU, "副業の投稿が大きな話題になった。", cond=allc(selfp(maturity=rng(2)), notc(skill("side_hustler"))), p=RARE, eff=[cash(300), gskill("side_hustler")], after="コツをつかんだ気がする。")
A("sj_flame", "炎上", "side_job", AU, "副業の発言が炎上した。", p=0.02, eff=[st(2), prop("maturity", add=-2)], after="しばらく静かにしていよう。")
A("sj_discovered", "会社にばれる", "side_job", AU, "副業が会社にばれた。", cond=allc(has("job"), notc(era("金融緩和"))), p=RARE, once=True,
  opts=[O("副業をやめる", [lose(), st(-1)], "副業をたたんだ。週末が戻ってきた。"), O("続ける", [salp(-5, target=JOB)], "会社での評価は下がったが、続ける。")])
A("sj_independence", "独立の誘い", "side_job", W, "副業の顧客から、独立して専業でやらないかと言われた。", cond=selfp(maturity=rng(5)),
  opts=[O("独立する", [replace("startup")], "副業が会社になった。はじめの 3 年は出ていくばかりだ。"), O("副業のまま", [], "二足のわらじを続ける。")])
A("su_funding", "資金調達", "startup", W, "投資家が、会社に出資したいと言ってきた。", cond=selfp(stage="growth"),
  opts=[O("受ける", [cash(1120), prop("share", set=mul(P("share"), 0.5))], "まとまったお金を手にした。持分は半分になった。"), O("断る", [], "自分の会社は自分のものだ。")])
A("su_cash_short", "資金ショート", "startup", AU, "不景気で売上が止まり、来月の給料が払えない。", cond=allc(selfp(stage="seed"), lastf(keiki=rng(None, -10))), p=0.4,
  opts=[O("追加で出す", [cash(-600)], "私財をつぎ込んで乗り切った。"), O("畳む", [lose(), st(2)], "会社を畳んだ。")])
A("su_big_client", "大口顧客", "startup", AU, "大企業との取引が決まった。", cond=selfp(stage="growth"), p=0.08,
  eff=[prop("years_in_stage", add=1), cash(300)], after="次のステージが 1 年早く来る。")
A("su_ipo", "上場", "startup", AU, "景気の追い風に乗って、会社が上場の審査を通った。", cond=allc(selfp(stage="pre_ipo"), lastf(keiki=rng(5))),
  eff=[gain("listed_own", value=mul(P("share"), 3000, PRICE), paid=0), lose(), cnt("ipo")], after="鐘を鳴らした。")
A("su_acquisition", "買収の提案", "startup", W, "大手が会社を丸ごと買いたいと言ってきた。", cond=anyc(selfp(stage="growth"), selfp(stage="pre_ipo")),
  opts=[O("売る", [cash(mul(P("share"), 2000, PRICE)), lose()], "会社を売った。まとまったお金が入った。"), O("断る", [], "まだ育てたい。")])
A("fc_ipo", "友人の会社の上場", "friend_co", AU, "出資した友人の会社が上場した。", cond=selfp(years=rng(5)), p=0.12,
  eff=[cash(mul(P("invested"), 6)), lose()], after="出資した額の 6 倍になって戻ってきた。")
A("fc_bankrupt", "友人の会社の倒産", "friend_co", AU, "友人の会社が倒産したと連絡があった。", p=0.12, eff=[lose(), st(1)], after="出資したお金は戻らない。")
A("si_pass", "試験の結果", "self_invest", AU, "3 年間の勉強の成果。試験の結果発表の日だ。", cond=selfp(years_left=rng(None, 0)),
  eff=[chance(0.67, [replace("license")], "合格した。資格が手に入った。", [q("si_retry")], "あと一歩で不合格だった。")], after="")
A("si_retry", "もう一度受ける？", "self_invest", "followup", "ここであきらめるのは、もったいない気もする。",
  opts=[O("もう 1 年", [prop("years_left", set=1)], "もう 1 年がんばる。"), O("あきらめる", [lose(), st(-1)], "勉強をやめた。夜の時間が戻ってきた。")])
A("lic_allowance", "資格手当", "license", AU, "会社が、資格を持つ人の手当を増やした。", p=0.04, eff=[salp(1.5, target=JOB)], after="勉強してよかった。", cond=has("job"))
A("lic_open", "独立開業", "license", W, "資格を活かして、自分の事務所を開かないかと誘われた。", cond=allc(age(35, 60), has("job"), hasnt("startup")),
  opts=[O("独立する", [gain("startup"), lose(JOB)], "事務所を開いた。salary はもうない。"), O("残る", [], "会社に残る。")])

# ---------- 家族 ----------
A("sp_promotion", "配偶者の昇進", "spouse", AU, "配偶者が昇進した。", cond=allc(selfp(dual=True), age(29, 60)), p=0.05, eff=[prop("salary", add=mul(40, PRICE))], after="ケーキを買って帰った。")
A("sp_transfer", "配偶者の転勤", "spouse", FA, "配偶者に転勤の辞令が出た。", cond=allc(selfp(dual=True), age(None, 60)),
  opts=[O("ついていく", [prop("dual", set=False)], "家族で引っ越した。配偶者は仕事を辞めた。"), O("単身赴任してもらう", [lc(120, 3), st(1)], "週末だけ会う生活になった。")])
A("sp_fight", "夫婦げんか", "spouse", AU, "ストレスがたまって、ささいなことで大げんかになった。", cond=stress(6), p=0.15, eff=[st(1, "relationship")], after="家の空気が重い。")
A("sp_anniversary", "記念日", "spouse", FA, "今日は結婚記念日だ。",
  opts=[O("お祝いする", [cash(-220), st(-3)], "二人で食事に出かけた。"), O("家で静かに過ごす", [], "いつもの夕飯に、少しだけいいワインを開けた。")])
A("sp_return_work", "復職", "spouse", FA, "配偶者が、また働きたいと言う。", cond=allc(selfp(dual=False), age(None, 58)),
  opts=[O("応援する", [prop("dual", set=True)], "配偶者が仕事に戻った。家計は楽になり、家の中は慌ただしくなった。"), O("今のままがいい", [], "家のことを任せる。")])
A("sp_trip", "二人で旅行", "spouse", FA, "久しぶりに二人で旅行しないかと誘われた。",
  opts=[O("行く", [cash(-300), st(-3, "travel")], "温泉でゆっくりした。"), O("行かない", [], "また今度。")])
A("sp_chores", "家事の分担", "spouse", FA, "二人とも働いていて、家事が回らない。", cond=selfp(dual=True),
  opts=[O("家事代行を頼む", [cash(-220), st(-2)], "帰ると部屋がきれいになっている。"), O("早起きして片づける", [st(1), gskill("frugal")], "毎朝 1 時間の家事。無駄な買い物も減った。", cond=notc(skill("frugal"))),
        O("見ないふりをする", [], "床のほこりは、だれも口にしない。")])
A("sp_support", "支えてくれる", "spouse", AU, "疲れ切って帰ると、配偶者が黙って温かいお茶を出してくれた。", cond=stress(6), p=0.2, eff=[st(-2)], after="少しだけ、肩の力が抜けた。")
CH_ = "child"
A("ch_school", "小学校は私立か公立か", CH_, AU, "子供が 6 歳になる。小学校をどうするか。", cond=selfp(age=6),
  opts=[O("私立", [rep(6, [cash(-180)]), prop("gakuryoku", add=1)], "私立に通わせる。"), O("公立", [], "近所の小学校に通う。")])
A("ch_juku", "塾に行きたい", CH_, FA, "子供が、友達と同じ塾に行きたいと言う。", cond=selfp(age=rng(10, 15)),
  opts=[O("行かせる", [rep(3, [cash(-140)]), prop("gakuryoku", add=1)], "塾に通い始めた。成績が上がってきた。"), O("行かせない", [], "家で勉強させる。")])
A("ch_club", "部活", CH_, FA, "子供が運動部に入りたいと言う。道具も遠征もお金がかかる。", cond=selfp(age=rng(12, 17)),
  opts=[O("入らせる", [rep(3, [cash(-90)]), prop("pay_rate", add=8)], "毎日泥だらけで帰ってくる。体力と根性がついた。"), O("帰宅部", [], "家でのんびりしている。")])
A("ch_rebellion", "反抗期", CH_, AU, "子供が口をきいてくれない。", cond=selfp(age=rng(13, 16)), p=0.15,
  opts=[O("向き合う", [st(2), prop("gakuryoku", add=1)], "ぶつかり合った末に、少し分かり合えた。"), O("そっとしておく", [], "部屋のドアは閉まったままだ。")])
A("ch_hs_exam", "高校受験", CH_, AU, "高校受験の日。学力 3 以上なら、上の学校に受かる。", cond=selfp(age=15),
  eff=[iff(selfp(gakuryoku=rng(3)), [prop("gakuryoku", add=1), st(-2)], [st(1)])], after="合否が出た。")
A("ch_univ_exam", "大学受験", CH_, AU, "大学受験の年。進路と、学費をどうするかを決める。", cond=selfp(age=18),
  opts=[O("国立を目指す", [prop("edu_cost", set=500), st(-2)], "国立に受かった。学費は半分ですむ。", cond=selfp(gakuryoku=rng(4))),
        O("私立。学費は親が出す", [], "私立に進学した。"),
        O("私立。奨学金を借りさせる", [prop("edu_cost", set=mul(P("edu_cost"), 0.5)), prop("half_years", set=10)], "学費の半分は子供が奨学金を借りた。卒業して 10 年は、仕送りも半分だ。"),
        O("就職する", [prop("edu_cost", set=0), prop("pay_rate", add=-8)], "高校を出て働くことにした。")])
A("ch_abroad", "留学したい", CH_, FA, "子供が、海外の大学に行きたいと言う。", cond=selfp(age=rng(16, 20), gakuryoku=rng(3)),
  opts=[O("行かせる", [cash(-900), prop("gakuryoku", add=1), prop("pay_rate", add=15)], "空港で見送った。"), O("断る", [], "国内で頑張ってもらう。")])
A("ch_marriage", "子供の結婚", CH_, FA, "子供が結婚することになった。", cond=selfp(age=rng(25)), once=True,
  opts=[O("援助する", [cash(-450), st(-4)], "式の費用を援助した。"), O("しない", [], "自分たちの力でやってもらう。")])
A("ch_return_home", "出戻り", CH_, FA, "子供が仕事を辞めて、家に帰ってきたいと言う。", cond=selfp(age=rng(25), gakuryoku=rng(None, 2)),
  opts=[O("受け入れる", [lc(60, 5), st(-1)], "子供が家に戻ってきた。にぎやかな食卓は、悪くない。"), O("断る", [st(2)], "自分で頑張れと言った。夜、眠れなかった。")])
A("ch_first_word", "初めての言葉", CH_, AU, "子供が初めて、ママ、パパと言った。", cond=selfp(age=rng(1, 1)), eff=[st(-2)], after="疲れが吹き飛んだ。")
A("ch_sports_day", "運動会・発表会", CH_, FA, "今日は子供の運動会だ。でも、仕事の締め切りも迫っている。", cond=allc(selfp(age=rng(6, 12)), has("job")),
  opts=[O("見に行く", [salp(-1, target=JOB), st(-3)], "子供が一番になった。上司は、いい顔をしなかった。"), O("仕事を優先する", [cash(mul(SAL, 0.06)), st(1)], "手当はついた。あとで写真を見せてもらった。")])
A("ch_drink", "子供と晩酌", CH_, FA, "大人になった子供が、一緒に飲もうと誘ってくれた。", cond=selfp(age=rng(22)),
  opts=[O("いい店をおごる", [cash(-120), st(-3)], "子供の仕事の話を聞いた。立派になったものだ。"), O("また今度", [], "今日は疲れている。")])
PA = "parents"
A("pa_allowance", "仕送り", PA, AU, "親の年金だけでは暮らしが苦しいらしい。", cond=selfp(parent_age=rng(72)), p=0.04, once=True,
  eff=[gain("allowance")], after="毎年、少しずつ送ることにした。")
A("pa_collapse", "親が倒れる", PA, AU, "親が倒れたと連絡があった。", cond=allc(selfp(parent_age=rng(75)), age(None, 56)), p=0.05, once=True,
  eff=[q("ms_care")], after="介護をどうするか、決めなければならない。")
A("pa_quarrel", "親戚の揉め事", PA, AU, "実家の親戚の間で揉め事が起きた。", p=0.02, eff=[st(1, "relationship")], after="板挟みになって疲れた。")
A("pa_gift", "生前贈与", PA, FA, "親が、今のうちに少し渡しておきたいと言う。今もらうと、66 歳の相続は半分になる。", cond=selfp(parent_age=rng(68), gifted=False),
  opts=[O("受け取る", [cash(450), prop("gifted", set=True)], "ありがたく受け取った。"), O("断る", [], "まだ元気でいてほしい。")])
A("pa_visit", "帰省", PA, FA, "連休だ。実家に帰ろうか。", cond=hasnt("parents_room"),
  opts=[O("帰る", [cash(-150), st(-2)], "親の顔を見て安心した。"), O("帰らない", [], "電話だけしておいた。")])
A("pa_babysit", "親が孫の面倒を見る", PA, FA, "親が、孫の面倒を見てあげると言ってくれた。", cond=allc(selfp(parent_age=rng(None, 74)), has("child", age=rng(0, 8))), once=True,
  opts=[O("頼む", [lc(-60, 4), st(1)], "保育料が浮いた。育て方への口出しは増えた。"), O("頼まない", [], "自分たちで育てる。")])
A("pa_home_cooking", "おふくろの味", PA, AU, "疲れがたまって、ふと実家の味が恋しくなった。", cond=stress(5), p=0.1, eff=[st(-1)], after="実家に寄って、ご飯を食べた。")

# ---------- 暮らし（持ち家・趣味など）----------
HO = "home"
A("home_redevelop", "再開発の買い取り", HO, AU, "駅前の再開発で、あなたの家を 3 倍で買い取りたいという。", cond=selfp(location="station"), p=0.015,
  opts=[O("売る", [sell(3.0, of="bought"), cnt("redevelop")], "買った値段の 3 倍で売れた。"), O("断る", [], "この家を離れる気はない。")])
A("home_too_big", "家が広すぎる", HO, L, "子供たちが巣立って、家ががらんとしている。", cond=allc(selfp(bank_owned=False), has("child"), notc(has("child", age=rng(None, 21)))),
  opts=[O("売って賃貸へ", [sell(1.0, of="bought")], "買った値段で家を手放した。また家賃を払う暮らしだ。"), O("住み続ける", [], "思い出の詰まった家だ。")])
A("home_reverse", "リバースモーゲージ", HO, L, "銀行が、家に住んだままお金を借りられると言う。死んだら家は銀行のものになる。", cond=allc(age(65), selfp(bank_owned=False)),
  opts=[O("使う", [{"cashflow_add": {"target": "self", "amount": 130}}, prop("bank_owned", set=True), vpct(-100)], "毎年お金が入るようになった。家はもう自分のものではない。"), O("使わない", [], "家は残したい。")])
A("home_repair", "修繕", HO, AU, "買ってから 15 年。屋根と外壁が傷んできた。", cond=selfp(chiku=rng(mod=15)),
  opts=[O("直す", [cash(-560, "repair")], "修繕を終えた。"), O("直さない", [st(3)], "雨漏りが気になる。")])
A("home_flood", "水害", HO, AU, "大雨で川があふれ、川沿いの家が浸水した。", cond=selfp(location="river"), p=RARE,
  eff=[iff(has("fire_ins"), [], [cash(-900, "repair")]), st(2)], after="片付けに追われた。")
A("home_neighbor", "近所トラブル", HO, AU, "隣人との騒音トラブルが続いている。", p=0.02,
  opts=[O("我慢する", [st(2, "relationship")], "耳栓をして眠る。"), O("防音工事をする", [cash(-380)], "窓を二重にした。やっと静かになった。"), O("引っ越す", [sell(0.8, of="bought")], "急いで売ったので、安く手放した。")])
A("home_castle", "自分の城", HO, AU, "日曜の朝。自分の家の庭でコーヒーを飲む。", p=0.08, eff=[st(-2)], after="この家を買ってよかった。")
A("home_cohabit_parent", "親と同居", HO, AU, "介護が必要な親と、一緒に住むことにするか。", cond=allc(age(58, 58), has("parents")),
  opts=[O("同居する", [mod("介護の費用が半分", "event_effect_mult", 0.5, op="mul", years=5, effect="care_cost"), rep(5, [st(1)])], "親と同居を始めた。"), O("しない", [], "別々に暮らす。")])
MG = "mortgage"
A("mg_refi", "借り換え", MG, MO, "金利が下がっている。手数料を払って住宅ローンを借り換えれば、返済が減る。", cond=allc(lastf(kinri=rng(None, -5)), selfp(years_left=rng(5))),
  opts=[O("借り換える", [cash(-150), prop("payment", add=mul(-20, PRICE))], "毎年の返済が減った。"), O("そのまま", [], "手続きが面倒だ。")])
A("mg_prepay", "繰り上げ返済", MG, MO, "手元のお金で、住宅ローンを全部返してしまおうか。",
  opts=[O("全部返す", [settle(), st(-2)], "住宅ローンがなくなった。"), O("そのまま", [], "お金は手元に置いておく。")])
A("dc_alloc", "運用先の変更", "dc", MO, "会社から、DC の運用先を見直すよう案内が来た。",
  opts=[O("インデックスにする", [prop("allocation", set="index")], "株で増やす。"), O("国債にする", [prop("allocation", set="bond")], "安全に置いておく。")])
A("ei_cancel", "学資保険の解約", "edu_insurance", MO, "学資保険を解約すれば、今すぐ cash になる。",
  opts=[O("解約する", [cash(mul(V(), 0.7)), lose()], "払った額の 7 割が戻ってきた。"), O("続ける", [], "満期まで待つ。")])
A("mi_review", "保険の見直し", "medical_ins", MO, "保険の営業が、新しい医療保険をすすめてくる。手続きの費用がかかるが、毎年の保険料は下がる。", cond=selfp(held_years=rng(3)), once=True,
  opts=[O("乗り換える", [cash(-150), {"cashflow_add": {"target": "self", "amount": 15}}], "毎年の保険料が安くなった。"), O("そのまま", [], "今のままで十分だ。")])
PE = "pet"
A("pet_sick", "ペットの病気", PE, AU, "ペットの元気がない。", cond=selfp(age=rng(6)), p=0.12,
  opts=[O("手術する", [cash(-380), st(-1)], "手術はうまくいった。しっぽを振って帰ってきた。"), O("家で見守る", [st(2)], "そばにいてあげる。夜も眠れない。")])
A("pet_farewell", "お別れ", PE, AU, "長年連れ添ったペットが、静かに息を引き取った。", cond=selfp(age=rng(12)), p=0.25, eff=[lose(), st(4)], after="ありがとう。心に穴があいたようだ。")
HB = "hobby"
A("hb_recital", "発表会", HB, L, "趣味の仲間に、発表会に出ないかと誘われた。", cond=selfp(skill=rng(3)),
  opts=[O("出る", [cash(-150), st(-3), iff(allc(selfp(skill=rng(5)), hasnt("side_job")), [gain("side_job")])], "拍手を浴びた。"), O("出ない", [], "客席で聴いた。")])
A("hb_gear", "機材沼", HB, L, "新しい道具が欲しくてたまらない。",
  opts=[O("買う", [cash(-300), st(-2), prop("skill", add=1)], "新しい道具を手に入れた。"), O("我慢する", [], "今あるもので楽しむ。")])

# ---------- 負の資産 ----------
A("sc_arrears", "延滞の通知", "scholarship", AU, "cash が足りず、奨学金の引き落としができなかった。延滞の通知が届いた。", cond=cashc(None, 49), p=0.1,
  eff=[st(1), mod("カードローンが使えない", "card_loan_limit", 0, op="min", years=3)], after="カードローンの審査に通らなくなった。")
A("cl_revolving", "リボの罠", "card_loan", AU, "カードローンの返済が、いつの間にかリボ払いに切り替わっていた。", cond=selfp(balance=rng(1)), p=0.1,
  eff=[mod("カードローンの金利が 20%", "card_loan_rate", 0.20, op="max", years=3)], after="小さな字で、金利が書いてあった。")

# ---------- ストレスが起こすもの ----------
E("str_breakdown", "体を壊す", AU, "ストレスをため込みすぎた。ある朝、起き上がれなかった。", cond={"stress_at_least_threshold": "health_break_threshold"},
  eff=[iff(has("medical_ins"), [], [cash(-450)]), saltmp(0.7, 1), st(-3), iff(has("mortgage"), [chance(1 / 3, [lose({"asset": "mortgage"})], "団体信用生命保険が下りて、住宅ローンがなくなった。")])], after="しばらく休むことになった。")
E("str_burnout", "燃え尽き", AU, "もう何もやる気が起きない。心が空っぽだ。", cond=stress(10),
  eff=[prop("rank", add=-1, target=JOB), salp(-10, target=JOB), setstress(5), cnt("burnout")], after="役職を降りて、少し休むことにした。")
E("str_impulse", "衝動買い", AU, "ストレスがたまっている。気づいたら、高いものを買っていた。", cond=stress(5), p=0.12, eff=[cash(-300), st(-2)], after="少しすっきりした。")
E("str_drinking", "やけ酒", AU, "ストレスのせいで、毎晩の酒が増えている。", cond=stress(4), p=0.08,
  opts=[O("飲み続ける", [lc(40, 5), st(-2)], "酒代はかさむが、飲んでいる間は忘れられる。"), O("断酒する", [st(1)], "つらいが、やめた。")])
E("str_insomnia", "不眠", AU, "ストレスで、夜、眠れない。", cond=allc(stress(6), hasnt("insomnia")), p=0.1, eff=[gain("insomnia")], after="天井の木目を数えて朝になる。")
E("str_counseling", "カウンセリング", L, "疲れた顔を見た知人が、カウンセラーを紹介してくれた。", cond=stress(4),
  opts=[O("通う", [rep(3, [cash(-90)]), st(-4)], "話を聞いてもらうだけで、ずいぶん楽になった。"), O("通わない", [], "自分でなんとかする。")])
