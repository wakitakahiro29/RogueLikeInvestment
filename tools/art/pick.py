"""場面に使う絵だけを、game-icons（CC BY 3.0）から選んで icons.json にする。絵を足したときだけ動かす。
  npm pack @iconify-json/game-icons && tar xzf iconify-json-game-icons-*.tgz
  curl "https://api.github.com/repos/game-icons/icons/git/trees/master?recursive=1" -o tree.json
  python3 tools/art/pick.py package/icons.json tree.json
"""
import json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "../data-src"))
import scenes

BACK = ["modern-city", "village", "pine-tree", "mountain-road", "sailboat", "factory"]  # 遠くの景色（src/ui/scene.ts）
# 同じ名前の絵が 2 つあるもの。形を見くらべて、iconify が採っているほうの作者を書いた
WHO = {"coins": "delapouite", "crown": "lorc", "horse-head": "lorc", "jeep": "skoll", "key": "sbed", "moon": "lorc", "pencil": "delapouite", "smartphone": "skoll", "sunrise": "lorc", "syringe": "sbed", "tombstone": "sbed"}
icons = json.load(open(sys.argv[1]))["icons"]
where = {}
for f in json.load(open(sys.argv[2]))["tree"]:
    m = re.fullmatch(r"([^/]+)/(.+)\.svg", f["path"])
    if m: where.setdefault(m[2], []).append(m[1])
out = {}
for name in sorted(set(scenes.used()) | set(BACK)):
    if name not in icons: sys.exit(f"絵がない：{name}")
    by = WHO.get(name) or (where[name][0] if len(where.get(name, [])) == 1 else None)
    if not by: sys.exit(f"作者が 1 人に決まらない：{name} {where.get(name)}")
    body = icons[name]["body"]
    d = re.findall(r'\sd="([^"]+)"', body)
    if len(d) != body.count("<path") or re.search(r"<(?!/?path)|transform|rule", body): sys.exit(f"読めない形：{name}")
    out[name] = {"by": by, "d": " ".join(d)}
json.dump(out, open(os.path.join(here, "icons.json"), "w"), ensure_ascii=False, indent=0)
print(len(out), "個", sorted({x["by"] for x in out.values()}), os.path.getsize(os.path.join(here, "icons.json")) // 1024, "KB")
