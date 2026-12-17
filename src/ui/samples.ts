// AI をつなぐ前に、遊んで確かめるためのお手本。AI の答えと同じ形（schema 14 章）。`?sample` をつけて開くと、ここから入る
export const ACT_SAMPLE = {
  dream: { name: '港町の猫カフェ', text: '海の見える町で、猫と暮らしながら小さな店を開く。', price: 1200, pieces: [
    { key: 'recipe', name: '看板のまかない', text: '食堂の主人に習った、港の魚のサンドイッチ。' },
    { key: 'regulars', name: '港の顔なじみ', text: '祭りで知り合った、毎朝来てくれそうな人たち。', stress: -1 },
    { key: 'license', name: '食品衛生の資格', text: '店を開くのに要る、小さな紙。', cash: -2 },
  ] },
  job: { name: '倉庫の在庫係', text: '港の倉庫で、荷物の出入りを数える。景気と円安で忙しさが変わる。', salary: 260 },
  era: { name: '観光ブーム', text: '外国から人が押し寄せ、港町がにぎわう。', hint: '観光と円安に強いものが伸びる。現金は少しずつ目減りする。', bias: { keiki: 5, kinri: 0, enyasu: 10, inflation: 5 } },
  stocks: [
    { key: 'fund', name: '港町観光ファンド', text: '宿と土産物屋に出資する。', likes: 'enyasu', risk: 'normal' },
    { key: 'ship', name: '海運株', text: '荷が増えれば、まっさきに儲かる。', likes: 'keiki', risk: 'normal' },
    { key: 'bond', name: '町の復興債', text: '利子は小さいが、まず減らない。', likes: 'inflation', hates: 'kinri', risk: 'safe' },
  ],
  assets: [
    { key: 'dream', name: '港町の猫カフェ', text: '猫 6 匹と、海の見える窓。', cash: -40, stress: -1 },
    { key: 'yatai', name: '週末の屋台', text: '魚のフライを売る。', cash: 30, stress: 1, years: 8 },
  ],
  skills: [
    { key: 'cat', name: '猫に好かれる', text: 'どこへ行っても、猫が寄ってくる。', parts: [{ stress: -1, when: { stress_min: 3 } }] },
  ],
  events: [
    { key: 'e1', name: '屋台の誘い', text: '漁師の友人が「週末だけ屋台をやらないか」と言う。', scene: 'sea person @knife-fork', options: [
      { label: 'やる', text: '油のにおいが服にしみた。', effects: [{ gain: 'yatai' }] },
      { label: '断る', text: '週末は寝て過ごした。', effects: [{ stress: -1 }] }] },
    { key: 'e2', name: '迷い猫', text: '倉庫の裏で、子猫が鳴いている。', scene: 'town sitting-dog @heart-beats', options: [
      { label: '連れて帰る', text: 'その夜から、ひざの上が重い。', effects: [{ gain: 'cat' }, { cash: -20 }] },
      { label: '張り紙を出す', text: '翌日、飼い主が見つかった。', effects: [{ cash: 5 }] }] },
    { key: 'e3', name: '夜勤の話', text: '倉庫の夜勤に空きが出た。手当はいいが、眠れない。', scene: 'factory person @alarm-clock', options: [
      { label: '引き受ける', text: '月が友だちになった。', effects: [{ cash: 60 }, { stress: 2 }] },
      { label: '昼のまま', text: 'いつもの時間に帰った。', effects: [{ stress: -1 }] }] },
    { key: 'e4', name: '観光客の財布', text: '観光客が財布を落とした。中に名刺が入っている。', scene: 'city person @cash', options: [
      { label: '届ける', text: 'お礼に、ホテルの株主優待券をもらった。', effects: [{ chance: { p: 0.4, then_cash: 80, then_text: '名刺の主は社長だった。', else_cash: 0, else_text: '気分がよかった。' } }] },
      { label: '交番に預ける', text: '手続きで半日つぶれた。', effects: [{ stress: 1 }, { cash: 10 }] }] },
    { key: 'e5', name: '屋台が雑誌に', needs: 'yatai', text: '屋台が旅行雑誌の「港町の隠れた名物」に載った。土曜の朝から、知らない人が 30 人も並んでいる。隣の干物屋のトメさんが「油が足りないなら、うちのを貸すよ」と笑った。今夜も開けるか、いつもどおり日が暮れたら閉めるか。', scene: 'town shop @newspaper', options: [
      { label: '夜も開ける', text: '鉄板を 2 枚にした。', effects: [{ cash: 80 }, { stress: 2 }] },
      { label: 'いつもどおり', text: '行列は 1 か月で消えた。', effects: [{ stress: -1 }] }] },
    { key: 'e6', name: '港の祭り', text: '祭りの実行委員に誘われた。', scene: 'sea person person @golf-flag', options: [
      { label: '引き受ける', text: '町じゅうに顔見知りができた。', effects: [{ cash: -30 }, { gain: 'regulars' }] },
      { label: '見に行くだけ', text: '花火がきれいだった。', effects: [{ cash: 10 }] }] },
    { key: 'e7', name: '台風', text: '大きな台風が港を直撃した。', scene: 'sea house @lightning-storm', options: [
      { label: '片づけを手伝う', text: '泥だらけになった。', effects: [{ stress: 1 }, { cash: 20 }] },
      { label: '家にこもる', text: '停電の夜は長かった。', effects: [{ chance: { p: 0.3, then_cash: -60, then_text: '窓が割れた。', else_cash: 0, else_text: '何ごともなかった。' } }] }] },
    { key: 'e8', name: '料理教室', text: '港の食堂の主人が、店の料理を教えてくれるという。', scene: 'room person @knife-fork', options: [
      { label: '通う', text: '包丁さばきがうまくなった。主人が、店の看板メニューを教えてくれた。', effects: [{ cash: -40 }, { gain: 'recipe' }] },
      { label: '忙しい', text: 'また今度、と言った。', effects: [{ cash: 10 }] }] },
    { key: 'e9', name: '昔の同級生', text: '同級生から「一緒に会社をやらないか」と電話が来た。', scene: 'city person person @phone', options: [
      { label: '話を聞く', text: '出資を頼まれた。', effects: [{ chance: { p: 0.5, then_cash: 200, then_text: '会社はうまくいった。', else_cash: -150, else_text: '半年でたたんだ。' } }] },
      { label: '断る', text: '少し気まずくなった。', effects: [{ stress: 1 }] }] },
    { key: 'e10', name: '猫の病気', needs: 'cat', text: 'うちの猫が、ごはんを食べない。', scene: 'room sitting-dog @heart-beats', options: [
      { label: '大きな病院へ', text: '元気になった。', effects: [{ cash: -80 }, { stress: -1 }] },
      { label: '様子を見る', text: '3 日後に食べはじめた。', effects: [{ stress: 2 }] }] },
  ],
  dream_event: { key: 'shop', name: '空き店舗の貼り紙', text: '港の角の店が「貸します」。猫が 1 匹、窓辺で寝ている。', scene: 'sea shop sitting-dog @house-keys', options: [
    { label: '借りて開店する', text: '鍵を受け取った。', effects: [{ cash: -1200 }, { gain: 'dream' }] },
    { label: 'まだ早い', text: '貼り紙の写真だけ撮った。', effects: [{ stress: 1 }] }] },
};
