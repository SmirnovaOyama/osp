/* User threads, the kernel threads they're wired to, and the CPUs. Threads
   on one kernel thread run in the order of their numbers, each to its end;
   when one of them reads the disk, the kernel thread is blocked, and with it
   everything behind. The kernel deals out the CPUs in turns of 2 ms and
   knows of kernel threads only. */

/** So many ms of computing; for some, so many of reading then, and of computing again. */
export type Work = readonly [run: number, read?: number, rest?: number];
const THREE: readonly Work[] = [[2, 4, 2], [3], [3]];
const SIX: readonly Work[] = [[6], [5], [2, 2, 3], [2, 6, 2], [2], [2]];
const SLICE = 2;
/** For how long an idle CPU that decides a run is shown. */
const HOLD = 4;

export interface Level {
    work: readonly Work[];
    ksts: number;
    cpus: number;
    /** What it costs to give a CPU to another kernel thread. */
    toll: number;
    /** All must be done by then; without it, no CPU may ever be idle. */
    limit?: number;
    /** As much time as there's room for: no run takes longer. */
    axis: number;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        work: THREE,
        ksts: 2,
        cpus: 1,
        toll: 0,
        axis: 12,
        learnt: '内核只看见内核支持线程。T1 读取磁盘时，只有它所在的内核支持线程阻塞，CPU 随即执行另一个。',
        hints: ['T1 读取磁盘时，与它同在一个内核支持线程上的线程都不能执行。', '一次读取只使一个内核支持线程阻塞，CPU 仍可执行另一个。'],
    },
    {
        work: SIX,
        ksts: 2,
        cpus: 1,
        toll: 0,
        axis: 28,
        learnt: '同一个内核支持线程上的线程依次执行，T3 和 T4 因此不会同时读取磁盘，另一个内核支持线程始终可以占用 CPU。',
        hints: ['T3 和 T4 如果同时读取磁盘，两个内核支持线程便同时阻塞。', '同一个内核支持线程上的两次读取有先有后，不会重叠。'],
    },
    {
        work: SIX,
        ksts: 3,
        cpus: 2,
        toll: 0,
        axis: 16,
        learnt: '一个内核支持线程不能同时占用两个 CPU。两个内核支持线程占用 CPU，第三个等待磁盘，三个因此恰好足够。',
        hints: ['一个内核支持线程在同一时刻只能占用一个 CPU。', '六个线程共计算 24 ms，每个 CPU 应当承担 12 ms。', 'T4 的读取时间最长，同一个内核支持线程上排在它之后的线程必然久等。'],
    },
    {
        work: SIX,
        ksts: 6,
        cpus: 1,
        toll: 1,
        limit: 30,
        axis: 42,
        learnt: '线程库在用户态切换线程，不必进入内核。只有读取较久的线程才值得独占一个内核支持线程，短暂的空闲比内核切换更省时间。',
        hints: ['内核支持线程越多，内核切换的次数往往也越多。', '同一个内核支持线程上的线程由线程库切换，内核并不参与。', '一次读取引起的空闲，有时短于几次切换所用的时间。'],
    },
];

/** Which kernel thread each user thread is on, a digit for each; 0 for none. */
export const START = ['111', '000000'];
export const readPlan = (text: string, l: Level) =>
    l.work.map((_, i) => {
        const n = Number(text[i] ?? 0);
        return n > 0 && n <= l.ksts ? n - 1 : undefined;
    });

export type Doing = 'none' | 'ready' | 'runs' | 'reads' | 'done';
export interface Bar {
    from: number;
    to: number;
    /** The user thread; without one, the CPU is idle, or the kernel at work. */
    who?: number;
    kind: 'runs' | 'idle' | 'toll';
}
/** What went on in the ms that has just passed. */
export interface Frame {
    ksts: readonly { doing: Doing; who?: number }[];
    /** How many ms of its work each user thread has behind it. */
    past: readonly number[];
    idle: boolean;
}
export interface Run {
    frames: Frame[];
    cpus: Bar[][];
    /** When each user thread was reading the disk. */
    reads: Bar[][];
    /** Times the kernel changed from one to another, and ms without anything to do, of all CPUs. */
    turns: number;
    idle: number;
    won: boolean;
    says: string;
}

const list = (who: readonly number[]) => who.map(i => `T${i + 1}`).join('、');
const sum = (w: Work) => w[0] + (w[1] ?? 0) + (w[2] ?? 0);

