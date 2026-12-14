# event の帯に出す、シルエットの場面。「場所 地面に立つもの… @光の中に出すもの」。
# 場所は PLACES、絵の名前は tools/art/icons.json（game-icons.net から選んだもの）から。
# 選択肢のある event（自分の画面が出るもの）には全部つける。なければ build.py が止める。

PLACES = ["city", "town", "woods", "hills", "sea", "room", "factory"]

# 人の背の高さを 1 としたときの、地面に立つものの大きさ。書かなければ 0.6
SIZES = {
    "person": 1, "walk": 1, "run": 1, "lovers": 1, "discussion": 1, "team-idea": 1, "teacher": 1.15, "public-speaker": 1.15, "hiking": 1, "weight-lifting-up": 1.05, "cycling": .9,
    "meditation": .75, "prayer": .75, "back-pain": .75, "robber": .9, "cavalry": 1.2, "boat-fishing": .9, "person-in-bed": .95,
    "shop": 1.35, "house": 1.3, "family-house": 1.4, "hospital": 1.5, "bank": 1.35, "church": 1.5, "barn": 1.2, "greek-temple": 1.35, "pagoda": 1.5, "shinto-shrine": 1.35,
    "temple-gate": 1.2, "post-office": 1.2, "crane": 1.6, "radio-tower": 1.5, "lighthouse": 1.6, "factory": 1.4, "oil-pump": 1.3, "cargo-ship": 1.3, "subway-train": 1.1, "camping-tent": .9,
    "city-car": .95, "jeep": .9, "pine-tree": 1.3, "palm-tree": 1.4, "umbrella": .8, "sofa": .75, "desk": .85, "office-chair": .75, "bookshelf": .75, "bed": .9, "stairs": 1.2, "ladder": 1.2, "exit-door": 1.1,
    "theater-curtains": 1.5, "podium": .9, "rocking-chair": .75, "telescope": .9, "washing-machine": .65, "tv": .65, "bathtub": .7, "strongbox": .7, "tombstone": .7, "slot-machine": .95,
    "sitting-dog": .55, "cat": .42, "rolling-suitcase": .5, "suitcase": .4, "present": .4, "cardboard-box": .42, "wooden-crate": .5, "school-bag": .4, "backpack": .45, "trash-can": .5, "campfire": .45,
    "golf-flag": 1.1, "mailbox": .8, "shopping-cart": .7, "bonsai-tree": .45, "coins": .5, "cash": .5, "swap-bag": .5, "toolbox": .4, "fire-extinguisher": .5, "brick-wall": .8, "wheat": .7, "fishing-pole": .8,
}

# 題だけの知らせや、表にない event のための、山ごとの場面
PILES = {
    "work": "city person @briefcase", "family": "town lovers @heart-beats", "life": "town walk @coffee-cup", "money": "city person @coins", "era": "city person @newspaper",
    "chance": "city person @poker-hand", "trial": "city prayer @lightning-storm", "milestone": "hills hiking @sunrise", "auto": "town person @envelope", "world": "city person @world",
    "followup": "town person @envelope", "notice": "town person @envelope",
}

