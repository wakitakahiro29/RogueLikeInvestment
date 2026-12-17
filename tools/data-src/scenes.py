# event の帯に出す、シルエットの場面。「場所 地面に立つもの… @光の中に出すもの」。
# 場面は AI が event ごとに書く（src/ai/prompt.ts が、ICONS の名前を AI に見せる）。
# 絵は tools/art/icons.json（game-icons.net から選んだもの）。絵を足すときは ICONS に名前を足して tools/art/pick.py を動かす。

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

# AI が使える絵の名前
ICONS = """
airplane-departure alarm-clock auto-repair baby-face back-pain backpack bandit bank barn bear-head bed
beer-stein bookshelf briefcase broken-bone broken-heart bull calendar canned-fish cardboard-box cargo-ship
cash cavalry champagne-cork chart chimney church city-car clothes coffee-cup coins cooking-pot crane crown
crystal-ball cut-diamond cycling desk diamond-ring diploma discussion earth-asia-oceania earth-crack envelope
exit-door factory family-house field film-strip flame gavel globe gold-bar golf-flag golf-tee graduate-cap
greek-temple guitar handcuffs heart-beats hiking histogram horse-head hospital hourglass house house-keys
island jeep key knife-fork ladder laptop light-bulb lightning-storm locked-chest lotus love-letter lovers
mailbox martini medal meditation megaphone microphone milk-carton modern-city mona-lisa money-stack moon
mountain-road musical-notes newspaper notebook open-book pagoda paint-roller palm-tree pencil person phone
photo-camera piggy-bank pine-tree pocket-watch podium poker-hand prayer present public-speaker quill-ink
rice-cooker robber rocket rocket-flight rocking-chair rolling-suitcase rose run sailboat scales scalpel
school-bag scroll-unfurled shaking-hands shinto-shrine shop shopping-bag shopping-cart sitting-dog
slot-machine smartphone soccer-ball sofa spy stairs stethoscope strongbox subway-train suitcase sunrise
swap-bag syringe teacher team-idea telescope theater-curtains ticket tie tombstone tooth trash-can trophy tv
umbrella village walk washing-machine weight-lifting-up wheat wine-glass wooden-crate world
""".split()

# 場面を書いていない event と知らせのための、山ごとの場面
PILES = {"made": "town person @envelope", "dream": "hills hiking @sunrise", "followup": "town person @envelope", "notice": "town person @envelope"}


def check(icons):
    """まちがいの一覧を返す"""
    out = [f"scene: 絵がない {x}" for x in ICONS if x not in icons]
    for k, v in PILES.items():
        place, *rest = v.split()
        if place not in PLACES: out.append(f"scene {k}: 知らない場所 {place}")
        out += [f"scene {k}: 絵がない {x}" for x in rest if x.lstrip("@") not in icons]
    return out


def used():
    """場面に使う絵の名前"""
    return sorted(set(ICONS) | {x.lstrip("@") for v in PILES.values() for x in v.split()[1:]})
