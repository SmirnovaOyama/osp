/* Four programs, each with 15 ms to compute, taking turns on one CPU or
   shared out between two. A CPU gives each of its own a slice in turn, and
   going from one to the next costs it time. */

export const NAMES = ['A', 'B', 'C', 'D'];
export const WORK = 15;
/** The slices to cut: each goes into the work a whole number of times. */
export const SLICES = [15, 5, 3, 1];
export const COSTS = [0, 1, 2];

export interface Slice {
    i: number;
    cpu: number;
    from: number;
    to: number;
}
export interface Swap {
    cpu: number;
    from: number;
    to: number;
    /** Who left, and who comes on: nobody after the last. */
    out: number;
    into?: number;
}
export interface Plan {
    slices: Slice[];
    swaps: Swap[];
    /** When each CPU is through. */
    ends: number[];
    end: number;
}

/** `on[i]` is the CPU program `i` runs on. */
export function plan(on: readonly number[], slice: number, cost: number): Plan {
    const slices: Slice[] = [];
    const swaps: Swap[] = [];
    const ends = [0, 1].map(cpu => {
        const queue = on.map((c, i) => ({ i, left: WORK, mine: c === cpu })).filter(x => x.mine);
        let t = 0;
        while (queue.length) {
            const x = queue.shift()!;
            const ms = Math.min(slice, x.left);
            slices.push({ i: x.i, cpu, from: t, to: t + ms });
            t += ms;
            x.left -= ms;
            if (x.left) queue.push(x);
            const into = queue[0]?.i;
            if (cost && into !== x.i) {
                swaps.push({ cpu, from: t, to: t + cost, out: x.i, into });
                t += cost;
            }
        }
        return t;
    });
    return { slices, swaps, ends, end: Math.max(...ends) };
}

/** Who is running at the instant `t`. */
export const running = (p: Plan, t: number) => p.slices.filter(s => s.from <= t && t < s.to);

/** Who has run at some time between `a` and `b`. */
export const caught = (p: Plan, a: number, b: number) => NAMES.map((_, i) => i).filter(i => p.slices.some(s => s.i === i && s.from < b && s.to > a));

/** For how long between `a` and `b` two were running at once. */
export const together = (p: Plan, a: number, b: number) =>
    p.slices
        .filter(s => s.cpu === 0)
        .flatMap(s => p.slices.filter(o => o.cpu === 1).map(o => Math.max(0, Math.min(s.to, o.to, b) - Math.max(s.from, o.from, a))))
        .reduce((x, y) => x + y, 0);

/** The shortest stretch of whole ms in which all four have run. */
export function shortest(p: Plan): number {
    let best = Infinity;
    for (let a = 0; a < p.end; a++) {
        const seen = NAMES.map((_, i) => {
            const next = p.slices.filter(s => s.i === i && s.to > a).map(s => Math.max(s.from, a) + 1);
            return next.length ? Math.min(...next) : Infinity;
        });
        best = Math.min(best, Math.max(...seen) - a);
    }
    return best;
}

/** What part of the one CPU's time each of the four gets. */
export const share = (p: Plan) => WORK / p.end;
