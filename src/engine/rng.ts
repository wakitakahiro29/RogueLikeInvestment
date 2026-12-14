// seed で再現できる乱数。状態を持たず、「seed ＋ 用途の名前」から作る。
// 用途ごとに分けるので、同じ seed なら、何を選んでも世界（map・ファクター・候補）は同じになる。

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 2246822507);
  h ^= h >>> 13; h = Math.imul(h, 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export type Rng = () => number;

export function stream(seed: number, ...tags: (string | number)[]): Rng {
  let a = hash(`${seed}|${tags.join('|')}`);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
export const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)];
export const d6 = (r: Rng) => int(r, 1, 6);
export function gauss(r: Rng): number {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}
export function shuffle<T>(r: Rng, list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function weighted<T>(r: Rng, list: readonly T[], w: (x: T) => number): T | null {
  const total = list.reduce((a, x) => a + w(x), 0);
  if (total <= 0) return null;
  let u = r() * total;
  for (const x of list) { u -= w(x); if (u < 0) return x; }
  return list[list.length - 1];
}
