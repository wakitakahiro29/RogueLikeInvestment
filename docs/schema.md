# 資産運用人生ゲーム：データの仕様（エンジンとの約束）

このフォルダの JSON が、ゲームの中身（資産・スキル・event）のすべて。エンジンは個々の資産・スキル・event の名前や id を知らなくてよい。知るべきなのは、この文書に書いた **語彙**（条件・効果・式・stat）だけ。新しい event や資産は JSON を足すだけで増やせる。語彙を増やすときだけ、エンジンを直す。

- `eras.json`：時代 6 と、期のはじめに出す年齢のひとこと（13 章）
- `assets.json`：資産 73（売れる 38、売れない 28、負 7）
- `skills.json`：スキル 57（boss 4、event でだけもらえるもの 21 を含む）
- `events.json`：event 292（節目 10、大きな出費 12、続き 4、仕事 24、家族 20、暮らし 28、お金 19、時代 56、チャンス 17、世界 14、自動 88）
- `titles.json`：称号（前半 9、後半 31）
- `vocab.json`：下の語彙の一覧（機械向け）。エンジンは起動時にこれと自分の実装を照らし合わせ、知らない語彙があれば止まる

ゲームの rule そのものは rule v5 の doc に従う。この文書は「データをどう読むか」だけを書く。

## 1. お金の単位

数だけで書いた金額（`"cash": -50`、`"living_cost": 30`、`"flow": 40`）は **20 歳時点の物価** で書いてある。エンジンは使うときに、その年の物価指数 `price_index`（20 歳で `rules.ts` の `MONEY` ＝ 0.4、毎年 ×(1 + インフレ)）を掛ける。`MONEY` は、ゲーム全体の金額の大きさを 1 か所で決める数。ゴールの 1 億（`GOAL`）には掛からない。はじめの salary や住宅ローンの返済のように、そのときの額を持たせるプロパティは、`mul(680, PRICE)` の形で書く。式で書いた金額（`{"mul": [{"var": "salary"}, 0.2]}` など）は、すでにその年のお金なので掛けない。

プロパティから金額を作る式（副業、起業した会社、子供の教育費と仕送り）は、物価と一緒に動かしたいので、式の中で `{"var": "price_index"}` を掛けてある。住宅ローンの返済は、借りたときの額のまま動かないので掛けない。

文の中に金額を書くときは `{300}` と書く。画面が今の物価に直して出す（`cash: -300` の札と同じ数になる）。

## 2. 1 年の流れと、データが使われる場所

1. **Map**：node を選ぶ。node の種類が event の山を決める（work / family / life / money / era / chance。休みと富裕層 `rich` は山なし）
2. **node の event**：その山の中から、`cond` を満たす event を `weight`（ない場合は 1）で 1 枚引く。引ける event がなければ life の山から引く
3. **自動の event**：pile が `world` と `auto` の event を全部判定する
   - pile `world`（世界の出来事）：いつも `chance` を持ち、先に判定する。下の「1 つまで」の数には入れない
   - `chance` がない event：`cond` を満たせば必ず起きる。数の上限はない
   - `chance` がある event：`cond` を満たしたうえで、その確率で起きる。こちらは 1 年に 1 つまで（引いた順）
   - `timing: "settlement"` の event はここでは判定せず、決算でファクターが出たあとに判定する。これらは cash を動かさない（value・ロック・プロパティ・ストレスだけ）
   - 節目と「必ず起きる event」のほかは、同じ event が 6 年は出ない。山から引く event も同じ
4. **取引所**（node が `market` か `rich` の年だけ）：この時点で今年の cash の出入りが全部見えている。ほかの年は、そのまま決算へ進む
5. **決算**：ファクターを出す → value を動かす → settlement の自動 event → cash の出入りを確定 → cash < 0 なら流動資産を自動で売る → それでも cash < 0 なら破産 → 各資産の `tick` を実行

選択肢のない event と選んだ結果は、画面を分けずに `notes` にためて、決算（`report.news`）でまとめて出す。pile `auto` の確率つき event は 3 年に 1 つまでで、取引所の年には判定しない。

