/* Three real-time tasks on one CPU, and a scheduler that gets better from one
   level to the next. All the reader settles is when each task arrives, and
   what they're after is to have it done too late all the same. Times in ms. */

export interface Task {
    name: string;
    hard: boolean;
    need: number;
    /** It has to be done this long after it came. */
    limit: number;
}
/** Of those that rank the same, the upper one goes first. */
export const TASKS: readonly Task[] = [
    { name: '急停', hard: true, need: 10, limit: 20 },
    { name: '测温', hard: true, need: 20, limit: 45 },
    { name: '画面', hard: false, need: 30, limit: 50 },
];
export const [STOP, HEAT, DRAW] = [0, 1, 2];
export const STEP = 5;
/** The last moment a task can come, and what the time axis reaches to: whatever the reader does, all is done by then. */
export const LATEST = 90;
export const AXIS = 150;
/** Far enough apart for none to be in another's way. */
export const START = '15,45,85';

export interface Level {
    rule: string;
    /** The lowest goes first. */
    rank: (x: Task, at: number) => number;
    /** Whether `x`, having come, takes the CPU from `y` in the middle of its work. */
    preempts: (x: Task, at: number, y: Task, since: number) => boolean;
    /** What has to come of it, in the order it's spoken of. */
    wants: readonly { i: number; late: boolean; least?: number }[];
    learnt: string;
    hints: readonly string[];
}
const byClass = (x: Task, at: number) => (x.hard ? 0 : 1000) + at;
const due = (x: Task, at: number) => at + x.limit;
export const LEVELS: readonly Level[] = [
    {
        rule: '先来先服务',
        rank: (_, at) => at,
        preempts: () => false,
        wants: [{ i: STOP, late: true, least: 50 }],
        learnt: 'CPU 有六成时间空闲，急停仍然误时。先来先服务只比较到达的先后，不比较任务的缓急。',
        hints: ['系统依照到达的先后执行任务，急停只等待比它更早到达的任务。', '一个任务造成的等待，等于急停到达时它尚未完成的工作。', '急停到达时，另外两个任务的工作应当几乎全部尚未完成。'],
    },
    {
        rule: '硬实时任务优先，不可抢占',
        rank: byClass,
        preempts: () => false,
        wants: [
            { i: STOP, late: true },
            { i: HEAT, late: true },
        ],
        learnt: '系统只在 CPU 空出时才比较优先级。画面一旦开始执行，后到的硬实时任务便只能等待它执行完毕。',
        hints: ['CPU 空出时，只要有硬实时任务在等待，系统就不会选择画面。', '系统不会中断正在执行的任务，也不预知稍后有哪些任务到达。', '测温限 45\u00a0ms，它必须先后等待另外两个任务，才会误时。'],
    },
    {
        rule: '硬实时任务可抢占软实时任务',
        rank: byClass,
        preempts: (x, _, y) => x.hard && !y.hard,
        wants: [
            { i: STOP, late: true },
            { i: DRAW, late: true },
        ],
        learnt: '硬实时任务能够抢占画面，却不能相互抢占。测温刚刚开始执行，更紧迫的急停便只能等待。',
        hints: ['画面随时可能被中断，因此它不能再延误急停。', '急停与测温同属硬实时任务，系统仍然依照到达的先后执行二者。', '画面只有先后等待另外两个任务，才会误时。'],
    },
    {
        rule: '最早截止时间优先，可抢占',
        rank: due,
        preempts: (x, at, y, since) => due(x, at) < due(y, since),
        wants: [
            { i: STOP, late: true },
            { i: DRAW, late: false },
        ],
        learnt: '该算法只比较截止时间，不比较误时的后果。系统无法按时完成全部任务时，便可能保全画面而延误急停。',
        hints: ['截止时间由到达时刻加上时限得出，因此较早到达的画面也会变得紧迫。', '急停的截止时间早于画面时，系统必定先执行急停。', '测温或者画面单独执行时，都不会延误急停。二者的工作必须先积压在一起。'],
    },
];

export type Times = readonly number[];
export const pack = (at: Times) => at.join();
export function unpack(text: string): Times {
    const read = text.split(',').map(Number);
    return read.length === TASKS.length && read.every(t => t >= 0 && t <= LATEST && t % STEP === 0) ? read : START.split(',').map(Number);
}

export interface Span {
    i: number;
    from: number;
    to: number;
}
export interface Run {
    /** What the CPU did, one after another. */
    spans: Span[];
    /** When each task was done. */
    done: number[];
    end: number;
    won: boolean;
    says: string;
}