_TABLE = """
ms_job city person walk @tie
ms_marriage town lovers church @diamond-ring
ms_children town lovers house @baby-face
ms_house town person family-house @house-keys
ms_career city person stairs @medal
ms_care town person house @rocking-chair
ms_retire city walk exit-door @pocket-watch
ms_old_home woods person house @rocking-chair
ms_inherit hills prayer tombstone @locked-chest
ms_last hills hiking @hourglass
fu_spouse_style room lovers sofa @calendar
fu_edu_insurance room discussion @graduate-cap
fu_mortgage_type city person bank @histogram
life_training room person desk @notebook
life_study room person bookshelf @open-book
life_job_offer city discussion @shaking-hands
life_black_co room person desk @moon
life_start_side room person desk @laptop
life_promo_exam room person stairs @pencil
life_transfer city walk rolling-suitcase subway-train @envelope
life_headhunt city person @phone
life_early_retire_offer city person exit-door @money-stack
life_study_group room teacher @discussion
life_english room teacher @globe
life_mentor city discussion @coffee-cup
life_rival city person podium person @trophy
life_senior_startup town person shop @light-bulb
life_back_to_work city person shop @phone
life_cohabit town lovers cardboard-box house @house-keys
life_omiai room lovers @photo-camera
life_lend_relative room prayer person @money-stack
life_divorce_crisis room person person @broken-heart
life_grandchild_tuition town person school-bag @graduate-cap
life_drinks city person person shop @beer-stein
life_alone town person cardboard-box house @key
life_want_car hills person city-car @sunrise
life_pet town person sitting-dog @heart-beats
life_hobby room person sofa @guitar
life_wedding_rush town lovers church @love-letter
life_checkup city person hospital @stethoscope
life_model_house town person person family-house @house-keys
life_gym city run weight-lifting-up @heart-beats
life_midlife room prayer sofa @jeep
life_health_e city person hospital @heart-beats
life_donation town person greek-temple @graduate-cap
life_back_pain room back-pain bed @lightning-storm
life_world_trip sea person rolling-suitcase cargo-ship @earth-asia-oceania
life_volunteer town person cycling @school-bag
life_nursing_visit town person family-house @rocking-chair
life_shukatsu room person desk @notebook
life_exercise woods weight-lifting-up run @sunrise
life_phone_plan room person sofa @smartphone
life_subscription room person tv @film-strip
life_cooking room person @cooking-pot
life_declutter room person cardboard-box trash-can @clothes
life_temple hills meditation pagoda @lotus
life_senior_tip city discussion @chart
life_repay_scholarship city person bank @graduate-cap
life_newspaper town person mailbox @newspaper
life_seminar city public-speaker @chart
life_retire_money city person bank @phone
life_sns_fraud room person sofa @bandit
life_phone_fraud room person @phone
life_lottery city person person shop @ticket
life_reunion_startup city team-idea @beer-stein
job_hunt city person umbrella @newspaper
era_hg_company_house town person family-house @briefcase
era_hg_workaholic city run @alarm-clock
era_hg_appliances room person tv washing-machine @rice-cooker
era_hg_pollution factory person @chimney
era_df_auction town person house @gavel
era_df_restructuring room discussion exit-door @broken-heart
era_in_price_hike town person shopping-cart shop @milk-carton
era_in_union factory public-speaker @megaphone
era_in_hoarding town person shopping-cart wooden-crate @canned-fish
era_in_rent_up town person house @envelope
era_bb_jiage town person city-car house @money-stack
era_bb_entertain city person person city-car @champagne-cork
era_bb_omen city person umbrella @lightning-storm
era_qe_refi city person bank @scales
era_qe_tsumitate city person person person @piggy-bank
era_qe_side_ok city walk @laptop
era_qe_scam_wave room teacher @bandit
era_yw_import_price sea person cargo-ship @shopping-bag
era_yw_inbound town walk rolling-suitcase shinto-shrine @photo-camera
era_yw_foreign_buyer town person person house @world
era_yw_overseas city walk rolling-suitcase @airplane-departure
idx_panic city prayer @bear-head
idx_quit_tsumitate room prayer sofa @piggy-bank
fs_hedge city discussion @umbrella
bond_maturity city person bank @calendar
gold_safe city person bank @strongbox
car_breakdown hills person city-car @auto-repair
rental_arrears town person family-house @envelope
rental_buyer town person person family-house @money-stack
rental_sublease town discussion family-house @shaking-hands
fx_nightmare room prayer @globe
va_cancel city person bank @umbrella
lo_activist room public-speaker @megaphone
golf_settai woods person golf-flag person @golf-tee
land_jiage town person city-car @money-stack
job_big_project city team-idea @crane
job_restructure city walk cardboard-box exit-door @broken-heart
sj_discovered room discussion @spy
sj_independence city person shop @rocket
su_funding city discussion @cash
su_cash_short city prayer shop @hourglass
su_acquisition city person person shop @shaking-hands
si_retry room person desk @pencil
lic_open city person shop @diploma
sp_transfer town person rolling-suitcase subway-train @envelope
sp_anniversary room lovers @wine-glass
sp_return_work town lovers house @briefcase
sp_trip sea lovers rolling-suitcase palm-tree @island
sp_chores room person person washing-machine @clothes
ch_school town person school-bag greek-temple @pencil
ch_juku room teacher @notebook
ch_club woods run run @soccer-ball
ch_rebellion room person exit-door @lightning-storm
ch_univ_exam room person desk @graduate-cap
ch_abroad city walk backpack @airplane-departure
ch_marriage town lovers church @rose
ch_return_home town walk suitcase house @house-keys
ch_sports_day woods run person @medal
ch_drink room person person @beer-stein
pa_gift room person person @present
pa_visit hills walk rolling-suitcase house @subway-train
pa_babysit town person house @baby-face
home_redevelop city person crane house @money-stack
home_too_big town person family-house @moon
home_reverse town person house bank @hourglass
home_repair town ladder house @paint-roller
home_neighbor town person house house @megaphone
home_cohabit_parent town person person house @rocking-chair
mg_refi city person bank @scales
mg_prepay city person bank @house-keys
dc_alloc room person desk @histogram
ei_cancel room person desk @graduate-cap
mi_review room discussion @umbrella
pet_sick room person sitting-dog @stethoscope
hb_recital room public-speaker theater-curtains @musical-notes
hb_gear city person shop @guitar
str_drinking city person shop @beer-stein
str_counseling room discussion sofa @heart-beats
ch_unlisted city discussion @ticket
ch_fx room person desk @slot-machine
ch_restaurant town person shop @knife-fork
ch_horse woods cavalry cavalry @ticket
ch_crowdfunding room team-idea @light-bulb
ch_venture_exec city discussion @rocket
ch_quiz room public-speaker theater-curtains @microphone
ch_auction_find town person family-house @gavel
ch_kominka hills person house @key
ch_contest city person podium @trophy
ch_ico city person @rocket-flight
ch_resale room person cardboard-box cardboard-box @smartphone
era_hg_prime city person crane @key
era_hg_master city discussion @bull
era_df_short city person umbrella @bear-head
era_df_bear city person @bear-head
era_df_hermit hills person wheat house @field
era_in_gold_bar hills person barn @gold-bar
era_in_guard room teacher @histogram
era_bb_prime city person person @cut-diamond
era_bb_speculator city person city-car @martini
era_bb_short sea run sailboat @lightning-storm
era_qe_perpetual city person bank @scroll-unfurled
era_qe_wizard room teacher @crystal-ball
era_yw_hawaii sea person palm-tree house @island
era_yw_child room person desk @world
ch_racehorse woods person cavalry @horse-head
ch_painting town person shop @mona-lisa
ch_double room person slot-machine @poker-hand
wk_invention room person desk @light-bulb
wk_book room person desk @quill-ink
wk_tycoon city person stairs @crown
mo_seer hills person family-house @telescope
tr_car city cycling city-car @broken-bone
tr_teeth city prayer hospital @tooth
tr_fire town run house @flame
tr_guarantor town person house @robber
tr_parent_debt room prayer person @scroll-unfurled
tr_surgery city person hospital @scalpel
tr_lawsuit city person greek-temple @gavel
tr_quake town prayer house @earth-crack
tr_runaway town robber shop @swap-bag
tr_family_shop town prayer shop @broken-heart
tr_embezzle room robber strongbox @handcuffs
tr_advanced city person hospital @syringe
"""
EVENTS = {line.split()[0]: line.split(None, 1)[1] for line in _TABLE.strip().splitlines()}


def check(events, icons):
    """まちがいの一覧を返す"""
    out, ids = [], {e["id"] for e in events}
    out += [f"scene: 知らない event {k}" for k in EVENTS if k not in ids]
    out += [f"scene: 場面がない {e['id']}" for e in events if e.get("options") and e["id"] not in EVENTS]
    for k, v in {**EVENTS, **PILES}.items():
        place, *rest = v.split()
        if place not in PLACES: out.append(f"scene {k}: 知らない場所 {place}")
        out += [f"scene {k}: 絵がない {x}" for x in rest if x.lstrip("@") not in icons]
    return out


def used():
    """場面に使う絵の名前"""
    return sorted({x.lstrip("@") for v in {**EVENTS, **PILES}.values() for x in v.split()[1:]})