節目（pile `milestone`）は `age` の年に、node の代わりに必ず出る。大きな出費（pile `trial`）も `age` の年に必ず出るが、同じ `age` の event から、`cond` を満たす 1 つを seed で選ぶ。Map には「大きな出費」とだけ出し、中身は着くまで見せない。同じ年に節目は置けない。続き（pile `followup`）は山に入らず、`queue_event` で呼ばれたときだけ出る。

## 3. event

```json
{"id": "ch_juku", "name": "塾に行きたい", "pile": "family", "source_asset": "child",
 "cond": {"self": {"age": {"min": 10, "max": 15}}},
 "text": "子供が、友達と同じ塾に行きたいと言う。",
 "options": [
   {"label": "行かせる", "effects": [...], "text": "塾に通い始めた。成績が上がってきた。"},
   {"label": "行かせない", "effects": [], "text": "家で勉強させる。"}]}
```

| key | 意味 |
| --- | --- |
| `id` `name` | id と、画面に出す名前 |
| `pile` | どの山に入るか |
| `source_asset` | この資産を持っているときだけ山に入る。持っている数だけ候補になり、その 1 つが `self` になる |
| `age` | 節目と大きな出費だけ。出る年齢 |
| `cond` | 出る条件（4 章）。なければいつでも |
| `chance` | 自動の event の、1 年あたりの確率 |
| `timing` | `"settlement"` なら決算で判定 |
| `weight` | 山から引くときの重み。既定 1 |
| `once` | true なら一生に 1 回 |
| `text` | **選ぶ前のテキスト** |
| `effects` | 選ぶ前に必ず起きる効果（あれば） |
| `options` | 選択肢。`label`、`effects`、`text`（**選んだあとのテキスト**）、`cond`（出す条件。満たさない選択肢は出さない） |
| `after` | 選択肢がない event の、**起きたあとのテキスト** |

**起きた理由**：エンジンが `cond`・`chance`・`source_asset` から「ストレスが 5 あるから（4 以上で起きる）」のような文を作り、event の画面に出す。event の側に理由を書かなくてよい。

**選ぶ前に見えるもの**：エンジンが `effects` から札を作る（`src/engine/describe.ts`）。確率と、当たり・外れの中身も全部出る。

**二択には得と損**：どの選択肢も、ほかより一方的に得にしない。見返りは、札で見えるもの（cash・資産・スキル・ストレス）で渡す。選択肢でスキルを渡す event は、もう持っている人に起きないよう `cond` に `not has_skill` を付ける（`build.py` が検査する）。

`chance` 効果（5 章）には、結果ごとのテキスト `then_text` / `else_text` がある。選んだあとの画面では、option の `text` のあとに、起きた側のテキストを続けて出す。

## 4. 条件（`cond`）

1 つの object の中の key は全部 AND。範囲は `{"min": a, "max": b, "eq": c, "mod": n}`（`mod` は「n で割り切れる」）。

| key | 意味 |
| --- | --- |
| `age` `stress` `cash` | 自分の年齢・ストレス・cash の範囲 |
| `era` | 今の時代がこのどれか |
| `self` | `source_asset` のプロパティの範囲。`held_years`（持った年数）、`down_streak`（value が続けて下がった年数）、`balance`（借金の残高）、`value_ratio`（value ÷ 買った値段）はエンジンが持つ |
| `has` | 資産を持っている。`{"asset": id, "where": {プロパティの範囲}, "count": 範囲}` |
| `not` `any` `all` | 否定・OR・AND |
| `has_skill` | スキルを持っている |
| `last_factor` | 去年のファクターの範囲（%）。`keiki` `kinri` `enyasu` `inflation` |
| `factor_this_year` | 今年のファクター（決算でだけ使える） |
| `counter` | 記録の数の範囲 |
| `flag` | flag の値が一致 |
| `count_class` | 種類ごとの資産の数の範囲。`{"non_tradable": 範囲}` |
| `passive_income_ratio` | 配当・利子（65 歳からは年金も）÷ 生活費 |
| `tradable_kinds` | 持っている売れる資産の種類の数 |
| `year_in_act` | 期の中で何年目か（0〜14） |
| `good_times` | 今が景気のよい段階か（`eras.json` の `phases[].good`）。`false` を付けた event は、よい時代には起きない |
| `asset_worth` | その資産の value の合計（20 歳の物価に直した額）の範囲。`{"asset": id, "range": 範囲}` |
| `reached` | 総資産（cash ＋ 資産 − 借金）が 1 億（`GOAL`）に届いているか（称号で使う） |
| `bankrupt` | cash < 0 か（称号で使う） |
| `asset_share` | 総資産のうち、その資産が占める割合。`{"asset": id, "range": 範囲}` |
| `stress_at_least_threshold` | ストレスが、その stat（例：`health_break_threshold`、既定 7）以上 |

