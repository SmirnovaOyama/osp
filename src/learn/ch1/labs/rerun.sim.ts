import { between, rand, shuffled } from '../../kit/rand.ts';

/* A few programs on one CPU, all with the same work to do, stopping twice on
   the way for a device that answers when it likes. Who is through first is up
   to that, and so is what's left in x, unless one waits for the other. */

export const WORK = 20;
/** How long one keeps the CPU while others want it, in ms. */
const SLICE = 2;

/** On the CPU, wanting it, at its device, held till the other is through, through. */
export type State = 'cpu' | 'ready' | 'io' | 'held' | 'done';
export interface Stop {
    /** After how much of its work, and for how long. */
    at: number;
    ms: number;
}
export interface Race {
    stops: Stop[][];
    /** Each ms: how much work each has done, and how it stands. */
    frames: { did: number[]; state: State[] }[];
    ends: number[];
    /** Which was through first, second, … */
    order: number[];
    end: number;
    /** How long the second was held at the end, in ms. */
    held: number;
}

/** `sync`: the second isn't through before the first is. */
export function race(n: number, seed: number, sync = false): Race {
    const r = rand(seed);
    const stops = Array.from({ length: n }, () => [
        { at: between(r, 5, 6), ms: between(r, 2, 26) },
        { at: between(r, 14, 15), ms: between(r, 2, 26) },
    ]);
    const did = stops.map(() => 0);
    const state: State[] = stops.map(() => 'ready');
    const back = stops.map(() => 0);
    const ends = stops.map(() => 0);
    const queue = shuffled(stops.map((_, i) => i), r);
    const frames = [{ did: [...did], state: [...state] }];
    let on = -1;
    let used = 0;
    let held = 0;
    for (let t = 1; state.some(s => s !== 'done'); t++) {
        if (state[1] === 'held') {
            held++;
            if (state[0] === 'done') {
                state[1] = 'done';
                ends[1] = t;
            }
        }
        state.forEach((s, i) => {
            if (s === 'io' && back[i] < t) {
                state[i] = 'ready';
                queue.push(i);
            }
        });
        if (on < 0 && queue.length) {
            on = queue.shift()!;
            used = 0;
            state[on] = 'cpu';
        }
        if (on >= 0) {
            const i = on;
            did[i]++;
            used++;
            const stop = stops[i].find(s => s.at === did[i]);
            if (did[i] === WORK) {
                state[i] = sync && i === 1 && state[0] !== 'done' ? 'held' : 'done';
                ends[i] = t;
                on = -1;
            } else if (stop) {
                state[i] = 'io';
                back[i] = t + stop.ms;
                on = -1;
            } else if (used === SLICE && queue.length) {
                state[i] = 'ready';
                queue.push(i);
                on = -1;
            }
        }
        frames.push({ did: [...did], state: [...state] });
    }
    const order = ends.map((_, i) => i).sort((a, b) => ends[a] - ends[b]);
    return { stops, frames, ends, order, end: frames.length - 1, held };
}

/** x starts at 1; the first adds one to it, the second doubles it. */
export const OPS = [(x: number) => x + 1, (x: number) => x * 2];
export const xAfter = (order: readonly number[]) => order.reduce((x, i) => OPS[i](x), 1);

/** The seed for the next run without sync. Three alike with the other never
 *  seen, and it goes on to one that ends the other way. */
export function nextSeed(seed: number, before: readonly number[]): number {
    if (before.length < 3 || new Set(before).size > 1) return seed;
    let s = seed;
    while (xAfter(race(2, s).order) === before[0]) s++;
    return s;
}
