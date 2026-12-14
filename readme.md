# 資産運用人生ゲーム

20 歳から 80 歳まで、salary と資産運用で破産せずに生きる、スマホ向けの roguelike。1 node ＝ 1 年。

## 遊ぶ

```
npm install
npm run dev
```

表示された URL をブラウザで開く（縦 390×844 の画面に合わせてある）。途中の人生は自動で保存される。

## コマンド

| コマンド | すること |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run build` | `dist/` に書き出す |
| `npm test` | エンジンのテスト |
| `npm run typecheck` | 型の検査 |
| `npm run data` | `tools/data-src/*.py` から `data/*.json` と `docs/catalog-v5.md` を作り直す |
| `npm run sim -- runs=1000 seed=1` | 自動 player で生き残る率を測る |

## フォルダ

- `src/engine/`：ゲームの計算（画面を知らない）
- `src/ui/`：Phaser の画面
- `src/sim/`：画面なしの自動 player
- `data/`：event・資産・スキルなどの中身（手で直さない）
- `docs/`：rule（`rule-v5.md`）とデータの約束（`schema.md`）