## 5. 効果（`effects`）

効果は list で、上から順に実行する。1 つの効果は、下の key を 1 つだけ持つ。`target` は `"self"` か `{"asset": id, "where": {範囲}}`（その資産を全部。where があれば合うものだけ）。`{"class": "tradable"}` はその種類の資産を全部、`{"class": "tradable", "tag": "stock"}` は tag も合うものを全部（どちらも `value_fixed` の資産は除く）。

| key | 意味 |
| --- | --- |
| `cash` | cash をその場で増減（決算までは負でもよい）。`src` はタグ（`repair` `care` など。スキルの効果の倍率が掛かる） |
| `cash_pct` | cash を % で増減 |
| `stress` | ストレスを増減（0〜10）。`src`：`crash` `relationship` `travel` など |
| `stress_set` | ストレスをこの値にする |
| `living_cost` / `living_cost_pct` | 生活費を足す / % で変える。`years` があればその年数だけ |
| `flow` | 毎年の cash の出入りを足す（`years` がなければずっと）。`tag` は名前 |
| `salary_pct` | salary を % で変える。式も書ける（`target` がなければ仕事）。`src`：`promotion`（昇進。出世頭と業界の `promotion_mult` が掛かる）、`job_change`（転職。`job_change_salary_pct` が足される） |
| `salary_mult` | salary を `years` 年だけ何倍かにする |
| `gain_asset` | 資産を得る。`{"asset", "value", "paid", "props"}`。`paid` はこれまでの収支に入る払った額（負なら受け取った額） |
| `lose_asset` | 資産を失う（`target`） |
| `replace_asset` | 資産を別の資産に変える。収支は引き継ぐ |
| `prop` | プロパティを `add` / `set` する。数は 0 未満にならず、資産に `prop_range` があればその範囲で止まる |
| `value_pct` / `value_add` | value を % / 額で動かす |
| `lock` | `years` 年ロック（99 は死ぬまで） |
| `unlock_chance` | ロック中、毎年 `p` で解ける |
| `sell` | value（`of: "bought"` なら買った値段）× `mult` で売る |
| `buy` | 資産を `amount` 分買う |
| `settle` | 借金の残り（`balance`）を cash で全部返す |
| `chance` | 確率 `p` で `then`、外れたら `else`。それぞれのテキストを出す |
| `if` | 条件 `cond` で `then` / `else` |
| `later` | `in` 年後に `effects` を起こし、`text` を出す |
| `repeat` | 今年から `years` 年、毎年 `effects` を起こす |
| `modifier` | stat（7 章）を一時的に変える。`years` か `until: "act_end"`。画面に出す `text` が必ず要る |
| `market_offer` | 資産を 取引所の候補に必ず出す（次に開く 1 回だけ。年数はない） |
| `offer_skill` | スキルを次の候補に必ず入れる |
| `gain_skill` | スキルをその場でもらう。もう持っていれば何も起きない |
| `queue_event` | event を `in` 年後に必ず出す |
| `counter` | 記録を `add` する（称号の条件に使う） |
| `flag` | flag を立てる。`years` があればその年数で消える。使えるのは 12 章の 2 つだけ |
| `yield_mult` / `yield_add` | 配当・利子の倍率 / 足し算（`years` あれば一時的） |
| `cashflow_add` | 資産の毎年の cash flow を足す |
| `fx_bet` | 決算で 賭け金 × (1 + leverage × 今年のファクター) を返す。0 より下にはならない |
| `contest` | 決算で指標が条件を満たせば賞金 |
| `factor_shift` | 今年から `years` 年、決算のファクターに `add`（%、5 刻み）を足す。時代の説明の画面にも出る |

