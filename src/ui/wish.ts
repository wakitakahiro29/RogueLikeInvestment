// 夢と世界を書いてもらう板。文字を打つので、Phaser ではなく HTML を上に重ねる
import type { Wish } from '../engine/types.ts';
import { WISH_MAX } from '../ai/gemini-limits.ts';

const IDEAS = ['港町で猫カフェをやりたい', '40 歳で仕事を辞めて、のんびり暮らしたい', '月に行きたい', '自分の島を持ちたい', '世界一のラーメン屋になる'];

/** 書いたら done、やめたら何もしない。prev：前に書いたもの（はじめから入れておく） */
export function askWish(done: (wish: Wish) => void, prev?: Wish) {
  document.getElementById('wish')?.remove();
  const box = document.createElement('div');
  box.id = 'wish';
  const idea = IDEAS[Math.floor(Math.random() * IDEAS.length)];
  box.innerHTML = `<form>
    <h2>どんな人生にする？</h2>
    <label for="wish-dream">夢 <small>60 歳までにかなえたいこと</small></label>
    <textarea id="wish-dream" rows="2" maxlength="${WISH_MAX}" placeholder="例：${idea}"></textarea>
    <label for="wish-world">世界 <small>書かなくてもいい</small></label>
    <input id="wish-world" maxlength="${WISH_MAX}" placeholder="例：AI が仕事を全部やる時代" />
    <div class="row"><button type="button" class="back">やめる</button><button type="submit" class="go">人生を始める</button></div>
  </form>`;
  const close = () => box.remove();
  box.querySelector('.back')!.addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  box.querySelector('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    const dream = (box.querySelector('#wish-dream') as HTMLTextAreaElement).value.trim() || idea;
    const world = (box.querySelector('#wish-world') as HTMLInputElement).value.trim();
    close();
    done({ dream: dream.slice(0, WISH_MAX), world: world.slice(0, WISH_MAX) });
  });
  if (prev) {
    (box.querySelector('#wish-dream') as HTMLTextAreaElement).value = prev.dream;
    (box.querySelector('#wish-world') as HTMLInputElement).value = prev.world;
  }
  document.body.append(box);
  (box.querySelector('#wish-dream') as HTMLTextAreaElement).focus();
}
