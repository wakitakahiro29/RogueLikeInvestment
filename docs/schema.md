# 資産運用人生ゲーム（AI 版）：データの仕様（エンジンとの約束）

中身（時代・event・資産・スキル・夢）は、10 年ごとに Gemini が作る（14 章）。エンジンは個々の中身の名前や id を知らない。知るのは、この文書に書いた **語彙**（条件・効果・式・stat）だけ。AI の下書きは `src/engine/made.ts` がこの語彙に直してから使う。語彙を増やすときだけ、エンジンを直す。

`data/` に残る json は、どの人生でも同じ土台だけ：

- `eras.json`：AI が使えないときの予備の時代 6 と、期のはじめに出す年齢のひとこと（13 章）
- `assets.json`：エンジンが使う資産（銀行ローン・カードローン）
- `titles.json`：称号（11 章）
- `scenes.json`：event の場面に使える絵の名前
- `vocab.json`：下の語彙の一覧（機械向け）。エンジンは起動時にこれと自分の実装を照らし合わせ、知らない語彙があれば止まる
- `events.json`・`skills.json`：空（中身は AI が作る）

## 1. お金の単位

数だけで書いた金額（`"cash": -50`、`"living_cost": 30`、`"flow": 40`）は **20 歳時点の物価** で書いてある。エンジンは使うときに、その年の物価指数 `price_index`（20 歳で `rules.ts` の `MONEY` ＝ 0.4、毎年 ×(1 + インフレ)）を掛ける。夢の額（`dream.amount`）には掛けない。salary のように、そのときの額を持たせるプロパティは `mul(680, PRICE)` の形で書く。式で書いた金額（`{"mul": [{"var": "salary"}, 0.2]}` など）は、すでにその年のお金なので掛けない。

AI は今の物価の万円で書く。`readAct` が 20 歳の物価に直してから幅に寄せる。文の中の金額は `{300}` と書くと、画面が今の物価に直して出す。

## 2. 1 年の流れ

1. **Map**：マスを選ぶ。マスは 取引所（`market`）・作った event（`made`）・夢の event（`dream`）・休み（`rest`）の 4 つ
2. **event**：マスの event。前の年に予約された続き（`queue_event`）があれば、それも出る
3. **取引所**（取引所のマスの年だけ）：この時点で今年の cash の出入りが全部見えている
4. **決算**：ファクターを出す → value を動かす → cash の出入りを確定 → cash < 0 なら流動資産を自動で売る → それでも cash < 0 なら破産 → 各資産の `tick` を実行 → 夢の判定

選択肢のない event と選んだ結果は、画面を分けずに `notes` にためて、決算（`report.news`）でまとめて出す。

## 3. event

AI の下書き（14 章）は、`made.ts` がこの形に直す。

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
| `pile` | `made`（作った event）・`dream`（夢の event）・`followup`（続き）・`notice`（知らせ） |
| `source_asset` | この資産を持っているときだけ山に入る。持っている数だけ候補になり、その 1 つが `self` になる |
| `cond` | 出る条件（4 章）。なければいつでも |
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

`modifiers`（7 章）と、取ったときに 1 回だけ起きる `on_acquire`（5 章の効果）を持つ。AI 版では、event の `gain_skill` でだけもらえる。

## 10. 記録（称号に使う）

エンジンは、起きた event、選んだ選択肢、`counter` の値を全部記録する。エンジンが自分で数える counter：`gain.<資産 id>`（手に入れた回数）、`buy.<資産 id>`（買った回数）、`loan_max_years`（銀行ローンを枠の 95% 以上借りた年数）。

## 11. 称号（`titles.json`）

- `endings`：前半（終わり方。夢がかなった年齢や破産）。上から順に見て、最初に `cond` を満たしたもの
- `lives`：後半（生き方）。`timing: "end"` は人生の終わりに、`"ever"` は毎年の決算のあとに判定し、一度でも満たせば取れる。画面に出すのは `rarity` がいちばん大きいもの

## 12. エンジンが読む flag

使える flag は次の 2 つだけ。ほかの flag は player に見えないので、`build.py` が止める。

| flag | 意味 |
| --- | --- |
| `work_until` | この年齢になるまで、65 歳を過ぎても salary が出る |
| `auto_invest_paused` | 積立を止めている |

## 13. 時代

AI が期ごとに 1 つ作る（14 章の `era`）。`eras.json` は、AI が使えない期の予備。

| key | 意味 |
| --- | --- |
| `id` | 時代の名前。`cond` の `era` はこの名前で書く |
| `text` / `hint` | 時代の画面に出す、定性の文と攻略の手がかり |
| `deposit` / `loan` | 預金の利子 / 銀行ローンの金利の倍率 |
| `phases` | 期の中の段階。`from`（期の何年目から）、`name`、`bias`（毎年かならず表の値に足す %）、`crash`（毎年、大暴落が起きる確率）、`good`（景気のよい段階か） |

`acts` は期ごとのひとこと（4 つ）。期が変わったときの 1 画面に、年齢と一緒に出す。

## 14. AI が作る中身（夢をかなえる）

