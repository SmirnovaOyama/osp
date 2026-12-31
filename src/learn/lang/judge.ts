import { copyWorld, ready, step, type Program, type World } from './run.ts';

/* What can go on for ever. explore.ts looks for the moment when something
   breaks. Here the whole map of moments is kept and searched for roads that
   lead round: a process that's never let in while the others come and go, two
   that keep giving way to one another, one that does nothing but ask. For each
   there's a way to show it: the steps up to there, and those that repeat. */

/** What a process is about, as far as the room is concerned. */
export type Phase =
    /** Nothing: it may never want to go in again. */
    | 'idle'
    /** Asking to be let in. */
    | 'waits'
    | 'inside'
    /** Out again, but not done with leaving. */
    | 'leaves'
    | 'over';
export interface Way {
    /** Who takes each step on the way there. */
    path: number[];
    /** The steps that can be taken again and again from there. Empty where everything has come to a stop. */
    loop: number[];
    /** Whom it happens to. */
    who: number;
    /** Of one that waits for ever: whether others go in in the meantime, again and again. */
    passed?: boolean;
}
export interface Judged {
    /** How many different moments there are. */
    states: number;
    /** More than could be looked at: the rest says nothing. */
    huge?: true;
    /** 忙则等待: too many are inside at once. */
    crowd?: Way;
    /** 空闲让进: the room is free and somebody asks, yet nobody can ever go in. */
    shut?: Way;
    /** 有限等待: one waits for ever, though it gets its turns. */
    starves?: Way;
    /** 让权等待: while another is inside, the one that waits keeps the CPU busy with asking. */
    spins?: Way;
}
export interface Room<H> {
    phase: (w: World<H>, who: number) => Phase;
    /** Whether those who are inside may be there together. Otherwise it's one at a time. */
    fits?: (inside: number[], w: World<H>) => boolean;
    /** Only these are asked about waiting for ever. */
    whom?: readonly number[];
    most?: number;
}

const keyOf = <H>(w: World<H>) => JSON.stringify([w.mem, w.procs.map(q => (q.over ? 0 : [q.at, q.stack, q.frames.map(f => [f.back, f.vars])])), w.host]);
const INSIDE = 2;
const CODE: Record<Phase, number> = { idle: 0, waits: 1, inside: INSIDE, leaves: 3, over: 4 };

