/* Nine tasks in a list. A CPU that is free takes the first task in the list
   whose predecessors are all done, and keeps it to its end. The same list
   goes to each number of CPUs, and it isn't always the larger number that is
   done first. */

export type Arrow = readonly [from: number, to: number];
export interface Level {
    need: readonly number[];
    arrows: readonly Arrow[];
    /** How many CPUs, once for each time the list is worked through. */
    cpus: readonly number[];
    /** What the end is measured against, in ms. */
    aim: number;
    /** What the time axis reaches to: nothing takes longer. */
    axis: number;
    learnt: string;
    hints: readonly string[];
}
const NEED = [2, 4, 4, 4, 4, 3, 9, 2, 2];
const ARROWS: readonly Arrow[] = [[0, 1], [0, 2], [0, 3], [0, 4], [5, 6]];
export const LEVELS: readonly Level[] = [
    {
        need: [2, 5, 3, 4, 1, 3, 3, 3, 1],
        arrows: [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4], [3, 5], [3, 6], [4, 7], [5, 7], [6, 8], [7, 8]],
        cpus: [2],
        aim: 14,
        axis: 17,
        learnt: '后续路径最长的任务应当优先执行。A 和 I 只能单独执行，其余时间没有处理机空闲，因此 14 ms 已是最短。',
        hints: ['任务 A 完成以后，B、C、D 同时就绪，而空闲的处理机只有两台。', '每项任务之后都有通向 I 的路径，这些路径的用时各不相同。', '一项任务的后续路径越长，它的推迟就越可能延长总时间。'],
    },
    {
        need: NEED,
        arrows: ARROWS,
        cpus: [3, 4],
        aim: 12,
        axis: 18,
        learnt: '第四台处理机使 A 提前完成，B、C、D、E 随之提前就绪，占用了全部处理机，用时最长的 G 反而推迟开始。',
        hints: ['任务 G 需要 9 ms，它开始的时刻几乎决定了总时间。', '三台处理机必须使 G 及时开始，四台处理机则必须使 G 等待。', '第四台处理机能够提前执行一项任务，这项任务的后继也随之提前就绪。'],
    },
    {
        need: NEED,
        arrows: ARROWS,
        cpus: [3, 4],
        aim: 12,
        axis: 22,
        learnt: '处理机一有空闲就分配任务，未必最快。A 推迟以后，F 和 G 总能及时获得处理机，最坏的情形也只需 12 ms。',
        hints: ['F 和 G 依次执行就需要 12 ms，因此这两项任务都不能等待处理机。', 'B、C、D、E 能够占用全部处理机，它们何时就绪取决于 A。', '推迟一项任务能够保护另一项任务；推迟过久，它的后继又会延误。'],
    },
];
export const ALL = LEVELS[0].need.map((_, i) => i);
export const NAMES = 'ABCDEFGHI';
export const START = NAMES;

export type Order = readonly number[];
export const pack = (o: Order) => o.map(i => NAMES[i]).join('');
export const unpack = (text: string): Order => ([...text].sort().join('') === NAMES ? text : START).split('').map(c => NAMES.indexOf(c));
/** Taken out of the list and put back as the `to`th. */
export function moved(o: Order, task: number, to: number): Order {
    const rest = o.filter(i => i !== task);
    return [...rest.slice(0, to), task, ...rest.slice(to)];
}
/** The one arrow the reader may add, as it's kept: 'AB'. */
export function arrowOf(l: Level, text: string): Arrow | undefined {
    const [a, b] = [...text].map(c => NAMES.indexOf(c));
    return text.length === 2 && a >= 0 && b >= 0 && fits(l, a, b) ? [a, b] : undefined;
}
export const fits = (l: Level, from: number, to: number) => from !== to && !l.arrows.some(([a, b]) => a === from && b === to);

export const before = (arrows: readonly Arrow[]) => ALL.map(i => arrows.filter(a => a[1] === i).map(a => a[0]));

export interface Turn {
    task: number;
    cpu: number;
    from: number;
    to: number;
}
export interface Run {
    cpus: number;
    turns: readonly Turn[];
    end: number;
}
export function work(need: readonly number[], arrows: readonly Arrow[], order: Order, cpus: number): Run {
    const waits = before(arrows);
    const turns: Turn[] = [];
    const free: number[] = Array(cpus).fill(0);
    const left = [...order];
    const done = (i: number, t: number) => turns.some(x => x.task === i && x.to <= t);
    for (let t = 0; left.length; ) {
        const cpu = free.findIndex(x => x <= t);
        const next = cpu < 0 ? -1 : left.findIndex(i => waits[i].every(b => done(b, t)));
        if (next >= 0) {
            const [task] = left.splice(next, 1);
            free[cpu] = t + need[task];
            turns.push({ task, cpu, from: t, to: free[cpu] });
            continue;
        }
        const later = free.filter(x => x > t);
        // Nobody is at work, and nobody can begin: they wait for one another.
        if (!later.length) break;
        t = Math.min(...later);
    }
    return { cpus, turns, end: Math.max(0, ...turns.map(x => x.to)) };
}

/** The list with which it takes longest. Whatever CPUs that are never kept
 *  idle can do is done by some list, so it's looked for among what can be
 *  done and not among the 362880 lists. */
