# 資産運用人生ゲーム（AI 版）

プレイヤーが書いた夢を、20〜60 歳の 40 年でかなえるスマホ向けの roguelike。salary と資産運用で生き、時代・出来事・資産は 10 年ごとに AI（Gemini）が作る。1 マス ＝ 1 年。

## 遊ぶ

```
npm install
echo 'GEMINI_API_KEY=…' > .env.local   # AI を呼ぶキー（git には入れない）
npm run dev
```

表示された URL をブラウザで開く（縦 390×844 の画面に合わせてある）。URL に `?sample` をつけると、AI を呼ばずにお手本で遊べる。途中の人生は自動で保存される。

## コマンド

| コマンド | すること |
|---|---|
| `npm run dev` | 開発サーバー（`/api/act` で Gemini を呼ぶ） |
| `npm run build` | `dist/` に書き出す |
| `npm run deploy` | Cloudflare Workers に出す（キーは `wrangler secret put GEMINI_API_KEY`） |
| `npm test` | エンジンのテスト |
| `npm run typecheck` | 型の検査 |
| `npm run data` | `tools/data-src/*.py` から `data/*.json` を作り直す |
| `npm run sim -- runs=300 seed=1` | でたらめな中身で、止まらずに遊べるかを見る |

## フォルダ

- `src/engine/`：ゲームの計算（画面を知らない）。AI の下書きを読むのは `made.ts`
- `src/ai/`：Gemini への指示文・JSON Schema・呼び出し
- `worker/`：本番の Cloudflare Worker（`/api/act` と静的ファイル）
- `src/ui/`：Phaser の画面
- `src/sim/`：画面なしの自動 player
- `data/`：どの人生でも同じ土台（ローン・称号・予備の時代・絵の名前）。手で直さない
- `docs/schema.md`：データとエンジンの約束

1 億円をめざす前の版は git の tag `classic-1oku` にある。
