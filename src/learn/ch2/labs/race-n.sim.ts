import { between, oneOf, rand } from '../../kit/rand.ts';

/* A adds one to N; B prints it and sets it to nought. In whole statements, or
   with the adding taken apart as the machine has it: fetch, add, put back. */

export type Who = 'A' | 'B';
export interface Memory {
    n: number;
    /** What A has in its register, and what has been printed. */
    r?: number;
    out?: number;
    /** Who wrote N last. */
    by?: Who;
}
type Line = readonly [text: string, does: (m: Memory) => Memory];

const PRINT: Line = ['print(N)', m => ({ ...m, out: m.n })];
const CLEAR: Line = ['N = 0', m => ({ ...m, n: 0, by: 'B' })];
export const CODE: Record<'whole' | 'split', Record<Who, readonly Line[]>> = {
    whole: { A: [['N = N + 1', m => ({ ...m, n: m.n + 1, by: 'A' })]], B: [PRINT, CLEAR] },
    split: {
        A: [
            ['R = N', m => ({ ...m, r: m.n })],
            ['R = R + 1', m => ({ ...m, r: m.r! + 1 })],
            ['N = R', m => ({ ...m, n: m.r!, by: 'A' })],
        ],
        B: [PRINT, CLEAR],
    },
};
export type Cut = keyof typeof CODE;

/** How things stand after each step, from before the first. */
export function run(cut: Cut, order: readonly Who[], n: number): Memory[] {
    const at = { A: 0, B: 0 };
    const all: Memory[] = [{ n }];
    for (const w of order) all.push(CODE[cut][w][at[w]++][1](all[all.length - 1]));
    return all;
}

/** Every way the two can be mixed. */
export function orders(cut: Cut): Who[][] {
    const mix = (a: number, b: number): Who[][] => (a + b === 0 ? [[]] : [...(a ? mix(a - 1, b).map((o): Who[] => ['A', ...o]) : []), ...(b ? mix(a, b - 1).map((o): Who[] => ['B', ...o]) : [])]);
    return mix(CODE[cut].A.length, CODE[cut].B.length);
}

/** Where the adding fell: before both of B's lines, between, after, or around the clearing. */
export type Way = 'before' | 'between' | 'after' | 'around';
export const WAYS: Way[] = ['before', 'between', 'after', 'around'];
export function way(cut: Cut, order: readonly Who[]): Way {
    const [{ out, n }] = run(cut, order, 5).slice(-1);
    return out === 6 ? 'before' : n === 0 ? 'between' : n === 1 ? 'after' : 'around';
}

/** What's printed and what's left, by where the adding fell. */
export const ends = (w: Way, n: number): [out: number, left: number] => ({ before: [n + 1, 0], between: [n, 0], after: [n, 1], around: [n, n + 1] })[w] as [number, number];

export interface Problem {
    cut: Cut;
    order: Who[];
    n: number;
}
/** One to be told before it's run. Each way it can go comes as often. */
export function problem(seed: number): Problem {
    const r = rand(seed * 7919);
    const w = oneOf(r, WAYS);
    const cut: Cut = w === 'around' || r() < 0.6 ? 'split' : 'whole';
    return { cut, order: oneOf(r, orders(cut).filter(o => way(cut, o) === w)), n: between(r, 3, 8) };
}