## 6. 式（金額や値に書けるもの）

数のほか、次の object を書ける。

| key | 意味 |
| --- | --- |
| `var` | `salary` `living_cost` `price_index` `cash` `stress` `age` `asset_total` `liquid_total`（流動資産） `factor_last.keiki` など |
| `prop` | 自分（`self`）のプロパティ |
| `asset_prop` | `[資産 id, key]`。その資産の最初の 1 つのプロパティ |
| `value` / `bought` | 自分の value / 買った値段 |
| `mul` `add` `max` `min` | 計算 |
| `era_map` | 時代ごとの値 |
| `random` | `[lo, hi]` の整数（資産を作るときだけ） |
| `random_choice` | 候補から 1 つ |

## 7. stat（スキルと資産の `modifiers`、効果の `modifier`）

```json
{"stat": "living_cost_mult", "op": "mul", "value": 0.9, "when": {条件}, "filter": {...}}
```

`op` は `add`（足す）・`mul`（掛ける）・`max` / `min`（その値以上 / 以下にする）・`set`（置き換える）。`when` を満たす年だけ効く。資産の modifiers の `when` の `self` は、その資産。エンジンが実装する stat は次のとおり。

| stat | 意味 |
| --- | --- |
| `living_cost_mult` / `living_cost_add` | 生活費の倍率 / 足し算 |
| `stress_living_cost_mult` | ストレスで増える生活費の倍率 |
| `stress_per_year` | 毎年のストレスの増減 |
| `stress_gain_mult` | ストレスが上がるときの倍率。`filter.src` があればその `src` だけ |
| `health_break_threshold` | 体を壊すストレスの値（既定 7） |
| `salary_mult` | salary の倍率 |
| `salary_exposure_add` | salary のファクター倍率に足す（`filter.factor`） |
| `promotion_salary_mult` | 昇進の salary アップの倍率 |
| `keep_rank_on_job_change` | 転職で段階を下げない（今は転職の event が `has_skill` で見ている） |
| `job_change_salary_pct` | 転職の salary の変化に足す |
| `work_after_65` | 65 歳を過ぎても仕事を続ける設定 |
| `pension_option` | 年金の開始年齢と倍率の選択肢 |
| `gain_mult` | value が上がった年の上がり幅の倍率（`filter.asset_ids`） |
| `gain_mult_per_held_year` | 上がった年、上がり幅に 持った年数 × 値 を足す（`filter.cap_years`） |
| `value_change_mult` | value の動きの倍率（上も下も） |
| `exposure_add` | 資産のファクター倍率に足す（`filter.factor`、`filter.asset_ids`） |
| `new_buy_bonus` | 今年買った分に、今年の決算で足す。いつ効くかは `when` で書く |
| `yield_add_per_held_year` | 配当・利子に 持った年数 × 値 を足す（`filter.min_yield`、`filter.cap`） |
| `auto_invest_salary_ratio` / `auto_invest_mult` | 積立の salary 比率 / 倍率 |
| `locked_sell_ratio` | ロック中の資産を value × この比率で売れる（`filter.per_year` は年の回数） |
| `loan_rate_mult` | 銀行ローンの金利の倍率 |
| `loss_mult` | value の下がり幅の倍率 |
| `preview_era` | 次の時代が、時代の画面で分かる（true） |
| `loan_limit_mult` | 銀行ローンの枠の倍率 |
| `card_loan_limit` / `card_loan_rate` | カードローンの枠 / 金利 |
| `market_offer_count` | 取引所の候補の数に足す |
| `preview_factor` | 取引所で、今年の決算での値（%。大暴落も入れる）が先に見えるファクター |
| `event_weight_mult` | event の重みの倍率（`filter.event_ids`） |
| `event_effect_mult` | 効果の倍率（`filter.effect`：`living_cost_down` は生活費を下げる効果、`care_cost` は src `care` の出費、`repair_cost` は src `repair` の出費、`travel_stress` は src `travel` のストレス） |
| `prop_gain_mult` / `prop_gain_add` | プロパティが上がるときの倍率 / 足し算（`filter.asset_ids`、`filter.key`） |
| `stage_years_add` | 起業した会社のステージに要る年数に足す |