export function run(level: number, plan: readonly (number | undefined)[]): Run {
    const l = LEVELS[level];
    const past = l.work.map(() => 0);
    const loose = plan.flatMap((k, i) => (k === undefined ? [i] : []));
    /** The threads on each that aren't done yet, the first of them being the one that runs. */
    const on = Array.from({ length: l.ksts }, (_, k) => plan.flatMap((x, i) => (x === k ? [i] : [])));
    const reads = (k: number) => {
        const [i] = on[k];
        if (i === undefined) return false;
        const [first, read = 0] = l.work[i];
        return past[i] >= first && past[i] < first + read;
    };
    const queue = on.flatMap((g, k) => (g.length ? [k] : [])).sort((a, b) => on[a][0] - on[b][0]);
    const cpus = Array.from({ length: l.cpus }, () => ({ k: undefined as number | undefined, last: undefined as number | undefined, used: 0, toll: 0 }));
    const bars: Bar[][] = cpus.map(() => []);
    const disk: Bar[][] = l.work.map(() => []);
    const draw = (row: Bar[], t: number, kind: Bar['kind'], who?: number) => {
        const b = row[row.length - 1];
        if (b && b.to === t && b.kind === kind && b.who === who && kind !== 'toll') b.to = t + 1;
        else row.push({ from: t, to: t + 1, kind, who });
    };
    const used = on.map(g => g.length > 0);
    const frames: Frame[] = [{ ksts: used.map(u => ({ doing: u ? 'ready' : 'none' })), past: past.slice(), idle: false }];
    let [turns, idle] = [0, 0];
    let says: string | undefined;
    let held = 0;

    /** What keeps a CPU idle. */
    const why = (t: number): string => {
        const at = `第 ${t} ms，`;
        const stuck = on.flatMap((g, k) => (reads(k) ? [{ k, who: g[0], behind: g.slice(1) }] : [])).sort((a, b) => a.who - b.who);
        const busy = cpus.flatMap(c => (c.k === undefined ? [] : [{ k: c.k, who: on[c.k][0], behind: on[c.k].slice(1) }]));
        const waits = busy.find(b => b.behind.length);
        if (waits) return `${at}${stuck.length ? `${list(stuck.map(s => s.who))} 正在读取磁盘，` : ''}K${waits.k + 1} 上的 ${list([waits.who, ...waits.behind])} 只能依次执行，另一个 CPU 空闲。`;
        const behind = stuck.flatMap(s => s.behind).sort((a, b) => a - b);
        if (behind.length) return `${at}${list(stuck.map(s => s.who))} 正在读取磁盘，${stuck.map(s => `K${s.k + 1}`).join('、')} 阻塞。${list(behind)} 已经就绪，内核却看不见${behind.length > 1 ? '它们' : '它'}，CPU 空闲。`;
        if (loose.length) return `${list(loose)} 没有接到内核支持线程，内核看不见${loose.length > 1 ? '它们' : '它'}，CPU 空闲。`;
        const last = list(busy.map(b => b.who));
        if (stuck.length) return at + (last ? `只有 ${last} 可以执行，${list(stuck.map(s => s.who))} 正在读取磁盘，另一个 CPU 空闲。` : `其余线程都已完成，CPU 只能等待 ${list(stuck.map(s => s.who))} 读完磁盘。`);
        return `${at}只剩 ${last} 仍在执行，另一个 CPU 没有可以执行的线程。`;
    };

    for (let t = 0; ; t++) {
        const live = on.some(g => g.length);
        if (!live && !loose.length) break;
        for (const c of cpus)
            if (c.k !== undefined && !c.toll && c.used >= SLICE && queue.length) {
                queue.push(c.k);
                c.k = undefined;
            }
        for (const c of cpus)
            if (c.k === undefined && queue.length) {
                c.k = queue.shift()!;
                c.used = 0;
                if (l.toll && c.last !== undefined && c.last !== c.k) {
                    c.toll = l.toll;
                    turns++;
                }
                c.last = c.k;
            }
        const none = cpus.some(c => c.k === undefined);
        if (none && (l.limit === undefined || !live)) says ??= why(t);
        if (says && (!none || held++ === HOLD)) break;

        const doing = on.map((g, k): Frame['ksts'][number] => (!used[k] ? { doing: 'none' } : !g.length ? { doing: 'done' } : { doing: reads(k) ? 'reads' : 'ready', who: g[0] }));
        const back: number[] = [];
        on.forEach((g, k) => {
            if (!reads(k)) return;
            draw(disk[g[0]], t, 'runs', g[0]);
            past[g[0]]++;
            if (!reads(k)) back.push(k);
        });
        cpus.forEach((c, n) => {
            if (c.k === undefined) {
                idle++;
                return draw(bars[n], t, 'idle');
            }
            if (c.toll) {
                c.toll--;
                return draw(bars[n], t, 'toll');
            }
            const i = on[c.k][0];
            doing[c.k] = { doing: 'runs', who: i };
            draw(bars[n], t, 'runs', i);
            past[i]++;
            c.used++;
            if (past[i] === sum(l.work[i])) on[c.k].shift();
            if (!on[c.k].length || reads(c.k)) c.k = undefined;
        });
        queue.push(...back.sort((a, b) => on[a][0] - on[b][0]));
        frames.push({ ksts: doing, past: past.slice(), idle: none });
    }
    const end = frames.length - 1;
    if (!on.some(g => g.length)) frames[end].ksts = used.map(u => ({ doing: u ? 'done' : 'none' }));
    if (!says && l.limit !== undefined && end > l.limit) says = `六个线程在 ${end} ms 时才全部完成：计算占用 ${end - turns * l.toll - idle} ms，内核切换占用 ${turns * l.toll} ms，CPU 空闲 ${idle} ms。`;
    return { frames, cpus: bars, reads: disk, turns, idle, won: !says, says: says ?? l.learnt };
}