export function judge<H>(p: Program<H>, from: World<H>, { phase, fits = inside => inside.length < 2, whom, most = 40_000 }: Room<H>): Judged {
    const n = from.procs.length;
    const seen = new Map<string, number>();
    const came: { from: number; who: number }[] = [];
    /** Where each one's next step leads: -1 where it can't take one. */
    const leads: Int32Array[] = [];
    const about: Uint8Array[] = [];
    const full: boolean[] = [];
    const add = (w: World<H>, f: number, who: number) => {
        const key = keyOf(w);
        const old = seen.get(key);
        if (old !== undefined) return [old, false] as const;
        const i = came.length;
        seen.set(key, i);
        came.push({ from: f, who });
        leads.push(new Int32Array(n).fill(-1));
        const now = Uint8Array.from({ length: n }, (_, q) => CODE[phase(w, q)]);
        about.push(now);
        full.push(!fits([...now.keys()].filter(q => now[q] === INSIDE), w));
        return [i, true] as const;
    };
    const path = (i: number) => {
        const out: number[] = [];
        for (let x = i; came[x].from >= 0; x = came[x].from) out.push(came[x].who);
        return out.reverse();
    };
    const first = copyWorld(from);
    // Breadth first: what's found is come by in the fewest steps.
    const todo: { w: World<H>; i: number }[] = [{ w: first, i: add(first, -1, -1)[0] }];
    const out: Judged = { states: 0 };
    for (let at = 0; at < todo.length; at++) {
        const { w, i } = todo[at];
        todo[at] = undefined as never;
        if (full[i]) {
            out.crowd ??= { path: path(i), loop: [], who: about[i].indexOf(INSIDE) };
            // What comes of it is of no more interest.
            continue;
        }
        for (let who = 0; who < n; who++) {
            if (!ready(p, w, who)) continue;
            const next = copyWorld(w);
            step(p, next, who);
            const [to, fresh] = add(next, i, who);
            leads[i][who] = to;
            if (fresh) todo.push({ w: next, i: to });
        }
        if (came.length > most) return { ...out, states: came.length, huge: true };
    }
    out.states = came.length;
    const all = came.map((_, i) => i);
    const waits = (i: number, q: number) => about[i][q] === 1;
    const isIn = (i: number, q: number) => about[i][q] === INSIDE;
    const anyIn = (i: number) => about[i].includes(INSIDE);

    // One that asks while another is inside, and whose own steps lead round.
    for (const i of all) {
        if (out.spins || full[i] || !anyIn(i)) continue;
        for (let q = 0; q < n && !out.spins; q++) {
            if (!waits(i, q)) continue;
            const been = new Map<number, number>();
            const steps: number[] = [];
            let x = i;
            while (x >= 0 && waits(x, q) && !been.has(x)) {
                been.set(x, steps.length);
                steps.push(q);
                x = leads[x][q];
            }
            const since = been.get(x);
            if (since !== undefined) out.spins = { path: [...path(i), ...steps.slice(0, since)], loop: steps.slice(since), who: q };
        }
    }

    // The room is free. Whoever is idle may stay so for good: can one of those that ask still go in?
    const back: { i: number; who: number }[][] = came.map(() => []);
    leads.forEach((l, i) => l.forEach((to, who) => to >= 0 && back[to].push({ i, who })));
    const open = new Uint8Array(came.length);
    const near: number[] = all.filter(anyIn);
    near.forEach(i => (open[i] = 1));
    for (let i = near.pop(); i !== undefined; i = near.pop())
        for (const b of back[i])
            if (!open[b.i] && about[b.i][b.who] !== 0) {
                open[b.i] = 1;
                near.push(b.i);
            }
    const shut = all.find(i => !full[i] && !open[i] && about[i].includes(1));
    if (shut !== undefined) {
        // Go on by the steps of those that ask, until it's plain that it leads round, or nowhere.
        const been = new Map<number, number>();
        const steps: number[] = [];
        let x = shut;
        for (let turn = 0; !been.has(x * n + (turn % n)); turn++) {
            been.set(x * n + (turn % n), steps.length);
            const q = turn % n;
            if (about[x][q] !== 0 && leads[x][q] >= 0) {
                steps.push(q);
                x = leads[x][q];
            }
        }
        const since = [...been].find(([k]) => Math.floor(k / n) === x)?.[1] ?? steps.length;
        out.shut = { path: [...path(shut), ...steps.slice(0, since)], loop: steps.slice(since), who: about[shut].indexOf(1) };
    }

    // One that waits all along a road that leads round. Nobody may be held back
    // on it: whoever could go on somewhere goes on, or has no wish to go in. So
    // V lets in one of those that sleep, sooner or later, as a queue would.
    const best = (a: Way | undefined, b: Way) => (!a || (b.passed && !a.passed) || (a.passed === b.passed && a.path.length + a.loop.length > b.path.length + b.loop.length) ? b : a);
    const search = (of: readonly number[], q: number) => {
        for (const ring of rings(of, leads)) {
            const inRing = new Set(ring);
            const stays = (i: number, r: number) => leads[i][r] >= 0 && inRing.has(leads[i][r]);
            const moves = Array.from({ length: n }, (_, r) => ring.find(i => stays(i, r)));
            const held = moves.findIndex((i, r) => i === undefined && ring.some(x => leads[x][r] >= 0 && about[x][r] !== 0));
            if (held >= 0) {
                // It could go on somewhere and never does: look for a road that passes no such place.
                search(ring.filter(x => leads[x][held] < 0), q);
                continue;
            }
            const enters = ring.flatMap(i => [...leads[i].keys()].filter(r => r !== q && stays(i, r) && !isIn(i, r) && isIn(leads[i][r], r)).map(r => [i, r] as const)).sort((a, b) => a[0] - b[0]);
            for (const [i, r] of enters.length ? enters.slice(0, 24) : [[ring.reduce((a, b) => Math.min(a, b)), -1] as const]) {
                const loop: number[] = [];
                const been = [i];
                const take = (who: number) => {
                    loop.push(who);
                    been.push(leads[been[been.length - 1]][who]);
                };
                const go = (to: number) => walk(been[been.length - 1], to, inRing, leads).forEach(take);
                if (r >= 0) take(r);
                moves.forEach((from, who) => {
                    if (from === undefined || loop.includes(who)) return;
                    go(nearest(been[been.length - 1], x => stays(x, who), inRing, leads) ?? from);
                    take(who);
                });
                go(i);
                // It begins where it's reached soonest.
                const since = been.indexOf(Math.min(...been));
                out.starves = best(out.starves, { path: path(been[since]), loop: [...loop.slice(since), ...loop.slice(0, since)], who: q, passed: r >= 0 });
            }
        }
    };
    for (const q of whom ?? from.procs.keys()) search(all.filter(i => !full[i] && waits(i, q)), q);
    return out;
}

