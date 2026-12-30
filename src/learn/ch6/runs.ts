import type { FramesBlock } from '../../data/types.ts';

/* The page-replacement algorithms, worked out rather than typed in: the frame
   tables in the lessons are drawn from here, and a lab can play against them. */

export type Way = 'OPT' | 'FIFO' | 'LRU';

export interface Run {
    /** What's in each frame after every reference. A page keeps the frame it came into. */
    frames: number[][];
    fault: boolean[];
    /** The page sent out at each reference, if one was. */
    out: (number | undefined)[];
    faults: number;
    swaps: number;
}

/** Goes through `refs` with `size` frames, all of them empty at first. */
export function run(way: Way, refs: readonly number[], size: number): Run {
    const slots: number[] = [];
    const came = new Map<number, number>();
    const used = new Map<number, number>();
    const next = (page: number, now: number) => {
        const at = refs.indexOf(page, now + 1);
        return at < 0 ? Infinity : at;
    };
    const steps = refs.map((page, now) => {
        const miss = !slots.includes(page);
        let out: number | undefined;
        if (miss) {
            if (slots.length < size) slots.push(page);
            else {
                // The one that goes is the one with the least of this.
                const keep = { OPT: (p: number) => -next(p, now), FIFO: (p: number) => came.get(p)!, LRU: (p: number) => used.get(p)! }[way];
                out = slots.reduce((a, b) => (keep(b) < keep(a) ? b : a));
                slots[slots.indexOf(out)] = page;
            }
            came.set(page, now);
        }
        used.set(page, now);
        return { slots: [...slots], miss, out };
    });
    return {
        frames: steps.map(s => s.slots),
        fault: steps.map(s => s.miss),
        out: steps.map(s => s.out),
        faults: steps.filter(s => s.miss).length,
        swaps: steps.filter(s => s.out !== undefined).length,
    };
}

/** The same, as a figure. */
export function framesOf(way: Way, refs: number[], size: number, caption?: string): { frames: FramesBlock } {
    const { frames, fault, out } = run(way, refs, size);
    return { frames: { refs, frames, fault, swap: out.map(o => o !== undefined), caption } };
}

/** Twenty references, for three frames: 9 faults by OPT, 12 by LRU, 15 by FIFO. */
export const TWENTY = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];
