/* Chance that can be had again: the same seed gives the same numbers, so a
   shuffled question looks the same on every visit and a lab can be run over. */

export type Rand = () => number;

/** Numbers from 0 up to 1, from a seed (mulberry32). */
export function rand(seed: number): Rand {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A seed out of words. */
export function seedOf(text: string): number {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
}

/** A whole number from `low` to `high`, both included. */
export const between = (r: Rand, low: number, high: number) => low + Math.floor(r() * (high - low + 1));
export const oneOf = <T>(r: Rand, list: readonly T[]): T => list[Math.floor(r() * list.length)];

export function shuffled<T>(list: readonly T[], r: Rand): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** The places 0 to n-1 in another order, never the one they were in. */
export function mixed(n: number, seed: number): number[] {
    const own = Array.from({ length: n }, (_, i) => i);
    if (n < 2) return own;
    for (let k = 0; ; k++) {
        const out = shuffled(own, rand(seed + k));
        if (out.some((x, i) => x !== i)) return out;
    }
}
