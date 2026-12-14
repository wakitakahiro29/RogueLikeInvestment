// 公開したページから Claude に頼む（artifact の sample）。見ている人の Claude の利用枠を使う。
// 使えない場所（手元の開発、許可しなかった人）では ready が false のままで、いつもの event だけで遊べる。
interface Sample { json(input: string, o: { modelTier: 'quick'; signal: AbortSignal }): Promise<unknown> }
type Use = { use(name: 'sample'): Promise<Sample | null> };

let sample: Sample | null = null;
/** これが返ったら、ページを開いている間はもう頼まない */
const STOP: Record<string, string> = {
  not_granted: 'Claude を使う許可がありません',
  sampling_disabled: 'このアカウントでは Claude を使えません',
  not_declared: 'このページでは Claude を使えません',
  capability_disabled: 'この画面では Claude を使えません',
  capability_removed: 'この画面では Claude を使えません',
  session_expired: 'Claude にログインし直す必要があります',
  rate_limited: 'Claude を使える回数の上限に達しました',
};

export const ai = {
  get ready() { return !!sample; },
  async init() { sample = (await (window as { claude?: Use }).claude?.use('sample').catch(() => null)) ?? null; },
  /** 答えの JSON か、頼めなかった理由 */
  async ask(prompt: string, signal: AbortSignal): Promise<{ value: unknown } | { error: string }> {
    try {
      return { value: await sample!.json(prompt, { modelTier: 'quick', signal }) };
    } catch (e) {
      const code = String((e as { code?: string } | null)?.code);
      if (STOP[code]) { sample = null; return { error: `${STOP[code]}。このあとは、いつもの出来事だけで続けます` }; }
      return { error: code === 'invalid_json' ? 'Claude の答えを読み取れませんでした' : 'Claude から答えが返りませんでした' };
    }
  },
};
