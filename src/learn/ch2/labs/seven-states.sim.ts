/* Processes that compute, wait for their I/O and compute again, in a memory
   too small for all of them. Time takes them from ready to running to blocked
   and back; the reader only takes one of them at a time across the line
   between memory and disk. The seven states are what the two make together. */

export type State = 'new' | 'ready' | 'run' | 'block' | 'readyS' | 'blockS' | 'end';
export const NAME: Record<State, string> = { new: '创建', ready: '活动就绪', run: '执行', block: '活动阻塞', readyS: '静止就绪', blockS: '静止阻塞', end: '终止' };
export const STATES = Object.keys(NAME) as State[];

export interface Level {
    /** Computing, I/O, computing, for each process. No computing is shorter than 2: one that began and ended within a single ms would never be seen running. */
    jobs: readonly (readonly [number, number, number])[];
    /** When it's over, done or not. */
    limit: number;
    /** What the time axis reaches to. */
    axis: number;
    learnt: string;
    hints: readonly string[];
}
const THREE: Level['jobs'] = [[2, 7, 2], [3, 2, 2], [2, 4, 2]];
export const LEVELS: readonly Level[] = [
    {
        jobs: [[2, 5, 2]],
        limit: 16,
        axis: 16,
        learnt: '挂起与激活决定进程位于内存还是外存，I/O 决定进程就绪还是阻塞。两者互不影响，因此就绪与阻塞各分为两种。',
        hints: ['系统可以在任何时刻挂起或激活一个进程，每次需要 1 ms。', '进程开始等待以后，无论它位于内存还是外存，I/O 都按时完成。', '进程在内存中开始等待，却不必在内存中等到数据。'],
    },
    {
        jobs: THREE,
        limit: 15,
        axis: 20,
        learnt: '被挂起的进程在外存中仍能等到数据。系统换出正在等待的进程，它让出的内存便可以供另一个进程执行。',
        hints: ['两个进程同时在内存中等待 I/O 时，第三个进程无法进入内存。', '进程被挂起以后，它的 I/O 仍然继续进行。', '三个进程等待的时间各不相同，等待越久的进程，越不必占用内存。'],
    },
    {
        jobs: THREE,
        limit: 14,
        axis: 20,
        learnt: '激活也需要时间。系统在数据到达之前便激活正在等待的进程，数据一到，该进程就处于活动就绪状态。',
        hints: ['创建需要 1 ms，全部计算需要 13 ms，因此 CPU 不能有 1 ms 的空闲。', '系统如果等到数据到达才激活进程，CPU 便要空等 1 ms。', '静止阻塞的进程同样可以激活，另一个等待的进程可以暂时为它让出内存。'],
    },
];
/** How many processes memory holds. */
export const ROOM = 2;
/** The fewest changes that go by all seven states. */
export const LEAST = 8;
export const P = (i: number) => `P${i + 1}`;

/** What a process was at during a millisecond. */
export type Did = 'new' | 'run' | 'io' | 'wait' | 'in' | 'off' | 'out' | 'end';
interface Proc {
    /** Being made, or the piece of its job it's at; 4 when there's none left. */
    stage: 0 | 1 | 2 | 3 | 4;
    left: number;
    inside: boolean;
}
export interface Frame {
    procs: readonly Proc[];
    /** Ready and in memory, first come, first served. */
    queue: readonly number[];
    running?: number;
    /** The states each has gone through in the last ms, from the one it was in. */
    ways: readonly (readonly State[])[];
    did: readonly Did[];
}

export function state(f: Frame, i: number): State {
    const { stage, inside } = f.procs[i];
    if (stage === 0) return 'new';
    if (stage === 4) return 'end';
    if (f.running === i) return 'run';
    if (stage === 2) return inside ? 'block' : 'blockS';
    return inside ? 'ready' : 'readyS';
}
export const inside = (f: Frame) => f.procs.filter(p => p.inside).length;
/** Whether it can cross the line now. A process that's still being made can be put on the disk at once. */
export const can = (f: Frame, i: number) => f.procs[i].stage === 0 || (f.procs[i].stage < 4 && (f.procs[i].inside || inside(f) < ROOM));
export const over = (f: Frame) => f.procs.every(p => p.stage === 4);

export const first = (l: Level): Frame => ({ procs: l.jobs.map(() => ({ stage: 0, left: 0, inside: false })), queue: [], ways: l.jobs.map(() => ['new']), did: l.jobs.map(() => 'new') });

/** One ms goes by, and `moved`, if anyone, crosses the line in it. Whoever
 *  leaves memory takes up its place to the end of that ms; whoever comes has
 *  taken one from the beginning, and isn't ready before the end. */
