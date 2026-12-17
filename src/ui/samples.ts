// AI をつなぐ前に、遊んで確かめるためのお手本。AI の答えと同じ形（schema 14 章）。`?made` をつけて開くと、ここから入る
export const SAMPLES: { years: number; draft: unknown }[] = [
  { years: 2, draft: {
    things: [
      { key: 'cafe', kind: 'asset', name: 'ミオとの猫カフェ', text: '友人のミオと開いた、小さな店。猫は年をとり、客は少しずつ減っていく。', parts: [{ cash: 170, grow: -10 }, { stress: 1, when: { age: { min: 35 } } }], years: 12, end: 200 },
      { key: 'alone', kind: 'skill', name: 'ひとり上手', text: '自分の機嫌は、自分で取れる。', parts: [{ living: -15, when: { lacks: 'spouse' } }, { stress: -1, when: { stress: { min: 4 } } }] },
      { key: 'second', kind: 'asset', name: '駅前の 2 号店', text: '家賃は高いが、波に乗れば大きい。', parts: [{ cash: -60 }, { cash: 300, when: { last_factor: { keiki: { min: 5 } } } }, { luck: { p: 0.1, cash: 600, text: '猫の動画が広まり、店の前に列ができた。' } }] },
    ],
    events: [
      { key: 'start', name: '空き店舗の前で', text: '友人のミオが、古い空き店舗の前で立ち止まる。「ここで猫カフェ、やらない？」', options: [
        { label: '一緒にやる', text: 'ふたりで壁を塗り、猫を 4 匹迎えた。', effects: [{ gain: 'cafe' }, { next: 'leave', in: 5 }] },
        { label: '断って、自分の道を行く', text: 'ミオは笑ってうなずいた。帰り道、ひとりも悪くないと思った。', effects: [{ stress: 1 }, { gain: 'alone' }, { next: 'letter', in: 6 }] }] },
      { key: 'leave', needs: 'cafe', name: 'ミオの相談', text: 'ミオが「実家に帰ろうと思う」と切り出した。駅前には、ちょうど良い空き物件も出ている。', options: [
        { label: '店をたたむ', text: '最後の日、常連が花を持ってきてくれた。', effects: [{ lose: true }, { cash: 300 }, { stress: -2 }] },
        { label: 'ひとりで続ける', text: '看板はそのままにした。仕事は増えたが、取り分も増えた。', effects: [{ change: 80 }, { stress: 2 }] },
        { label: '駅前にもう 1 店出す', text: 'ミオは引っ越しをやめて、店長になった。', effects: [{ gain: 'second' }] }] },
      { key: 'letter', name: 'ミオからの手紙', text: 'ミオの店は評判らしい。「人手が足りないの。週末だけでも、どう？」', options: [
        { label: '週末だけ手伝う', text: '猫たちは、もう自分の顔を覚えている。', effects: [{ cash: 150 }, { stress: 2 }] },
        { label: '客として通う', text: '窓ぎわの席が、いつもの場所になった。', effects: [{ living: 20, years: 5 }, { stress: -2 }] }] },
    ] } },
  { years: 7, draft: {
    things: [
      { key: 'inn', kind: 'asset', name: '港町のゲストハウス', text: '海の見える古い宿。円安になると、外国の旅人で埋まる。', parts: [{ cash: 70 }, { cash: 220, when: { last_factor: { enyasu: { min: 5 } } } }, { luck: { p: 0.08, cash: -250, stress: 1, text: '台風で、宿の屋根が飛んだ。' } }] },
      { key: 'port', kind: 'stock', name: '港町まちづくりファンド', text: '港の倉庫を、店や宿に変えていく会社に出資する。', parts: [{ luck: { p: 0.06, value: 60, text: '大きな客船が、毎週寄ることになった。' } }], market: { x: { enyasu: 2, keiki: 1 }, fixed: 2, swing: 8, yield: 3, lock: 0 } },
    ],
    events: [
      { key: 'trip', name: '終点の港町', text: '乗り過ごして、終点の港町に着いた。宿の主人が「継ぐ人がいなくてね」と鍵を見せる。', options: [
        { label: '宿を引き継ぐ', text: '鍵は、思ったより重かった。', effects: [{ gain: 'inn' }, { stress: 1 }] },
        { label: '町に出資する', text: '帰りの電車で、パンフレットを何度も読み返した。', effects: [{ gain: 'port' }, { cash: -50 }] },
        { label: '海だけ見て帰る', text: '潮の匂いが、しばらく服に残った。', effects: [{ stress: -2 }] }] },
    ] } },
  { years: 17, draft: {
    things: [
      { key: 'radio', kind: 'asset', name: '深夜ラジオへの投稿', text: '眠れない夜に書いたはがき。たまに読まれる。', parts: [{ stress: -1 }, { luck: { p: 0.1, cash: 500, text: '投稿をまとめた本が出て、思ったより売れた。' } }] },
      { key: 'fire', kind: 'skill', name: '逆境に燃える', text: '追いこまれるほど、頭がさえる。', parts: [{ salary: 20, when: { last_factor: { keiki: { max: -5 } } } }, { tough: 1 }] },
    ],
    events: [
      { key: 'night', name: '眠れない夜', text: '午前 2 時。ラジオの声が「あなたの逆転の話、待ってます」と言う。', options: [
        { label: 'はがきを書く', text: '3 週間後、自分の名前が呼ばれた。', effects: [{ gain: 'radio' }] },
        { label: '仕事のメモを広げる', text: '夜が明けるころ、企画書ができていた。', effects: [{ stress: 2 }, { gain: 'fire' }] }] },
    ] } },
];

