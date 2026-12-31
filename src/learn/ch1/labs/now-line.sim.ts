/* Four programs, all there from the start, take turns on a machine nobody
   sees into: how many CPUs it has, how long a time slice is and what going
   from one program to another costs are to be told from nothing but when each
   program was done. The box keeps to no machine beforehand. It gives the times
   that leave the most machines open, so that no guess is ever lucky. */

export interface Machine {
    cpus: number;
    slice: number;
    cost: number;
}
export type Part = keyof Machine;
export type Work = readonly number[];

export interface Turn {
    who: number;
    cpu: number;
    /** When the CPU began to turn to it; it computes from `from` on. */
    since: number;
    from: number;
    to: number;
}
export interface Ran {
    turns: Turn[];
    /** When each was done, 0 for one that never was there. */
    done: number[];
    end: number;
}

export const NAMES = ['A', 'B', 'C', 'D'] as const;

/** One queue for all the CPUs, round robin. A CPU that stays with its program has nothing to pay. */
export function go(work: Work, { cpus, slice, cost }: Machine): Ran {
    const left = [...work];
    const done = work.map(() => 0);
    const turns: Turn[] = [];
    const queue = work.flatMap((ms, i) => (ms ? [i] : []));
    const cpu: { on?: number; last?: number; until: number }[] = Array.from({ length: cpus }, () => ({ until: 0 }));
    for (let t = 0; ; ) {
        // All whose slices end now are back in the queue before any CPU looks for the next.
        for (const c of cpu) {
            if (c.on === undefined || c.until !== t) continue;
            if (left[c.on]) queue.push(c.on);
            else done[c.on] = t;
            c.last = c.on;
            c.on = undefined;
        }
        cpu.forEach((c, n) => {
            if (c.on !== undefined || !queue.length) return;
            const who = queue.shift()!;
            const ms = Math.min(slice, left[who]);
            const from = t + (c.last === undefined || c.last === who ? 0 : cost);
            left[who] -= ms;
            c.on = who;
            c.until = from + ms;
            turns.push({ who, cpu: n, since: t, from, to: c.until });
        });
        const busy = cpu.filter(c => c.on !== undefined);
        if (!busy.length) return { turns, done, end: t };
        t = Math.min(...busy.map(c => c.until));
    }
}

const upTo = (n: number, from = 1) => Array.from({ length: n + 1 - from }, (_, i) => from + i);
const every = (cpus: readonly number[], slices: readonly number[], costs: readonly number[]): Machine[] => cpus.flatMap(c => slices.flatMap(s => costs.map(cost => ({ cpus: c, slice: s, cost }))));

export interface Level {
    /** What the machine may be; what's the same in all of them is known. */
    machines: readonly Machine[];
    /** An open machine, for the reader's own to be mistaken for. */
    rival?: Machine;
    /** The most that all the programs together may compute. */
    budget?: number;
    /** What each program's length may be. */
    least: number;
    start: string;
    first: Machine;
    learnt: string;
    hints: readonly string[];
}
export const MOST = 20;
export const LEVELS: readonly Level[] = [
    {
        machines: every([1, 2, 3], [5], [0, 1, 2]),
        least: 0,
        start: '20,0,0,0',
        first: { cpus: 1, slice: 5, cost: 0 },
        learnt: '旁观者只看见各道程序都在推进，分不清并发与并行。程序多于 CPU 时，它们必须轮流执行，机器的构造才显露出来。',
        hints: ['一道程序单独执行时，它的完成时刻只取决于自身的长度。', '两道程序在两个 CPU 上各占其一，在三个 CPU 上也是如此。', 'CPU 只有转向另一道程序，才会付出切换的开销。'],
    },
    {
        machines: every([1, 2, 3], upTo(10), [0, 1, 2]),
        least: 0,
        start: '20,0,0,0',
        first: { cpus: 1, slice: 5, cost: 0 },
        learnt: '各道程序看似同时推进，实际上 CPU 按时间片轮流执行它们。一道程序等待其他程序的时间，由一个个时间片累积而成。',
        hints: ['程序如果短于时间片，它一次便执行完毕，时间片的长短对它没有影响。', '排在后面的程序必须等待，前面的每道程序至多占用一个时间片。', '一道极短的程序几乎只在等待，它的完成时刻便是一次测量。'],
    },
    {
        machines: every([1, 2, 3], upTo(10), [0, 1, 2]),
        budget: 31,
        least: 0,
        start: '20,0,0,0',
        first: { cpus: 1, slice: 5, cost: 0 },
        learnt: '程序的长度达到最长的时间片，才能显出时间片的界限。时间片决定切换的次数，次数又决定开销的总和，二者因此能够分开。',
        hints: ['用于测量的程序只须排队等待，它自身的计算可以缩到最短。', '时间片可能长达 10 ms，短于 10 ms 的程序无法显出它的界限。', '机器如果有三个 CPU，三道程序便同时开始执行，第四道程序仍须等待。'],
    },
    {
        machines: every([2], upTo(10), [2]),
        rival: { cpus: 1, slice: 2, cost: 0 },
        least: 10,
        start: '20,20,20,20',
        first: { cpus: 2, slice: 10, cost: 2 },
        learnt: '两个 CPU 各有一半时间用于切换，合计只相当于一个 CPU。时间片过短，并行增加的能力便全部消耗在切换之中。',
        hints: ['每次切换需要 2 ms，时间片的长短决定了 CPU 有多少时间用于计算。', '两个 CPU 如果各有一半时间用于计算，它们合计便相当于一个 CPU。', '程序最后一次执行可能不足一个时间片，此后的轮流次序也随之提前。'],
    },
];

