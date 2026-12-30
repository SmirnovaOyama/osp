import { between, oneOf, rand, shuffled } from '../../kit/rand.ts';

/* Four user threads of one process, one CPU, and some kernel threads between.
   A thread that reads the disk takes its kernel thread out of play with it;
   when none is left, nobody runs, however ready they are. */

export const THREADS = [0, 1, 2, 3];
/** So many ms of computing, then so many of reading, over and over; or computing alone. */
export type Job = { run: number; read: number } | null;
export type Load = readonly Job[];
export const FIRST: Load = [{ run: 1, read: 4 }, { run: 1, read: 4 }, null, null];

/** What the CPU did with one ms. `amiss`: it stood idle through a wrong choice. */
export interface Slot {
    who?: number;
    kst?: number;
    amiss?: boolean;
}
export interface Read {
    who: number;
    kst: number;
    from: number;
    to: number;
}
export interface World {
    ksts: number;
    load: Load;
    slots: readonly Slot[];
    reads: readonly Read[];
    /** The ready ones, the longest there first. */
    queue: readonly number[];
    /** How long each still computes before it reads. */
    left: readonly number[];
}
export const begin = (ksts: number, load: Load = FIRST): World => ({ ksts, load, slots: [], reads: [], queue: THREADS, left: load.map(j => j?.run ?? Infinity) });

export const now = (w: World) => w.slots.length;
export const reading = (w: World) => w.reads.filter(r => r.to > now(w));
/** Who can have the next ms: the ready ones, as long as a kernel thread is left for them. */
export const able = (w: World) => (reading(w).length < w.ksts ? w.queue : []);
/** Who had the last ms and would go on if nobody else came. */
export const running = (w: World): Slot | undefined => {
    const last = w.slots[now(w) - 1];
    return last?.who !== undefined && !reading(w).some(r => r.who === last.who) ? last : undefined;
};

/** With a kernel thread for everyone each has its own; else the first one free will do. */
const kstFor = (w: World, who: number) => (w.ksts === THREADS.length ? who : THREADS.find(k => !reading(w).some(r => r.kst === k))!);

/** One ms, given to somebody who can have it or to nobody. */
export function tick(w: World, who?: number, amiss?: boolean): World {
    const at = now(w) + 1;
    const kst = who === undefined ? undefined : kstFor(w, who);
    const left = [...w.left];
    const reads = [...w.reads];
    const back = w.reads.filter(r => r.to === at).map(r => r.who);
    const queue = [...w.queue.filter(t => t !== who), ...back];
    if (who !== undefined && --left[who] > 0) queue.push(who);
    else if (who !== undefined) {
        const { run, read } = w.load[who]!;
        left[who] = run;
        reads.push({ who, kst: kst!, from: at, to: at + read });
    }
    return { ...w, slots: [...w.slots, { who, kst, amiss }], reads, queue, left };
}

/* ── the reader says who goes next ── */

export const SHORT = 12;
export type Verdict = 'runs' | 'idles' | 'reading' | 'stuck' | 'wasted';
/** What becomes of a choice: a thread, or nobody. A wrong one costs a ms. */
export function choose(w: World, who?: number): { next: World; verdict: Verdict } {
    const can = able(w);
    if (who !== undefined && can.includes(who)) return { next: tick(w, who), verdict: 'runs' };
    if (who === undefined && !can.length) {
        let next = w;
        while (!able(next).length && now(next) < SHORT) next = tick(next);
        return { next, verdict: 'idles' };
    }
    return { next: tick(w, undefined, true), verdict: who === undefined ? 'wasted' : reading(w).some(r => r.who === who) ? 'reading' : 'stuck' };
}

const through = (w: World, holds: (s: Slot) => boolean) => w.reads.some(r => r.to <= now(w) && w.slots.slice(r.from, r.to).every(holds));
/** One read, and the reader knew all along that nobody could run. */
export const stopped = (w: World) => w.ksts === 1 && through(w, s => s.who === undefined && !s.amiss);
/** One read, and somebody else ran all through it. */
export const wentOn = (w: World) => w.ksts > 1 && through(w, s => s.who !== undefined);

/* ── by turns, a ms each ── */

export const LONG = 24;
/** How things stand after each ms, from before the first. */
export function byTurns(ksts: number, load: Load): World[] {
    const all = [begin(ksts, load)];
    while (all.length <= LONG) {
        const w = all[all.length - 1];
        all.push(tick(w, able(w)[0]));
    }
    return all;
}
export const idle = (w: World) => w.slots.filter(s => s.who === undefined).length;
export const least = (load: Load) => THREADS.map(i => i + 1).find(k => !idle(byTurns(k, load)[LONG]))!;
/** The most that read at one time when there's a kernel thread for everyone. */
export const together = (load: Load) => Math.max(...byTurns(THREADS.length, load).slice(0, LONG).map(w => reading(w).length));

/** The first is always the same; after it, each least number comes as often. */
export function loadOf(round: number, seed: number): Load {
    if (!round) return FIRST;
    const r = rand(seed + round * 7919);
    const want = oneOf(r, [2, 3, 4]);
    for (;;) {
        const readers = between(r, 1, 3);
        const job = { run: between(r, 1, 2), read: between(r, 1, 6) };
        const load = shuffled(THREADS.map(i => (i < readers ? job : null)), r);
        if (least(load) === want) return load;
    }
}
