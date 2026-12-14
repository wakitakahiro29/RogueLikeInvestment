# 幸福度の増減。event の id → 選択肢ごとの増減（選択肢のない event は数 1 つ）。0 は「動かない」
# 考え方：人・思い出・好きなことに、お金や時間を使うと上がる。お金や仕事を優先して断ると下がる。
# 早く 1 億に届くことと、幸福度のどちらを取るかを、選ばせる
HAPPY = {
    # 節目
    "ms_marriage": [2, 1, 0], "ms_children": [2, 3, 0], "ms_house": [1, 1, 1, 0, -1], "ms_care": [1, 0, -2],
    "ms_retire": [-1, 1], "ms_old_home": [0, -1, 1], "ms_last": [2, 2, 0], "fu_spouse_style": [-1, 1],
    # 仕事
    "life_training": [-1, 0], "life_black_co": [1, -2], "life_start_side": [-1, 0], "life_promo_exam": [0, -1, 1],
    "life_transfer": [-2, 0, 1], "life_headhunt": [-1, 1], "life_mentor": [1, -1], "life_rival": [-1, 1],
    "life_back_to_work": [-1, 1], "life_post_cut": -1,
    "era_hg_workaholic": [-2, 1], "era_bb_entertain": [-1, 1], "era_yw_overseas": [-1, 1], "job_big_project": [-1, 1],
    "job_big_mistake": -1, "job_promotion": 1, "golf_settai": [-1, 1],
    # 家族
    "life_cohabit": [1, -1], "life_omiai": [1, 0], "life_lend_relative": [1, -1], "life_divorce_crisis": [1, -2],
    "life_grandchild_tuition": [1, -1], "life_grandchild": 1, "sp_transfer": [1, -1], "sp_fight": -1, "sp_anniversary": [1, -1],
    "sp_trip": [1, -1], "sp_chores": [1, 0, -1], "ch_school": [0, 1], "ch_juku": [0, 1], "ch_club": [1, -1], "ch_rebellion": [1, -1],
    "ch_abroad": [1, -1], "ch_marriage": [1, -1], "ch_return_home": [1, -2], "ch_first_word": 1, "ch_sports_day": [1, -1],
    "ch_drink": [1, -1], "pa_collapse": -1, "pa_quarrel": -1, "pa_visit": [1, -1], "home_cohabit_parent": [1, -1],
    # 暮らし
    "life_drinks": [1, -1], "life_alone": [1, -1], "life_want_car": [2, 1, -1], "life_pet": [2, 0], "life_hobby": [2, -1],
    "life_wedding_rush": [1, -1], "life_midlife": [2, -1], "life_health_e": [-1, 1], "life_donation": [1, 0],
    "life_world_trip": [3, -1], "life_volunteer": [1, 0], "life_exercise": [1, 0], "life_phone_plan": [-1, 1],
    "life_subscription": [-1, 1], "life_cooking": [1, 0], "life_declutter": [-1, 0], "life_burglary": -1,
    "home_too_big": [-1, 1], "home_neighbor": [-1, 0, 0], "home_flood": -1, "home_castle": 1, "pet_sick": [1, -1], "pet_farewell": -1,
    "hb_recital": [1, -1], "hb_gear": [1, -1], "str_breakdown": -1, "str_burnout": -2, "str_drinking": [-1, 1],
    "str_counseling": [1, -1], "str_impulse": 1,
    # 時代
    "era_hg_appliances": [1, -1], "era_in_price_hike": [-1, 1], "era_in_rent_up": [0, -1], "era_yw_import_price": [-1, 1],
    "era_df_hermit": [1, 0], "ch_resale": [-1, 1],
}


def apply(events):
    """event の効果に、幸福度を足す。合わないものは、文にして返す"""
    by_id, errs = {e["id"]: e for e in events}, []
    for id, v in HAPPY.items():
        e = by_id.get(id)
        if e is None: errs.append(f"happy: 知らない event {id}"); continue
        opts = e.get("options")
        if isinstance(v, list) != bool(opts) or (opts and len(v) != len(opts)):
            errs.append(f"happy: {id} の選択肢の数と合わない"); continue
        for effs, n in zip([o["effects"] for o in opts] if opts else [e["effects"]], v if opts else [v]):
            if n: effs.append({"happy": n})
    return errs