/** The fewest steps from one moment to another without leaving the ring. */
function walk(a: number, b: number, inRing: ReadonlySet<number>, leads: readonly Int32Array[]) {
    const came = new Map<number, [from: number, who: number]>([[a, [-1, -1]]]);
    nearest(a, x => x === b, inRing, leads, came);
    const out: number[] = [];
    for (let y = b; y !== a; y = came.get(y)![0]) out.push(came.get(y)![1]);
    return out.reverse();
}
/** The first moment of its kind on any way from here. */
function nearest(a: number, is: (i: number) => boolean, inRing: ReadonlySet<number>, leads: readonly Int32Array[], came = new Map<number, [from: number, who: number]>([[a, [-1, -1]]])) {
    const todo = [a];
    for (const x of todo) {
        if (is(x)) return x;
        leads[x].forEach((to, who) => {
            if (to < 0 || !inRing.has(to) || came.has(to)) return;
            came.set(to, [x, who]);
            todo.push(to);
        });
    }
    return undefined;
}

/** The parts of a map from any place of which one can get to any other and back: Tarjan's, without calling itself. */
function rings(of: readonly number[], leads: readonly Int32Array[]) {
    const here = new Set(of);
    const index = new Map<number, number>();
    const low = new Map<number, number>();
    const on = new Set<number>();
    const stack: number[] = [];
    const out: number[][] = [];
    for (const root of of) {
        if (index.has(root)) continue;
        const calls: { i: number; next: number }[] = [{ i: root, next: 0 }];
        while (calls.length) {
            const c = calls[calls.length - 1];
            const { i } = c;
            if (!c.next) {
                index.set(i, index.size);
                low.set(i, index.get(i)!);
                stack.push(i);
                on.add(i);
            }
            let deeper = false;
            while (c.next < leads[i].length) {
                const to = leads[i][c.next++];
                if (to < 0 || !here.has(to)) continue;
                if (!index.has(to)) {
                    calls.push({ i: to, next: 0 });
                    deeper = true;
                    break;
                }
                if (on.has(to)) low.set(i, Math.min(low.get(i)!, index.get(to)!));
            }
            if (deeper) continue;
            calls.pop();
            if (calls.length) {
                const up = calls[calls.length - 1].i;
                low.set(up, Math.min(low.get(up)!, low.get(i)!));
            }
            if (low.get(i) !== index.get(i)) continue;
            const ring: number[] = [];
            for (let x = stack.pop()!; ; x = stack.pop()!) {
                on.delete(x);
                ring.push(x);
                if (x === i) break;
            }
            if (ring.length > 1 || [...leads[i]].includes(i)) out.push(ring);
        }
    }
    return out;
}
