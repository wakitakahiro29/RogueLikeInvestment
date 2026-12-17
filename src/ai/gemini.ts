// Gemini を呼んで、1 期分の下書き（JSON）を作る。キーを持つ側（Worker と、手元の Vite）だけが使う。ブラウザからは呼ばない
import type { ActContext } from '../engine/act.ts';
import { draftSchema } from './schema.ts';
import { SYSTEM, userPrompt } from './prompt.ts';
import { WISH_MAX } from './gemini-limits.ts';

/** ふだん使うモデルと、混んでいるときに切り替えるモデル */
export const MODEL = 'gemini-3.5-flash-lite';
export const BACKUP = 'gemini-3.1-flash-lite';
/** 1 つのモデルで試す回数と、次を試すまでの待ち（秒。1 回目は待たない） */
const TRIES = 3, WAIT = [0, 2, 4];
const URL = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;


/** 届いた状況を、決まった形だけに絞る（なんでも AI に渡せる入口にしない） */
export function cleanContext(raw: any): ActContext {
  const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  if (!raw || typeof raw !== 'object' || typeof raw.act !== 'number') throw new Error('形がちがう');
  return {
    act: Math.min(4, Math.max(1, Math.round(raw.act))), from: Number(raw.from) || 20, to: Number(raw.to) || 29, end: Number(raw.end) || 60,
    wish: { dream: cut(raw.wish?.dream, WISH_MAX), world: cut(raw.wish?.world, WISH_MAX) },
    dream: raw.dream && typeof raw.dream === 'object' ? JSON.parse(JSON.stringify(raw.dream).slice(0, 600)) : null,
    money: raw.money ?? {}, stress: Number(raw.stress) || 0,
    holdings: (Array.isArray(raw.holdings) ? raw.holdings : []).slice(0, 40),
    skills: (Array.isArray(raw.skills) ? raw.skills : []).slice(0, 30).map((x: unknown) => cut(x, 30)),
    eras: (Array.isArray(raw.eras) ? raw.eras : []).slice(0, 4),
    story: (Array.isArray(raw.story) ? raw.story : []).slice(0, 40).map((x: any) => ({
      age: Number(x?.age) || 0, event: cut(x?.event, 30), choice: x?.choice == null ? null : cut(x.choice, 30),
      ...(x?.result && { result: cut(x.result, 160) }), ...(Array.isArray(x?.got) && { got: x.got.slice(0, 5).map((g: unknown) => cut(g, 30)) }),
    })),
    coming: (Array.isArray(raw.coming) ? raw.coming : []).slice(0, 20),
  };
}

/** 1 期分を作る。答えは JSON Schema で形を決めてあるので、そのまま parse できる。
 * 混んでいる（503・429・500）か答えが壊れていたら、少し待ってやり直す。ふだんのモデルで 3 回だめなら、BACKUP で 3 回 */
export async function generateAct(x: ActContext, key: string, models = [MODEL, BACKUP]): Promise<unknown> {
  let last: unknown;
  for (const model of models) {
    for (let i = 0; i < TRIES; i++) {
      if (WAIT[i]) await new Promise((r) => setTimeout(r, (WAIT[i] + Math.random()) * 1000)); // ばらつきをつけて、みんなで同時にやり直さない
      try { return await once(x, key, model); } catch (e) {
        last = e;
        if (!/Gemini (429|500|503)|JSON/.test(String(e))) throw e; // 混雑と壊れた答えのほかは、やり直しても同じ
      }
    }
  }
  throw last;
}
async function once(x: ActContext, key: string, model: string): Promise<unknown> {
  const res = await fetch(URL(model), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt(x) }] }],
      generationConfig: { responseMimeType: 'application/json', responseJsonSchema: draftSchema(!x.dream), temperature: 0.9 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body: any = await res.json();
  const text = body.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '';
  if (!text) throw new Error(`Gemini の答えが空（${body.candidates?.[0]?.finishReason ?? '理由なし'}）`);
  return JSON.parse(text);
}
