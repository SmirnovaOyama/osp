import { kept } from '../lib/kept';

/* How far a reader has been led in each level of a lab, and whether the guide
   lies open. Folded away in one lab, it's folded away in all of them. */

interface Led {
    shut: boolean;
    /** How many of its steps are done, by `1.write-word/0`: the lab, and the level counted from 0. */
    at: Record<string, number>;
}

export const led = kept<Led>('os-quiz.guide.v1', { shut: false, at: {} }, raw => {
    const { shut, at } = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Led, unknown>>;
    return { shut: shut === true, at: at && typeof at === 'object' ? Object.fromEntries(Object.entries(at).filter((e): e is [string, number] => Number.isInteger(e[1]) && e[1] > 0)) : {} };
});

export const foldGuide = (shut: boolean) => led.set(old => ({ ...old, shut }));
/** Never fewer than before. */
export const leadTo = (level: string, steps: number) => (led.get().at[level] ?? 0) < steps && led.set(old => ({ ...old, at: { ...old.at, [level]: steps } }));
/** Begun afresh: all of a lab's levels, or all there are. */
export const unlead = (lab?: string) => led.set(old => ({ ...old, at: Object.fromEntries(Object.entries(old.at).filter(([k]) => lab && !k.startsWith(`${lab}/`))) }));