/** AI が中身を全部作る版の、1 期分のお手本（AI の答えと同じ形。金額は今の物価の万円）。テストと、AI につながらないときの試しに使う */
export const ACT_SAMPLE = {
  dream: { name: '港町の猫カフェ', text: '海の見える町で、猫と暮らしながら小さな店を開く。', kind: 'asset', hold: 3 },
  job: { name: '倉庫の在庫係', text: '港の倉庫で、荷物の出入りを数える。景気と円安で忙しさが変わる。', salary: 260, x: { keiki: 1 } },
  era: { name: '観光ブーム', text: '外国から人が押し寄せ、港町がにぎわう。', hint: '観光と円安に強いものが伸びる。現金は少しずつ目減りする。', bias: { keiki: 5, kinri: 0, enyasu: 10, inflation: 5 }, deposit: 0.5, loan: 1 },
  things: [
    { key: 'dream', kind: 'asset', name: '港町の猫カフェ', text: '猫 6 匹と、海の見える窓。', parts: [{ cash: -40 }, { stress: -1 }] },
    { key: 'fund', kind: 'stock', name: '港町観光ファンド', text: '宿と土産物屋に出資する。', market: { x: { enyasu: 2, keiki: 1 }, fixed: 1, swing: 10, yield: 2, lock: 0 } },
    { key: 'ship', kind: 'stock', name: '海運株', text: '荷が増えれば、まっさきに儲かる。', market: { x: { keiki: 2 }, fixed: 0, swing: 18, yield: 3, lock: 0 } },
    { key: 'bond', kind: 'stock', name: '町の復興債', text: '利子は小さいが、まず減らない。', market: { x: { kinri: -1 }, fixed: 1, swing: 2, yield: 2, lock: 0 } },
    { key: 'yatai', kind: 'asset', name: '週末の屋台', text: '魚のフライを売る。', parts: [{ cash: 30 }, { stress: 1 }], years: 8 },
    { key: 'cat', kind: 'skill', name: '猫に好かれる', text: 'どこへ行っても、猫が寄ってくる。', parts: [{ stress: -1, when: { stress: { min: 3 } } }] },
  ],
  dream_event: { key: 'shop', name: '空き店舗の貼り紙', text: '港の角の店が「貸します」。猫が 1 匹、窓辺で寝ている。', scene: 'sea shop sitting-dog @house-keys', options: [
    { label: '借りて開店する', text: '鍵を受け取った。', effects: [{ cash: -1200 }, { gain: 'dream' }] },
    { label: 'まだ早い', text: '貼り紙の写真だけ撮った。', effects: [{ stress: 1 }] }] },
  events: [
    { key: 'e1', name: '屋台の誘い', text: '漁師の友人が「週末だけ屋台をやらないか」と言う。', scene: 'sea person @knife-fork', options: [
      { label: 'やる', text: '油のにおいが服にしみた。', effects: [{ gain: 'yatai' }, { next: 'e1b', in: 3 }] },
      { label: '断る', text: '週末は寝て過ごした。', effects: [{ stress: -1 }] }] },
    { key: 'e1b', needs: 'yatai', name: '屋台が雑誌に', text: '屋台が旅行雑誌に載った。行列ができる。', scene: 'town shop @newspaper', options: [
      { label: '店を広げる', text: '鉄板を 2 枚にした。', effects: [{ change: 30 }, { stress: 1 }] },
      { label: '権利を売る', text: '常連が引き継いでくれた。', effects: [{ lose: true }, { cash: 120 }] }] },
    { key: 'e2', name: '迷い猫', text: '倉庫の裏で、子猫が鳴いている。', scene: 'town sitting-dog @heart-beats', options: [
      { label: '連れて帰る', text: 'その夜から、ひざの上が重い。', effects: [{ gain: 'cat' }, { cash: -20 }] },
      { label: '張り紙を出す', text: '翌日、飼い主が見つかった。', effects: [{ cash: 5 }] }] },
    { key: 'e3', name: '夜勤の話', text: '倉庫の夜勤に空きが出た。手当はいいが、眠れない。', scene: 'factory person @alarm-clock', options: [
      { label: '引き受ける', text: '月が友だちになった。', effects: [{ salary: 10 }, { stress: 2 }] },
      { label: '昼のまま', text: 'いつもの時間に帰った。', effects: [{ stress: -1 }] }] },
    { key: 'e4', name: '観光客の財布', text: '観光客が財布を落とした。中に名刺が入っている。', scene: 'city person @cash', options: [
      { label: '届ける', text: 'お礼に、ホテルの株主優待券をもらった。', effects: [{ chance: { p: 0.4, then_cash: 80, then_text: '名刺の主は社長だった。', else_cash: 0, else_stress: -1, else_text: '気分がよかった。' } }] },
      { label: '交番に預ける', text: '手続きで半日つぶれた。', effects: [{ stress: 1 }, { cash: 10 }] }] },
  ],
};