export function step(l: Level, f: Frame, moved?: number): Frame {
    const procs = f.procs.map(p => ({ ...p }));
    const ways: State[][] = f.procs.map((_, i) => [state(f, i)]);
    const did: Did[] = f.procs.map(p => (p.stage === 4 ? 'end' : p.stage === 0 ? 'new' : p.inside ? 'wait' : 'out'));
    const come: number[] = [];
    let queue = f.queue.filter(i => i !== moved);
    let running = f.running === moved ? undefined : f.running;
    if (running === undefined && queue.length) {
        [running, ...queue] = queue;
        ways[running].push('run');
    }
    let free = ROOM - inside(f);
    procs.forEach((p, i) => {
        if (p.stage === 0) {
            p.stage = 1;
            p.left = l.jobs[i][0];
            p.inside = i !== moved && free > 0;
            if (p.inside) {
                free--;
                come.push(i);
            }
            ways[i].push(p.inside ? 'ready' : 'readyS');
            return;
        }
        if (i === moved) {
            p.inside = !p.inside;
            ways[i].push(p.stage === 2 ? (p.inside ? 'block' : 'blockS') : p.inside ? 'ready' : 'readyS');
            if (p.stage !== 2) {
                did[i] = p.inside ? 'in' : 'off';
                if (p.inside) come.push(i);
            }
        }
        if (p.stage === 2) {
            did[i] = 'io';
            if (--p.left) return;
            p.stage = 3;
            p.left = l.jobs[i][2];
            ways[i].push(p.inside ? 'ready' : 'readyS');
            if (p.inside) come.push(i);
        } else if (i === running) {
            did[i] = 'run';
            if (--p.left) return;
            running = undefined;
            if (p.stage === 1) {
                p.stage = 2;
                p.left = l.jobs[i][1];
            } else {
                p.stage = 4;
                p.inside = false;
            }
            ways[i].push(p.stage === 2 ? 'block' : 'end');
        }
    });
    return { procs, queue: [...queue, ...come.sort((a, b) => a - b)], running, ways, did };
}

/** What the reader did in each ms: '.' let it go by, '1' had P1 cross the line. */
export type Orders = string;
export interface Run {
    /** The first as things stand at 0 ms, then one for each ms. */
    frames: readonly Frame[];
    /** What has been gone along so far, in order: 'run>block'. */
    walked: readonly string[];
    over: boolean;
    won: boolean;
    says?: string;
}
export function follow(level: number, orders: Orders): Run {
    const l = LEVELS[level];
    const frames = [first(l)];
    for (const o of orders) {
        const f = frames[frames.length - 1];
        const i = o === '.' ? undefined : Number(o) - 1;
        // Nothing the reader can do comes to this; a draft kept from before might.
        if (over(f) || frames.length > l.limit || (i !== undefined && (!f.procs[i] || !can(f, i)))) break;
        frames.push(step(l, f, i));
    }
    const last = frames[frames.length - 1];
    const walked = frames.flatMap(f => f.ways.flatMap(w => w.slice(1).map((s, i) => `${w[i]}>${s}`)));
    const done = over(last);
    const ended = done || frames.length > l.limit;
    const won = done && (level > 0 || (missed(walked).length === 0 && walked.length === LEAST));
    return { frames, walked, over: ended, won, says: !ended ? undefined : won ? l.learnt : level ? why(l, frames) : short(walked, done, l.limit) };
}

const missed = (walked: readonly string[]) => STATES.filter(s => s !== 'new' && !walked.some(w => w.endsWith(`>${s}`)));
function short(walked: readonly string[], done: boolean, limit: number): string {
    if (!done) return `时间已到 ${limit} ms，进程仍未终止。`;
    const m = missed(walked);
    return m.length ? `进程已经终止，但是它没有经过${m.map(s => `「${NAME[s]}」`).join('和')}状态。` : `进程经过了全部七种状态，但是它转换了 ${walked.length} 次。`;
}

/** The stretches in which the CPU had nothing to do. Nobody can run while all are being made. */
export function gaps(frames: readonly Frame[]): { from: number; to: number }[] {
    const out: { from: number; to: number }[] = [];
    frames.forEach((f, t) => {
        if (t < 2 || f.did.includes('run')) return;
        const g = out[out.length - 1];
        if (g?.to === t - 1) g.to = t;
        else out.push({ from: t - 1, to: t });
    });
    return out;
}
const WHAT: [(f: Frame, i: number) => boolean, string][] = [
    [(f, i) => f.did[i] === 'in', '正在调入内存'],
    [(f, i) => f.did[i] === 'off', '正在换出内存'],
    [(f, i) => f.did[i] === 'io' && f.ways[i][0] === 'block', '在内存中等待'],
    [(f, i) => f.did[i] === 'io' && f.ways[i][0] === 'blockS', '在外存中等待'],
    [(f, i) => f.did[i] === 'out', '未被激活'],
];
/** Where everyone was as the longest gap began. */
function why(l: Level, frames: readonly Frame[]): string {
    const gap = gaps(frames).reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    const f = frames[gap.from + 1];
    const parts = WHAT.map(([is, what]) => {
        const who = l.jobs.map((_, i) => i).filter(i => is(f, i));
        return who.length ? `${who.map(P).join('、')} ${what}` : '';
    });
    return `CPU 从 ${gap.from} ms 空闲到 ${gap.to} ms。起初，${parts.filter(Boolean).join('，')}。`;
}

export interface Piece {
    from: number;
    to: number;
    io: boolean;
}
/** A process's job as it has gone, and what's left of it lined up from now on. */
export function pieces(l: Level, frames: readonly Frame[], i: number): Piece[] {
    const now = frames.length - 1;
    const out: Piece[] = [];
    const add = (from: number, to: number, io: boolean) => {
        const p = out[out.length - 1];
        if (p && p.to === from && p.io === io) p.to = to;
        else if (to > from) out.push({ from, to, io });
    };
    frames.forEach((f, t) => t && (f.did[i] === 'run' || f.did[i] === 'io') && add(t - 1, t, f.did[i] === 'io'));
    const { stage, left } = frames[now].procs[i];
    let at = now;
    l.jobs[i].forEach((ms, n) => {
        if (n + 1 < stage) return;
        const more = n + 1 === stage ? left : ms;
        add(at, at + more, n === 1);
        at += more;
    });
    return out;
}