## 8. 資産

| key | 意味 |
| --- | --- |
| `class` | `tradable`（ロック中を含む）/ `non_tradable` / `liability` |
| `appear` | 取引所に出る期（`acts`）や時代（`eras`）。`source: "event"` は event でだけ手に入る |
| `text` | 資産の性質を言葉で書いた短い文。数字は書かない（配当・倍率・ロックなどは、画面が下の key から、インカムとキャピタルに分けた色つきの札にする） |
| `mtm` | value の動き：`mu` ＋ Σ `x[f]` × ファクター（%）＋ `vol` × 正規乱数 |
| `mtm_by_prop` | プロパティの値で `mtm` を差し替える |
| `fee` | 毎年 value から引く割合 |
| `yield` | 毎年の配当・利子（value に対する割合。式も可） |
| `lock_on_acquire` | 手に入れたときのロック：`{"years"}`、`{"until_age"}`、`"forever"`。流動性の低さは、これだけで表す |
| `shop` | 富裕層マーケット（node `rich` に進んだ年の Market）に並ぶ。`{"price", "tier"}`。price は 20 歳の物価で、売れる資産なら最低の額。tier（0〜4）ごとに 1 つ並ぶ。ここでだけ手に入るものは `appear` を `source: "shop"` にする。スキルにも同じ key をつける |
| `surrender` | 解約の割合。ロック中でも、value のこの割合で売れる（学資保険・変額年金） |
| `value_fixed` | value が動かない |
| `maturity_years` / `on_maturity` | 満期と、そのときの効果 |
| `props` | プロパティの初期値 |
| `prop_range` | プロパティの範囲。`{"rank": [1, 5]}` |
| `cashflow` | 毎年の cash の出入り。`when`、`amount`。`adds_value` は払った分を value に足す、`reduces_value` は受け取った分を value から引く。`kind`：`salary`（業界・ファクター・salary の stat が掛かる）、`pension`（65 歳から配当・利子と同じに数える） |
| `modifiers` | 持っている間に効く stat |
| `tick` | 決算の最後に毎年起きる効果 |
| `balance` / `expire_when` | 借金の残り / 消える条件 |
| `luck` | 年のはじめに、毎年 `p` で起きること。`{"p", "effects", "text", "when"}`。起きた年だけ、出来事として見せる |
| `engine_managed` | エンジンが中身を持つ（銀行ローン、カードローン）。借りた年ごとに 1 つできて、`balance`（残り）と `years_left`（残り年数）を持つ |
| `quit` | true なら、取引所の年に、資産の画面からやめられる（会員、サブスク、社宅など） |
| `industries` `stages` | 仕事の業界の表、起業のステージの表（今のステージは `props.stage`、そこでの年数は `props.years_in_stage`） |
| `add_job_exposure` `buy_bonus` `requires` | 仕事の業界の倍率を足す / 買うと会社が上乗せ / 取引所に出す条件 |
| `on_era_end` | その時代の期が終わる年の効果 |

`assets.json` の一番上には、プロパティを画面に出すときの名前 `prop_labels` と値の名前 `prop_values`、20 歳の物価で持っていて画面では今の物価に直して出す額 `prop_money` もある。ここにないプロパティは画面に出さない。

`appear.acts` がある資産は 取引所に並ぶ（`source: "event"` が付いていても並ぶ。医療保険・火災保険がこれ）。売れない資産は cash 0 で手に入り、1 つまで。

## 9. スキル

