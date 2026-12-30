/* Things to do, and arrows from each to whatever has to wait for it. Whoever
   has everything before it done starts at once; a piece takes one step. */

export type Edge = readonly [from: string, to: string];
export interface Plan {
    tasks: readonly string[];
    /** Who really has to wait for whom, without anything that follows from the rest. */
    need: readonly Edge[];
}

export const STATEMENTS: Plan = {
    tasks: ['S1', 'S2', 'S3', 'S4'],
    need: [
        ['S1', 'S3'],
        ['S2', 'S3'],
        ['S3', 'S4'],
    ],
};

/** Three jobs through three machines: along a job, and along a machine. */
export const STAGES = ['输入', '计算', '打印'];
export const JOBS = [1, 2, 3];
export const PIPELINE: Plan = {
    tasks: STAGES.flatMap(s => JOBS.map(j => `${s} ${j}`)),
    need: [...JOBS.flatMap(j => [0, 1].map((s): Edge => [`${STAGES[s]} ${j}`, `${STAGES[s + 1]} ${j}`])), ...STAGES.flatMap(s => [1, 2].map((j): Edge => [`${s} ${j}`, `${s} ${j + 1}`]))],
};

export const same = (a: Edge, b: Edge) => a[0] === b[0] && a[1] === b[1];

/** The arrows followed from one to the other, both ends included. */
export function path(edges: readonly Edge[], from: string, to: string): string[] | undefined {
    const ways = [[from]];
    const seen = new Set([from]);
    for (const way of ways) {
        for (const [a, b] of edges) {
            if (a !== way[way.length - 1]) continue;
            if (b === to) return [...way, b];
            if (!seen.has(b)) {
                seen.add(b);
                ways.push([...way, b]);
            }
        }
    }
    return undefined;
}

/** Some that wait for one another, in a ring, the first named again at the end. */
export function ring(plan: Plan, edges: readonly Edge[]): string[] | undefined {
    const all = plan.tasks.flatMap(t => {
        const p = path(edges, t, t);
        return p ? [p] : [];
    });
    return all.sort((a, b) => a.length - b.length)[0];
}

type Times = Record<string, number>;
function times(plan: Plan, edges: readonly Edge[], slow?: { task: string; steps: number }) {
    const start: Times = {};
    const end: Times = {};
    for (let moved = true; moved; ) {
        moved = false;
        for (const t of plan.tasks) {
            const before = edges.filter(e => e[1] === t).map(e => e[0]);
            if (t in start || !before.every(b => b in end)) continue;
            start[t] = Math.max(0, ...before.map(b => end[b]));
            end[t] = start[t] + (slow?.task === t ? slow.steps : 1);
            moved = true;
        }
    }
    return { start, end };
}

export interface Run {
    start: Times;
    end: Times;
    /** The step at which it comes to a stop, for better or worse. */
    stop: number;
    ring?: string[];
    /** The second began while the first, which it needs, was still at it. */
    early?: Edge;
    /** Arrows that say what others say already. */
    spare: Edge[];
    /** Arrows that make somebody wait for nothing. */
    idle: Edge[];
    /** Every arrow needed, and none besides. */
    exact: boolean;
}

/** An arrow left out can go unnoticed when everyone happens to be quick
 *  enough. Not here: whoever isn't waited for turns out to be slow. */
export function run(plan: Plan, edges: readonly Edge[]): Run {
    const round = ring(plan, edges);
    const usual = times(plan, edges);
    const extra = edges.filter(e => !plan.need.some(n => same(n, e)));
    const spare = extra.filter(e => path(plan.need, e[0], e[1]));
    const idle = extra.filter(e => !path(plan.need, e[0], e[1]));
    const base = { spare, idle, exact: false };
    if (round) return { ...usual, ...base, ring: round, stop: Math.max(0, ...Object.values(usual.end)) };
    const missing = plan.need.filter(e => !path(edges, e[0], e[1])).sort((a, b) => usual.start[a[1]] - usual.start[b[1]]);
    if (!missing.length) return { ...usual, ...base, exact: !extra.length, stop: Math.max(...Object.values(usual.end)) };
    const [a, b] = missing[0];
    const now = times(plan, edges, { task: a, steps: Math.max(1, usual.start[b] - usual.start[a] + 1) });
    const early = plan.need.filter(e => now.start[e[1]] < now.end[e[0]]).sort((x, y) => now.start[x[1]] - now.start[y[1]])[0];
    return { ...now, ...base, early, stop: now.start[early[1]] };
}

/** How one stands at a moment. */
export const stands = (r: Run, task: string, t: number): 'wait' | 'at it' | 'done' => (!(task in r.start) || t < r.start[task] ? 'wait' : t < r.end[task] ? 'at it' : 'done');

/** What the four statements work out, from x = 1 and y = 2. A `?` is a value nobody has worked out yet. */
export function works(task: string, done: (task: string) => boolean): { asks: string; gives: string } {
    const of = (t: string, v: number) => (done(t) ? String(v) : '?');
    return {
        S1: { asks: 'a = 1 + 2', gives: 'a = 3' },
        S2: { asks: 'b = 2 + 4', gives: 'b = 6' },
        S3: { asks: `c = ${of('S1', 3)} + ${of('S2', 6)}`, gives: 'c = 9' },
        S4: { asks: `d = ${of('S3', 9)} + ${of('S2', 6)}`, gives: 'd = 15' },
    }[task]!;
}