export const total = (work: Work) => work.reduce((a, b) => a + b, 0);
export const read = (text: string, l: Level): number[] => {
    const typed = text.split(',');
    return NAMES.map((_, i) => Math.min(MOST, Math.max(l.least, Math.round(Number(typed[i])) || 0)));
};
export const write = ({ cpus, slice, cost }: Machine) => [cpus, slice, cost].join();
/** What the reader took the machine to be, as it was written down. */
export const mean = (text: string, l: Level): Machine => l.machines.find(m => write(m) === text) ?? l.first;
/** What there is to choose from: a single value is known beforehand. */
export const choices = (l: Level, part: Part) => [...new Set(l.machines.map(m => m[part]))];

/** Machines that nothing tells apart after this experiment stand together. */
export function kinds(l: Level, work: Work): Machine[][] {
    const by = new Map<string, Machine[]>();
    for (const m of l.machines) {
        const key = go(work, m).done.join();
        by.set(key, [...(by.get(key) ?? []), m]);
    }
    return [...by.values()];
}
/** What the box answers with; `nth` only makes one box differ from the next. */
export function box(l: Level, work: Work, nth: number): Machine[] {
    if (l.rival) return [l.rival];
    const all = kinds(l, work);
    const most = Math.max(...all.map(k => k.length));
    const open = all.filter(k => k.length === most);
    return open[(total(work.map((ms, i) => ms * (i * 7 + 3))) + nth * 37) % open.length];
}

export interface Verdict {
    won: boolean;
    says: string;
    /** What is found in the box once it's open; it stays shut when the times themselves speak against the reader. */
    inside?: Machine;
}

const unlike = (a: Machine, b: Machine) => (a.cpus === b.cpus ? 0 : 100) + Math.abs(a.slice - b.slice) + Math.abs(a.cost - b.cost) * 3;

export function judge(l: Level, work: Work, fits: readonly Machine[], guess: Machine): Verdict {
    const seen = go(work, fits[0]).done;
    const mine = go(work, guess).done;
    const off = seen.findIndex((t, i) => t !== mine[i]);
    if (l.rival) {
        if (off < 0) return { won: true, says: l.learnt };
        return { won: false, says: `程序 ${NAMES[off]} 在甲机上于 ${seen[off]} ms 完成，在乙机上于 ${mine[off]} ms 完成。旁观者由此分辨出两台机器。` };
    }
    if (off >= 0) return { won: false, says: `按照读者的推断，程序 ${NAMES[off]} 应当在 ${mine[off]} ms 完成，而机器在 ${seen[off]} ms 完成了它。` };
    const others = fits.filter(m => unlike(m, guess) > 0);
    if (others.length) {
        const other = others.reduce((a, b) => (unlike(b, guess) > unlike(a, guess) ? b : a));
        return { won: false, says: why(work, guess, other), inside: other };
    }
    const over = total(work) - (l.budget ?? Infinity);
    if (over > 0) return { won: false, says: `读者的推断正确，机器只有这一种可能。然而四道程序合计执行了 ${total(work)} ms，超出限度 ${over} ms。`, inside: guess };
    return { won: true, says: l.learnt, inside: guess };
}

/** Two machines that gave the very same times: how the other differs, that the experiment can't tell them apart, and why. */
function why(work: Work, a: Machine, b: Machine): string {
    const there = work.filter(ms => ms > 0);
    // Two of them are enough to say; all three stand over the open box.
    const what = [a.cpus !== b.cpus && `${b.cpus} 个 CPU`, a.slice !== b.slice && `时间片 ${b.slice} ms`, a.cost !== b.cost && `开销 ${b.cost} ms`].filter(Boolean).slice(0, 2);
    const reason =
        there.length === 1
            ? '唯一的程序不必轮流执行。'
            : there.length <= Math.min(a.cpus, b.cpus)
              ? '程序各占一个 CPU，不必轮流。'
              : Math.max(...there) <= Math.min(a.slice, b.slice)
                ? '每道程序都在一个时间片之内完成。'
                : '程序在两台机器上等待的时间相等。';
    return `另一台机器（${what.join('，')}）的完成时刻相同，实验不能区分两者。${reason}`;
}

/** The axis goes in four equal parts of whole tens. */
export const axis = (end: number) => [40, 80, 120, 160, 200].find(t => end <= t) ?? 240;
