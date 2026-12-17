// Cloudflare Worker：ゲームのファイルを配り、/api/act で Gemini に次の 10 年を作ってもらう。キーは Worker の secret（GEMINI_API_KEY）
import { cleanContext, generateAct } from '../src/ai/gemini.ts';

interface Env { GEMINI_API_KEY: string; ASSETS: { fetch: (req: Request) => Promise<Response> } }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname !== '/api/act') return env.ASSETS.fetch(req);
    if (req.method !== 'POST') return new Response('POST だけ', { status: 405 });
    try {
      const draft = await generateAct(cleanContext(await req.json()), env.GEMINI_API_KEY);
      return Response.json(draft);
    } catch (e) {
      return Response.json({ error: String(e instanceof Error ? e.message : e).slice(0, 300) }, { status: 502 });
    }
  },
};
