import { copyWorld, ready, step, type Did, type Program, type World } from './run.ts';

/* Every order in which processes can run, tried out. If the code goes wrong in
   any of them, the one with the fewest changes of process comes back, to be
   played step by step: that's the one that's easiest to follow. */

export interface Rules<H> {
    /** What is wrong with this moment, in a sentence, if anything is. */
    bad?: (w: World<H>) => string | undefined;
    /** What is wrong with how it ended. */
    end?: (w: World<H>) => string | undefined;
    /** Being stuck for good is no fault: the processes are meant to go on for ever. */
    endless?: true;
    /** How many different moments to look at before giving up. */
    most?: number;
}
export type Finding<H> =
    | { ok: true; states: number }
    | {
          ok: false;
          /** `bad`: a moment that mustn't be. `stuck`: everybody waits. `spin`: some go round for ever. `end`: it came out wrong. `huge`: too much to try. */
          why: 'bad' | 'stuck' | 'spin' | 'end' | 'huge';
          says: string;
          /** Who takes each step on the way there. */
          path: number[];
          world: World<H>;
      };

const keyOf = <H>(w: World<H>) => JSON.stringify([w.mem, w.procs.map(q => (q.over ? 0 : [q.at, q.stack, q.frames.map(f => [f.back, f.vars])])), w.host]);

export function explore<H>(p: Program<H>, from: World<H>, { bad, end, endless, most = 60_000 }: Rules<H> = {}): Finding<H> {
    // Each moment: how it was come by, and where it leads.
    const seen = new Map<string, number>();
    const came: { from: number; who: number }[] = [];
    const leads: number[][] = [];
    const good: number[] = [];
    const path = (i: number) => {
        const out: number[] = [];
        for (let x = i; came[x].from >= 0; x = came[x].from) out.push(came[x].who);
        return out.reverse();
    };
    const add = (w: World<H>, f: number, who: number) => {
        const key = keyOf(w);
        const old = seen.get(key);
        if (old !== undefined) return { i: old, fresh: false };
        const i = came.length;
        seen.set(key, i);
        came.push({ from: f, who });
        leads.push([]);
        return { i, fresh: true };
    };
    const first = copyWorld(from);
    const says = bad?.(first);
    if (says) return { ok: false, why: 'bad', says, path: [], world: first };
    let ring: { w: World<H>; i: number; who: number }[] = [{ w: first, i: add(first, -1, -1).i, who: -1 }];
    let ended: { i: number; w: World<H>; says: string } | undefined;
    // A ring at a time: all that can be come by with so many changes of process.
    while (ring.length) {
        const after: typeof ring = [];
        for (let at = 0; at < ring.length; at++) {
            const { w, i, who: last } = ring[at];
            const can = w.procs.map((_, who) => who).filter(who => ready(p, w, who));
            if (!can.length) {
                const left = w.procs.filter(q => !q.over).length;
                if (left && !endless) return { ok: false, why: 'stuck', says: '', path: path(i), world: w };
                const wrong = left ? undefined : end?.(w);
                if (wrong) ended ??= { i, w, says: wrong };
                good.push(i);
                continue;
            }
            for (const who of can) {
                const next = copyWorld(w);
                step(p, next, who);
                const { i: to, fresh } = add(next, i, who);
                leads[i].push(to);
                if (!fresh) continue;
                const wrong = bad?.(next);
                if (wrong) return { ok: false, why: 'bad', says: wrong, path: path(to), world: next };
                if (came.length > most) return { ok: false, why: 'huge', says: '', path: [], world: from };
                (who === last || last < 0 ? ring : after).push({ w: next, i: to, who });
            }
        }
        if (ended) return { ok: false, why: 'end', says: ended.says, path: path(ended.i), world: ended.w };
        ring = after;
    }
    if (!endless) {
        // Whatever can't get to an end any more goes round for ever.
        const back: number[][] = came.map(() => []);
        leads.forEach((all, i) => all.forEach(to => back[to].push(i)));
        const fine = new Uint8Array(came.length);
        const todo = good.slice();
        todo.forEach(i => (fine[i] = 1));
        for (let i = todo.pop(); i !== undefined; i = todo.pop()) for (const b of back[i]) if (!fine[b]) (fine[b] = 1), todo.push(b);
        const lost = fine.indexOf(0);
        if (lost >= 0) {
            const way = path(lost);
            return { ok: false, why: 'spin', says: '', path: way, world: replay(p, from, way).world };
        }
    }
    return { ok: true, states: came.length };
}

export interface Shown<H> {
    did: Did;
    /** How things stood after it. */
    world: World<H>;
}
/** The same steps again, one by one, to be shown. */
export function replay<H>(p: Program<H>, from: World<H>, path: readonly number[]): { shown: Shown<H>[]; world: World<H> } {
    let world = copyWorld(from);
    const shown = path.map(who => {
        world = copyWorld(world);
        const did = step(p, world, who)!;
        return { did, world };
    });
    return { shown, world };
}