`modifiers`（7 章）と、取ったときに 1 回だけ起きる `on_acquire`（5 章の効果）を持つ。`boss` が true のものは期の終わりに 3 つから 1 つ選ぶ。`source: "event"` のものは候補に出ず、event の `gain_skill` でだけもらえる。

## 10. 記録（称号に使う）

エンジンは、起きた event、選んだ選択肢、`counter` の値を全部記録する。今のデータが使う counter は `job_change` `fraud` `lottery` `world_trip` `redevelop` `knock_in` `ipo` `burnout` `divorce`。

エンジンが自分で数える counter もある：`gain.<資産 id>`（手に入れた回数）、`buy.<資産 id>`（買った回数）、`stress_down.<山>`（その山の event でストレスが下がった回数）、`loan_max_years`（銀行ローンを枠の 95% 以上借りた年数）。

## 11. 称号（`titles.json`）

- `endings`：前半（終わり方）。上から順に見て、最初に `cond` を満たしたもの
- `lives`：後半（生き方）。`timing: "end"` は人生の終わりに、`"ever"` は毎年の決算のあとに判定し、一度でも満たせば取れる。画面に出すのは `rarity` がいちばん大きいもの

## 12. エンジンが読む flag

使える flag は次の 2 つだけ。ほかの flag は player に見えないので、`build.py` が止める。覚えておきたいことは、資産かスキルとして渡す（例：上司の推薦、根性）。

| flag | 意味 |
| --- | --- |
| `work_until` | この年齢になるまで、65 歳を過ぎても salary が出る（再雇用） |
| `auto_invest_paused` | 積立を止めている |

## 13. 時代（`eras.json`）

| key | 意味 |
| --- | --- |
| `id` | 時代の名前。`cond` の `era`、`era_map`、`appear.eras` はこの名前で書く |
| `text` / `hint` | 時代の説明の画面に出す、定性の文と攻略の手がかり |
| `deposit` / `loan` | 預金の利子 / 銀行ローンの金利の倍率 |
| `first` | 第 1 期はいつもこの時代。1 つだけにつける |
| `phases` | 期の中の段階。`from`（期の何年目から）、`name`、`bias`（毎年かならず表の値に足す %）、`crash`（毎年、大暴落（景気がさらに −15%）が起きる確率。書かなければ起きない）、`good`（景気のよい段階か。`cond` の `good_times` が読む） |

`acts` は期ごとのひとこと（4 つ）。期が変わったときの 1 画面に、年齢と一緒に出す。

1 つの人生で同じ時代は 2 度引かない。

## 14. その場で作る中身（ブランチ `act-events`）

AI に event・資産・スキルを 1 つの話としてまとめて作らせる仕組み。AI はまだつないでいない。`Game.addMade(下書き, years)` が下書きを調べて直し、`state.made` に入れる。もとの json は変わらない。

- 下書きを読む・直す：`src/engine/made.ts`。部品を資産・スキルの語彙に直す、札を作る、値打ちを見積もる：`src/engine/parts.ts`
- 作った event は pile `made`。出る番が来たら、道の event（仕事・家族など）の代わりに出るので、画面の数は増えない。節目・取引所・休みの年は、次の道の年まで待つ
- 見本は `src/ui/samples.ts`。`?made` をつけて開くと、見本の話を混ぜて遊べる

下書きの形：

```json
{"things": [{"key": "inn", "kind": "asset", "name": "港町のゲストハウス", "text": "…",
   "parts": [{"cash": 70}, {"cash": 220, "when": {"last_factor": {"enyasu": {"min": 5}}}}], "years": 12, "end": 200}],
 "events": [{"key": "trip", "name": "終点の港町", "text": "…", "options": [
   {"label": "宿を引き継ぐ", "text": "…", "effects": [{"gain": "inn"}, {"stress": 1}, {"next": "storm", "in": 4}]}, …]}]}
```