export function judge(l: Level, at: Times): Run {
    const left = TASKS.map(x => x.need);
    const done = TASKS.map(() => 0);
    const spans: Span[] = [];
    let on: number | undefined;
    let t = 0;
    for (; left.some(ms => ms > 0); t += STEP) {
        const here = TASKS.map((_, i) => i).filter(i => at[i] <= t && left[i] > 0);
        if (!here.length) continue;
        const first = here.reduce((a, b) => (l.rank(TASKS[b], at[b]) < l.rank(TASKS[a], at[a]) ? b : a));
        if (on === undefined || l.preempts(TASKS[first], at[first], TASKS[on], at[on])) on = first;
        const last = spans.at(-1);
        if (last?.i === on && last.to === t) last.to += STEP;
        else spans.push({ i: on, from: t, to: t + STEP });
        left[on] -= STEP;
        if (left[on]) continue;
        done[on] = t + STEP;
        on = undefined;
    }
    const took = done.map((d, i) => d - at[i]);
    const met = l.wants.map(w => took[w.i] > TASKS[w.i].limit === w.late && took[w.i] >= (w.least ?? 0));
    const won = met.every(Boolean);
    return { spans, done, end: t, won, says: won ? l.learnt : why(l, at, spans, done, met.indexOf(false)) };
}

/** A line never ends between the number and its unit. */
const ms = (n: number) => `${n}\u00a0ms`;

/** What became of the first of the wants that wasn't met, and through whom. */
function why(l: Level, at: Times, spans: readonly Span[], done: readonly number[], unmet: number): string {
    const { i, late, least } = l.wants[unmet];
    const { name, limit } = TASKS[i];
    const took = done[i] - at[i];
    const during = spans.filter(s => s.i !== i && s.to > at[i] && s.from < done[i]);
    const waits = [...new Set(during.map(s => s.i))].map(j => `${TASKS[j].name} ${ms(during.filter(s => s.i === j).reduce((n, s) => n + s.to - Math.max(s.from, at[i]), 0))}`);
    const before = l.wants.slice(0, unmet).map(w => `${TASKS[w.i].name}已经误时。`).join('');
    if (!waits.length) {
        const cut = spans.find(s => s.to === at[i] && done[s.i] > s.to)?.i;
        const rival = cut ?? at.findIndex((t, j) => j !== i && t <= at[i] && done[j] > at[i]);
        let cause = `${name}到达后，`;
        if (l.rank === due && rival >= 0) {
            const [mine, other] = [due(TASKS[i], at[i]), due(TASKS[rival], at[rival])];
            if (mine === other) return `${before}${name}与${TASKS[rival].name}的截止时间同为 ${ms(mine)}，系统先执行排列在前的${name}，${name}只历时 ${ms(took)}。`;
            cause = `${name}的截止时间为 ${ms(mine)}，早于${TASKS[rival].name}的 ${ms(other)}，`;
        }
        return `${before}${cause}系统${cut === undefined ? '' : `中断${TASKS[cut].name}，`}立即执行${name}，${name}只历时 ${ms(took)}。`;
    }
    const verdict = !late ? `超过了 ${ms(limit)} 的时限` : least ? `不足 ${ms(least)}` : took === limit ? '恰好按时完成' : `没有超过 ${ms(limit)} 的时限`;
    return `${before}${name}等待了${waits.join('、')}，共历时 ${ms(took)}，${verdict}。`;
}

export interface Piece {
    from: number;
    to: number;
    /** The CPU has done it. */
    past: boolean;
    late: boolean;
}
/** A task's work at `now`: what's done lies where it was done, and what's left is pushed along by the time that goes by. What's just being taken up is there with no length yet, so that it can grow. */
export function drawn(i: number, at: Times, run?: Run, now = 0): Piece[] {
    const past = run ? run.spans.filter(s => s.i === i && s.from <= now).map(s => ({ from: s.from, to: Math.min(s.to, now), past: true })) : [];
    const left = TASKS[i].need - past.reduce((n, s) => n + s.to - s.from, 0);
    const from = Math.max(at[i], now);
    const by = due(TASKS[i], at[i]);
    return [...past, ...(left ? [{ from, to: from + left, past: false }] : [])].flatMap(p => [
        ...(p.from < by ? [{ ...p, to: Math.min(p.to, by), late: false }] : []),
        ...(p.to > by ? [{ ...p, from: Math.max(p.from, by), late: true }] : []),
    ]);
}
