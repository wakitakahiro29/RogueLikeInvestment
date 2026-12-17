import { defineConfig, loadEnv, type Plugin } from 'vite';
import { cleanContext, generateAct } from './src/ai/gemini.ts';

/** 手元（npm run dev）でも、Worker と同じ /api/act を使えるようにする。キーは .env.local から読み、ブラウザには渡さない */
function actApi(key: string): Plugin {
  return {
    name: 'act-api',
    configureServer(server) {
      server.middlewares.use('/api/act', (req, res) => {
        let body = '';
        req.on('data', (x) => { body += x; });
        req.on('end', async () => {
          res.setHeader('content-type', 'application/json');
          try { res.end(JSON.stringify(await generateAct(cleanContext(JSON.parse(body)), key))); } catch (e) {
            res.statusCode = 502;
            res.end(JSON.stringify({ error: String(e instanceof Error ? e.message : e).slice(0, 300) }));
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  build: { chunkSizeWarningLimit: 3000 },
  plugins: [actApi(loadEnv(mode, process.cwd(), '').GEMINI_API_KEY ?? '')],
}));
