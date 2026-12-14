// AI をつなぐ前に、遊んで確かめるためのお手本。AI の答えと同じ形（schema 14 章）。`?made` をつけて開くと、ここから入る
export const SAMPLES: { years: number; draft: unknown }[] = [
  { years: 2, draft: {
    things: [
      { key: 'cafe', kind: 'asset', name: 'ミオとの猫カフェ', text: '友人のミオと開いた、小さな店。猫は年をとり、客は少しずつ減っていく。', parts: [{ cash: 170, grow: -10 }, { stress: 1, when: { age: { min: 35 } } }], years: 12, end: 200 },
      { key: 'alone', kind: 'skill', name: 'ひとり上手', text: '自分の機嫌は、自分で取れる。', parts: [{ living: -15, when: { lacks: 'spouse' } }, { stress: -1, when: { stress: { min: 4 } } }] },
      { key: 'second', kind: 'asset', name: '駅前の 2 号店', text: '家賃は高いが、波に乗れば大きい。', parts: [{ cash: -60 }, { cash: 300, when: { last_factor: { keiki: { min: 5 } } } }, { luck: { p: 0.1, cash: 600, happy: 1, text: '猫の動画が広まり、店の前に列ができた。' } }] },
    ],
    events: [
      { key: 'start', name: '空き店舗の前で', text: '友人のミオが、古い空き店舗の前で立ち止まる。「ここで猫カフェ、やらない？」', options: [
        { label: '一緒にやる', text: 'ふたりで壁を塗り、猫を 4 匹迎えた。', effects: [{ gain: 'cafe' }, { happy: 2 }, { next: 'leave', in: 5 }] },
        { label: '断って、自分の道を行く', text: 'ミオは笑ってうなずいた。帰り道、ひとりも悪くないと思った。', effects: [{ stress: 1 }, { happy: -1 }, { gain: 'alone' }, { next: 'letter', in: 6 }] }] },
      { key: 'leave', needs: 'cafe', name: 'ミオの相談', text: 'ミオが「実家に帰ろうと思う」と切り出した。駅前には、ちょうど良い空き物件も出ている。', options: [
        { label: '店をたたむ', text: '最後の日、常連が花を持ってきてくれた。', effects: [{ lose: true }, { cash: 300 }, { stress: -2 }] },
        { label: 'ひとりで続ける', text: '看板はそのままにした。仕事は増えたが、取り分も増えた。', effects: [{ change: 80 }, { stress: 2 }] },
        { label: '駅前にもう 1 店出す', text: 'ミオは引っ越しをやめて、店長になった。', effects: [{ gain: 'second' }, { happy: 1 }] }] },
      { key: 'letter', name: 'ミオからの手紙', text: 'ミオの店は評判らしい。「人手が足りないの。週末だけでも、どう？」', options: [
        { label: '週末だけ手伝う', text: '猫たちは、もう自分の顔を覚えている。', effects: [{ cash: 150 }, { happy: 2 }, { stress: 2 }] },
        { label: '客として通う', text: '窓ぎわの席が、いつもの場所になった。', effects: [{ living: 20, years: 5 }, { stress: -2 }, { happy: 1 }] }] },
    ] } },
  { years: 7, draft: {
    things: [
      { key: 'inn', kind: 'asset', name: '港町のゲストハウス', text: '海の見える古い宿。円安になると、外国の旅人で埋まる。', parts: [{ cash: 70 }, { cash: 220, when: { last_factor: { enyasu: { min: 5 } } } }, { luck: { p: 0.08, cash: -250, stress: 1, text: '台風で、宿の屋根が飛んだ。' } }] },
      { key: 'port', kind: 'stock', name: '港町まちづくりファンド', text: '港の倉庫を、店や宿に変えていく会社に出資する。', parts: [{ luck: { p: 0.06, value: 60, happy: 1, text: '大きな客船が、毎週寄ることになった。' } }], market: { x: { enyasu: 2, keiki: 1 }, fixed: 2, swing: 8, yield: 3, lock: 0 } },
    ],
    events: [
      { key: 'trip', name: '終点の港町', text: '乗り過ごして、終点の港町に着いた。宿の主人が「継ぐ人がいなくてね」と鍵を見せる。', options: [
        { label: '宿を引き継ぐ', text: '鍵は、思ったより重かった。', effects: [{ gain: 'inn' }, { stress: 1 }, { happy: 1 }] },
        { label: '町に出資する', text: '帰りの電車で、パンフレットを何度も読み返した。', effects: [{ gain: 'port' }, { cash: -50 }] },
        { label: '海だけ見て帰る', text: '潮の匂いが、しばらく服に残った。', effects: [{ stress: -2 }] }] },
    ] } },
  { years: 17, draft: {
    things: [
      { key: 'radio', kind: 'asset', name: '深夜ラジオへの投稿', text: '眠れない夜に書いたはがき。たまに読まれる。', parts: [{ stress: -1 }, { luck: { p: 0.1, cash: 500, happy: 1, text: '投稿をまとめた本が出て、思ったより売れた。' } }] },
      { key: 'fire', kind: 'skill', name: '逆境に燃える', text: '追いこまれるほど、頭がさえる。', parts: [{ salary: 20, when: { last_factor: { keiki: { max: -5 } } } }, { tough: 1 }] },
    ],
    events: [
      { key: 'night', name: '眠れない夜', text: '午前 2 時。ラジオの声が「あなたの逆転の話、待ってます」と言う。', options: [
        { label: 'はがきを書く', text: '3 週間後、自分の名前が呼ばれた。', effects: [{ gain: 'radio' }, { happy: 1 }] },
        { label: '仕事のメモを広げる', text: '夜が明けるころ、企画書ができていた。', effects: [{ stress: 2 }, { gain: 'fire' }] }] },
    ] } },
];
