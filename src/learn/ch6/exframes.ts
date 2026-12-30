import type { FramesBlock } from '../../data/types.ts';

/* The page-frame tables in the answers are worked out here, not typed in. */

type Way = 'FIFO' | 'LRU' | 'OPT';

interface More {
    /** Pages already in memory, the one that came first at the front. */
    held?: number[];
    /** The first reference to draw, counted from 0. */
    from?: number;
    caption?: string;
}

/** What's in each frame after every reference. */
export function frames(way: Way, refs: number[], size: number, { held = [], from = 0, caption }: More = {}): { frames: FramesBlock } {
    const slots = [...held];
    const came = new Map(held.map((p, i) => [p, i - held.length]));
    const used = new Map(came);
    const steps = refs.map((page, now) => {
        const miss = !slots.includes(page);
        const full = miss && slots.length === size;
        if (full) {
            const next = (p: number) => (refs.includes(p, now + 1) ? refs.indexOf(p, now + 1) : Infinity);
            const stays = { FIFO: (p: number) => came.get(p)!, LRU: (p: number) => used.get(p)!, OPT: (p: number) => -next(p) }[way];
            const out = slots.reduce((a, b) => (stays(b) < stays(a) ? b : a));
            slots[slots.indexOf(out)] = page;
        } else if (miss) slots.push(page);
        if (miss) came.set(page, now);
        used.set(page, now);
        return { slots: [...slots], miss, full };
    });
    const shown = steps.slice(from);
    return {
        frames: {
            refs: refs.slice(from),
            frames: shown.map(s => s.slots),
            fault: shown.map(s => s.miss),
            swap: shown.map(s => s.full),
            caption,
        },
    };
}
