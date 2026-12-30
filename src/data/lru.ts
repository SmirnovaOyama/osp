import type { FramesBlock } from './types';

/* The page-frame tables are worked out here instead of typed in by hand. */
export function lru(refs: number[], size: number, caption?: string): FramesBlock {
    const slots: number[] = [];
    const lastUse = new Map<number, number>();
    const frames: number[][] = [];
    const fault: boolean[] = [];
    const swap: boolean[] = [];

    refs.forEach((page, time) => {
        const held = slots.includes(page);
        let out = false;
        if (!held) {
            if (slots.length < size) {
                slots.push(page);
            } else {
                const oldest = slots.reduce((a, b) => (lastUse.get(a)! <= lastUse.get(b)! ? a : b));
                slots[slots.indexOf(oldest)] = page;
                out = true;
            }
        }
        lastUse.set(page, time);
        frames.push([...slots]);
        fault.push(!held);
        swap.push(out);
    });

    return { refs, frames, fault, swap, caption };
}