export function slowest(need: readonly number[], arrows: readonly Arrow[], cpus: number): { end: number; order: Order } {
    const waits = before(arrows);
    const known = new Map<string, { end: number; order: Order }>();
    /** From here on; `on` has who is at work and for how long still. */
    const go = (done: number, begun: number, on: readonly Arrow[]): { end: number; order: Order } => {
        const key = `${done} ${on.map(x => x.join(':')).sort().join()}`;
        const was = known.get(key);
        if (was) return was;
        const can = on.length < cpus ? ALL.filter(i => !((begun >> i) & 1) && waits[i].every(b => (done >> b) & 1)) : [];
        let worst: { end: number; order: Order } = { end: -1, order: [] };
        for (const i of can) {
            const r = go(done, begun | (1 << i), [...on, [i, need[i]]]);
            if (r.end > worst.end) worst = { end: r.end, order: [i, ...r.order] };
        }
        if (!can.length) {
            if (!on.length) worst = { end: 0, order: ALL.filter(i => !((begun >> i) & 1)) };
            else {
                const step = Math.min(...on.map(x => x[1]));
                const r = go(on.reduce((d, [i, ms]) => (ms === step ? d | (1 << i) : d), done), begun, on.flatMap(([i, ms]): Arrow[] => (ms === step ? [] : [[i, ms - step]])));
                worst = { end: r.end + step, order: r.order };
            }
        }
        known.set(key, worst);
        return worst;
    };
    return go(0, 0, []);
}

/** The way through the arrows that takes longest, and how long. */
export function longest(need: readonly number[], arrows: readonly Arrow[]): { ms: number; way: number[] } {
    const waits = before(arrows);
    const to = (i: number): { ms: number; way: number[] } => {
        const r = waits[i].map(to).reduce((a, b) => (b.ms > a.ms ? b : a), { ms: 0, way: [] });
        return { ms: r.ms + need[i], way: [...r.way, i] };
    };
    return ALL.map(to).reduce((a, b) => (b.ms > a.ms ? b : a));
}
/** Tasks that wait for one another in a ring, in the order of the arrows. */
export function ring(arrows: readonly Arrow[]): number[] {
    const go = (way: readonly number[]): number[] => {
        for (const [a, b] of arrows) {
            if (a !== way[way.length - 1]) continue;
            if (b === way[0]) return [...way];
            const r = way.includes(b) ? [] : go([...way, b]);
            if (r.length) return r;
        }
        return [];
    };
    return ALL.map(i => go([i])).find(r => r.length) ?? [];
}

export interface Late {
    task: number;
    ready: number;
    from: number;
    /** Who had all the CPUs meanwhile. */
    by: number[];
}
/** Back from the end, along what each had to wait for: where the longest wait for a CPU was. */
export function late(run: Run, arrows: readonly Arrow[]): Late | undefined {
    const waits = before(arrows);
    const of = (i: number) => run.turns.find(t => t.task === i)!;
    let found: Late | undefined;
    for (let t: Turn | undefined = run.turns.find(x => x.to === run.end); t; ) {
        const ready = Math.max(0, ...waits[t.task].map(b => of(b).to));
        const { task, from } = t;
        if (from - ready > (found ? found.from - found.ready : 0)) found = { task, ready, from, by: run.turns.filter(x => x.task !== task && x.from < from && x.to > ready).map(x => x.task).sort((a, b) => a - b) };
        t = ready === from ? run.turns.find(x => waits[task].includes(x.task) && x.to === from) : run.turns.find(x => x.to === from && x.from < from);
    }
    return found;
}

export interface Outcome {
    order: Order;
    runs: Run[];
    /** Who began late, in each run that took too long. */
    late: (number | undefined)[];
    end: number;
    won: boolean;
    says: string;
}
const names = (who: readonly number[]) => who.map(i => NAMES[i]).join('、');
const why = (l: Late) => `${NAMES[l.task]} 在 ${l.ready} ms 就绪，处理机先执行 ${names(l.by)}；${NAMES[l.task]} 到 ${l.from} ms 才开始。`;

export function judge(level: number, kept: Order, arrow?: Arrow): Outcome {
    const l = LEVELS[level];
    const arrows = arrow ? [...l.arrows, arrow] : l.arrows;
    const loop = ring(arrows);
    let order = kept;
    if (level === 2) {
        const all = l.cpus.map(n => slowest(l.need, arrows, n));
        order = all.reduce((a, b) => (b.end > a.end ? b : a)).order;
    }
    const runs = l.cpus.map(n => work(l.need, arrows, order, n));
    const end = Math.max(...runs.map(r => r.end));
    const lates = loop.length ? [] : runs.map(r => late(r, arrows));
    const [a, b] = runs.map(r => r.end);
    const won = !loop.length && (level === 1 ? a === l.aim && b > a : end <= l.aim);
    const says = () => {
        if (won) return l.learnt;
        if (loop.length) return `任务 ${names(loop)} 互相等待，其中任何一项都不能开始，它们的后继也永远不能执行。`;
        const at = runs.findIndex(r => r.end === end);
        if (level === 0) return `总时间为 ${end} ms。${why(lates[0]!)}`;
        if (level === 1) {
            if (a > b) return `第四台处理机使总时间由 ${a} ms 缩短为 ${b} ms。三台处理机执行时，任务 ${NAMES[lates[0]!.task]} 等待了 ${lates[0]!.from - lates[0]!.ready} ms 才开始。`;
            const g = runs[0].turns.find(t => t.task === 6)!.from;
            return a === l.aim ? `两次执行都需要 ${a} ms。任务 G 都在 ${g} ms 及时开始，第四台处理机没有推迟它。` : `两次执行都需要 ${a} ms。处理机无论有三台还是四台，任务 G 都到 ${g} ms 才开始。`;
        }
        const path = longest(l.need, arrows);
        if (path.ms > l.aim) return `任务 ${names(path.way)} 必须依次执行，这条路径本身就需要 ${path.ms} ms，任何次序都不能使它缩短。`;
        return `最慢的次序需 ${end} ms。${why(lates[at]!)}`;
    };
    return { order, runs, late: runs.map((r, i) => (r.end > l.aim ? lates[i]?.task : undefined)), end, won, says: says() };
}
