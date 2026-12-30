/* Seven real-time tasks and one CPU. A task has to be over by its deadline,
   one that's started runs to its end, and one that can't make it any more is
   missed there and then. Times in ms. */

export interface Task {
    name: string;
    hard: boolean;
    at: number;
    need: number;
    /** It has to be over by then. */
    by: number;
    /** What comes of missing it. */
    harm: string;
}
/** Whom to run next, or nobody till another comes. */
export type Move = number | 'wait';
export interface Run {
    i: number;
    from: number;
    to: number;
}
export interface Play {
    runs: Run[];
    /** When the next choice is, or the end. */
    t: number;
    /** Who can still make it if they start then. */
    ready: number[];
    /** When the next one comes. */
    next?: number;
    over: boolean;
}

/** The last moment to start it. */
export const latest = (x: Task) => x.by - x.need;

export function play(all: readonly Task[], moves: readonly Move[]): Play {
    const runs: Run[] = [];
    let t = 0;
    const next = () => {
        const later = all.filter(x => x.at > t).map(x => x.at);
        return later.length ? Math.min(...later) : undefined;
    };
    const ready = () => all.map((_, i) => i).filter(i => all[i].at <= t && t <= latest(all[i]) && !runs.some(r => r.i === i));
    const settle = () => {
        for (let n = next(); n !== undefined && !ready().length; n = next()) t = n;
    };
    settle();
    for (const m of moves) {
        if (m === 'wait') t = next() ?? t;
        else {
            runs.push({ i: m, from: t, to: t + all[m].need });
            t += all[m].need;
        }
        settle();
    }
    return { runs, t, ready: ready(), next: next(), over: !ready().length };
}

/** Everyone who had missed by `now`, in the order they did. */
export const missed = (all: readonly Task[], runs: readonly Run[], now: number) =>
    all
        .map((_, i) => i)
        .filter(i => now > latest(all[i]) && !runs.some(r => r.i === i))
        .sort((a, b) => latest(all[a]) - latest(all[b]));

/** The moves of a scheduler that always takes the one `rank` puts lowest. */
export function follow(all: readonly Task[], rank: (x: Task) => number): Move[] {
    const moves: Move[] = [];
    for (let p = play(all, moves); !p.over; p = play(all, moves)) moves.push(p.ready.reduce((a, b) => (rank(all[b]) < rank(all[a]) ? b : a)));
    return moves;
}
export const fcfs = (all: readonly Task[]) => follow(all, x => x.at);

/** How many hard and how many soft ones were missed in the end. */
export function toll(all: readonly Task[], moves: readonly Move[]): [hard: number, soft: number] {
    const out = missed(all, play(all, moves).runs, Infinity);
    return [out.filter(i => all[i].hard).length, out.filter(i => !all[i].hard).length];
}

/** Worked out by a search, and held to in the check: there's no saving all of
 *  them, and neither first come first served nor the hard ones first loses the
 *  least. */
export const TASKS: readonly Task[] = [
    { name: '读炉温', hard: true, at: 0, need: 15, by: 35, harm: '系统未能按时读取炉温，炉内温度过高。' },
    { name: '读炉温', hard: true, at: 50, need: 15, by: 85, harm: '系统未能按时读取炉温，炉内温度过高。' },
    { name: '急停', hard: true, at: 15, need: 15, by: 60, harm: '急停命令执行过迟，机械臂发生了碰撞。' },
    { name: '关阀门', hard: true, at: 80, need: 20, by: 120, harm: '阀门关闭过迟，压力超过了安全上限。' },
    { name: '画一帧', hard: false, at: 60, need: 15, by: 105, harm: '画面出现了一次停顿。' },
    { name: '查余票', hard: false, at: 0, need: 35, by: 80, harm: '系统没有及时查出余票，用户需要重新查询。' },
    { name: '提示音', hard: false, at: 40, need: 10, by: 90, harm: '系统没有播放提示音。' },
];
export const END = Math.max(...TASKS.map(x => x.by));