| 場所 | 書けるもの |
| --- | --- |
| `kind` | `asset`（売れないもの）、`stock`（値動きして、取引所で売り買いするもの）、`skill` |
| `parts` | `cash`・`grow`（cash の 1 年ごとの増減）・`stress`・`living`（%）・`salary`（%）・`gain` / `loss`（value の上がり幅・下がり幅 %）・`tough`（体を壊すストレスの値）・`luck`（`p`・`text` と `cash`・`stress`・`value`）。`when` で条件をつける |
| `when` | `era`・`last_factor`・`age`・`stress`・`has`・`lacks`（資産の id か、いっしょに作る資産の key） |
| `market` | `stock` の `x`（ファクターの倍率）・`fixed`・`swing`（ぶれ）・`yield`・`lock` |
| 選択肢の `effects` | `cash`・`stress`・`living`（`years`）・`salary`・`gain`（key）・`lose`・`change`（毎年の cash を変える）・`chance`・`next`（続きの event と `in` 年後） |
| event の `needs` | この資産・スキルを持っているときだけ出る。`lose` と `change` の相手にもなる |

直し方（捨てるより、直して通す）：

- はみ出した数は幅（`LIMIT`）の端に寄せる。読めない条件と効果は外す
- 強すぎる選択肢は、手に入るものの値打ちの 25%（`ENTRY`）まで入口の cash を上げる。強すぎる `stock` は、固定の値動きを下げる
- 損が大きすぎる選択肢には、見返りの cash をつける。損なだけのスキルは損な部品を外し、損なだけの資産は 5 年でなくなる
- どの点でも負けている選択肢は外す。形がおかしいもの、選ぶ意味のある選択肢が 2 つ残らないものは、理由を返して使わない

題材（金融商品・実在の名前・不適切な話など）の検査は、まだ入れていない。`npm run sim -- made=1` は、でたらめな下書き（`src/sim/made.ts`）を期ごとに混ぜて測る。

### 14.1 中身を全部 AI が作る版（夢をかなえる）

`Game.start(db, seed, wish)` で始めると、この版になる（`state.wish` にプレイヤーが書いた夢と世界）。20〜60 歳、10 年 × 4 期。

- 期のはじめは map が空（`game.waiting`）。画面が `/api/act` に今のまとめ（`src/engine/act.ts` の `actContext`）を送り、Gemini の答えを `Game.addAct(下書き)` が読む（`made.ts` の `readAct`）。読めなければ `useClassic()` で、その期はふつうの中身で進む
- 下書き：`dream`・`job`（最初の期だけ）、`era`、`things`、`dream_event`、`events`。形は `src/ai/schema.ts`（JSON Schema。Gemini の `responseJsonSchema` に渡す）。指示文は `src/ai/prompt.ts`
- 金額は、AI が今の物価の万円で書き、`readAct` が 20 歳の物価に直してから幅に寄せる
- 夢（`state.dream`）：`money` は総資産が `amount`（万円。物価で動かさない）に届けばかなう。`asset` は夢の資産（key `dream`）を手に入れ、`hold` 年持てばかなう。夢の資産を手に入れる選択肢は、値段も損得の直しも、AI が書いたまま
- map（`map.ts` の `makeActMap`）：期の 1 年目と 6 年目は取引所、9 年目は夢の event（`pile: 'dream'`）、ほかの年は作った event を 2 つまで。足りない年は休み。続き（`next`）は、来た年にどのマスでも出る
- 取引所には、その期に作った `stock` だけが並ぶ。前の期に作った資産は、`actContext` の `holdings[].key`（id）で名指しできる
- 時代は期ごとに作り、`state.eras` の その期を置きかえる。自動の event・スキルの年・boss スキルは出さない
- Gemini を呼ぶのは `src/ai/gemini.ts`。本番は Cloudflare Worker（`worker/index.ts`、キーは secret `GEMINI_API_KEY`）、手元は `vite.config.ts` の中継（キーは `.env.local`）。ブラウザはキーを持たない
- `npm run sim -- ai=1` は、でたらめな 1 期分（`randomAct`）で止まらずに進むかを見る。URL に `?sample` をつけると、AI を呼ばずにお手本の 1 期分（`src/ui/samples.ts` の `ACT_SAMPLE`）で遊べる
