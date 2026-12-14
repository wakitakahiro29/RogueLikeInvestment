// node で json を読む（画面のほうは src/ui/main.ts が vite で読む）
import { readFileSync } from 'node:fs';
import { loadDb } from '../engine/data.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../../data/${name}.json`, import.meta.url), 'utf-8'));
export const raw = () => ({ assets: read('assets'), skills: read('skills'), events: read('events'), titles: read('titles'), eras: read('eras'), vocab: read('vocab') });
export const readDb = () => loadDb(raw());