`Game.start(db, seed, wish)` で始める。`wish` はプレイヤーが書いた夢と世界。20〜60 歳、10 年 × 4 期。

- 期のはじめは map が空（`game.waiting`）。画面が `/api/act` に今のまとめ（`src/engine/act.ts` の `actContext`：夢・お金・持ち物・スキル・前の 10 年の選択）を送り、Gemini の答えを `Game.addAct(下書き)` が読む（`made.ts` の `readAct`）。作れなければ、2 期目からは `useQuiet()` で取引所と休みだけの 10 年にできる
- 下書き：`dream`・`job`（最初の期だけ）、`era`、`stocks`、`assets`、`skills`、`events`（10 本）、`dream_event`。形は `src/ai/schema.ts`（JSON Schema。Gemini の `responseJsonSchema` に渡す）。指示文は `src/ai/prompt.ts`。`readAct` は、まずこれを `things` の形（下の表）に直してから読む（`made.ts` の `plain`）
- 夢（`state.dream`）：`{ name, text, asset, price, pieces }`。夢のかけら（`pieces`：資産の id 3 つ）を全部持ち、夢の event で `price`（20 歳の物価）を払って夢の資産（`asset`）を手に入れると、かなう。AI は最初の期に `dream.price` と `dream.pieces`（かけらの名前・説明・毎年の cash とストレス）を書く。夢の資産が `assets` になければ夢の名前で作る。夢を手に入れる選択肢には、かけらを全部持つ条件（`cond.all`）がつく。`dream_event` に夢の選択肢がなければ足す。まだ持っていないかけらが、その期のどの選択肢でも手に入らなければ、道の event に選択肢を足す
- map（`map.ts` の `makeActMap`）：期の 1 年目と 6 年目は取引所、9 年目は夢の event（pile `dream`。2 期目＝30 代から）、ほかの年に event を 1 本ずつ。余った分は 2・4・7 年目の 2 本目になり、そこが分かれ道（次の年に合流する）。足りない年は休み
- 夢の値段：夢の event で夢を手に入れる選択肢の cash は、エンジンが `dream.price`（今の物価）にそろえる。2 期目からは、かけらを `piece1`〜`piece3`（`actContext` の `dream.pieces[].key`）で名指しできる。選択肢が 1 つしかない event には「見送る」（ストレス ＋1）を足す
- 取引所には、その期に作った投資先だけが並ぶ。前の期に作った資産は、`actContext` の `holdings[].key`（id）で名指しできる
- 次の期を頼むとき、`actContext` の `story` に、前の 10 年で選んだこと（出来事・選択肢・選んだあとの文・手に入れたもの）を入れる。AI は話の材料として使う（無理につながせない）
- Gemini を呼ぶのは `src/ai/gemini.ts`。本番は Cloudflare Worker（`worker/index.ts`、キーは secret `GEMINI_API_KEY`）、手元は `vite.config.ts` の中継（キーは `.env.local`）。ブラウザはキーを持たない

AI の答えの部品：

| 場所 | 書けるもの |
| --- | --- |
| `stocks[]` | `likes`（上がると値上がりするファクター）・`hates`・`risk`（`safe` / `normal` / `wild`）・`lock`（10 年ロックで少し多く増える）。数はエンジンが決める（`made.ts` の `RISK`） |
| `assets[]` | `cash`（毎年）・`stress`（毎年）・`years`（何年でなくなるか） |
| `skills[].parts` | `stress`・`living`（%）・`salary`（%）・`gain` / `loss`（value の上がり幅・下がり幅 %）・`tough`。`when` で条件：`factor` ＋ `dir`（去年 5% 以上 上がった・下がった）・`stress_min`・`has` |
| `era` | `name`・`text`・`hint`・`bias`。預金の利子とローンの金利は、金利の偏りから決める |
| 選択肢の `effects` | `cash`・`stress`・`gain`（key）・`chance`（`p`・当たり外れの cash と文） |
| event | `text`（選ぶ前の文。100〜160 字）・`needs`（この資産・スキルを持っているときだけ出る） |

エンジンの中の形（`things`）は、ほかに 資産の `grow`・`luck`・`when`、選択肢の `living`・`salary`・`lose`・`change`・`next` も読める（AI には書かせていない）。

直し方（捨てるより、直して通す）：

- はみ出した数は幅（`LIMIT`）の端に寄せる。長すぎる文は切る。読めない条件と効果は外す
- 強すぎる選択肢は、手に入るものの値打ちの 25%（`ENTRY`）まで入口の cash を上げる。強すぎる `stock` は、固定の値動きを下げる
- 損が大きすぎる選択肢には、見返りの cash をつける。損なだけのスキルは損な部品を外し、損なだけの資産は 5 年でなくなる
- どの点でも負けている選択肢は、3 つ以上あるときだけ外す。形がおかしいものは、理由を返して使わない

`npm run sim -- runs=300` は、でたらめな 1 期分（`src/sim/made.ts` の `randomAct`）で止まらずに進むかを見る。URL に `?sample` をつけると、AI を呼ばずにお手本の 1 期分（`src/ui/samples.ts` の `ACT_SAMPLE`）で遊べる。
