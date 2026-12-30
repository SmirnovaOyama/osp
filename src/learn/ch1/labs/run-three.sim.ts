/* Three programs that compute, wait for a device and compute again. Each time
   the CPU is free the reader says who has it next; with one program in memory
   at a time, whoever is picked stays till it's done. */

export interface Program {
    name: string;
    /** In ms: computing, a device, computing, … */
    bursts: number[];
}
export const PROGRAMS: Program[] = [
    { name: 'A', bursts: [10, 40, 20] },
    { name: 'B', bursts: [30, 60, 10] },
    { name: 'C', bursts: [20, 40, 20, 20, 40] },
];
export interface Run {
    i: number;
    from: number;
    to: number;
    /** On a device, not on the CPU. */
    io: boolean;
}
export interface Play {
    runs: Run[];
    /** When the next choice is, or the end. */
    t: number;
    /** Who can be picked then. */
    ready: number[];
    over: boolean;
}

export function play(all: readonly Program[], picks: readonly number[], many: boolean): Play {
    const runs: Run[] = [];
    const next = all.map(() => 0);
    const back = all.map(() => 0);
    let t = 0;
    const burst = (i: number) => {
        const b = all[i].bursts;
        const to = t + b[next[i]];
        runs.push({ i, from: t, to, io: false });
        t = to;
        const io = b[next[i] + 1];
        if (io) runs.push({ i, from: to, to: to + io, io: true });
        back[i] = to + (io ?? 0);
        next[i] += 2;
    };
    const left = () => all.map((_, i) => i).filter(i => next[i] < all[i].bursts.length);
    const settle = () => {
        // Nobody can go on: the CPU waits for the first to come back.
        const l = left();
        if (many && l.length) t = Math.max(t, Math.min(...l.map(i => back[i])));
    };
    for (const i of picks) {
        if (many) burst(i);
        else
            while (next[i] < all[i].bursts.length) {
                t = Math.max(t, back[i]);
                burst(i);
            }
        settle();
    }
    const l = left();
    return { runs, t, ready: many ? l.filter(i => back[i] <= t) : l, over: !l.length };
}

/** How long the CPU has worked by `now`. */
export const worked = (runs: readonly Run[], now: number) => runs.reduce((sum, r) => sum + (r.io ? 0 : Math.max(0, Math.min(now, r.to) - r.from)), 0);

export type Place = 'cpu' | 'io' | 'ready' | 'done';
/** Where each is at `now`. */
export const places = (all: readonly Program[], p: Play, now: number): Place[] =>
    all.map((x, i) => {
        const mine = p.runs.filter(r => r.i === i);
        const on = mine.find(r => r.from <= now && now < r.to);
        if (on) return on.io ? 'io' : 'cpu';
        return mine.length === x.bursts.length && now >= mine[mine.length - 1].to ? 'done' : 'ready';
    });
