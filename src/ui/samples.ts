// AI をつなぐ前に、遊んで確かめるためのお手本。AI の答えと同じ形（schema 14 章）。`?sample` をつけて開くと、ここから入る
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
