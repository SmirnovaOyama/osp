/* Requests come at even intervals to a server with one processor. Each needs
   a little of the processor and then a long answer from the database. What
   the server is made of decides whether that wait holds up the others. */

export const KINDS = ['single', 'process', 'thread'] as const;
export type Kind = (typeof KINDS)[number];
export const NAME: Record<Kind, string> = { single: '单线程', process: '多进程', thread: '多线程' };

/** In tenths of a millisecond, so that sums come out whole. */
const COST: Record<Kind, { create: number; swap: number }> = {
    single: { create: 0, swap: 0 },
    process: { create: 30, swap: 5 },
    thread: { create: 1, swap: 1 },
};
const WORK = 20;
const DATABASE = 100;
/** How long one run is, in ms. */
export const SPAN = 200;

/** What one request takes, in ms: `extra` is making its process or thread and switching twice. */
export function need(kind: Kind) {
    const { create, swap } = COST[kind];
    const extra = create + 2 * swap;
    const cpu = extra + WORK;
    return { create: create / 10, swaps: (2 * swap) / 10, work: WORK / 10, database: DATABASE / 10, extra: extra / 10, cpu: cpu / 10, holds: (kind === 'single' ? cpu + DATABASE : cpu) / 10 };
}
/** More comes than can be served, however long it goes on. */
export const grows = (kind: Kind, every: number) => every < need(kind).holds;

export interface Run {
    /** How many wait to be taken in, each time that changes. */
    queue: [ms: number, length: number][];
    most: number;
    /** Shares of the processor's time, in whole per cent; together 100. */
    work: number;
    extra: number;
    idle: number;
}

export function serve(kind: Kind, every: number, span = SPAN): Run {
    const { create, swap } = COST[kind];
    const queue: Run['queue'] = [[0, 0]];
    /** When the database answers those who asked it. */
    const answers: number[] = [];
    let waiting = 0;
    let most = 0;
    let busy = 0;
    /** A single thread takes nobody in before this. */
    let held = 0;
    let work = 0;
    let extra = 0;
    // What's left of the present turn: first the overhead, then the work.
    let extraLeft = 0;
    for (let t = 0; t < span * 10; t++) {
        if (t % (every * 10) === 0) waiting++;
        if (busy <= t) {
            if (answers.length && answers[0] <= t) {
                answers.shift();
                extraLeft = swap;
                busy = t + swap;
            } else if (waiting && held <= t) {
                waiting--;
                extraLeft = create + swap;
                busy = t + extraLeft + WORK;
                if (kind === 'single') held = busy + DATABASE;
                else answers.push(busy + DATABASE);
            }
        }
        if (busy > t) {
            if (extraLeft) {
                extraLeft--;
                extra++;
            } else work++;
        }
        if (waiting !== queue[queue.length - 1][1]) queue.push([t / 10, waiting]);
        most = Math.max(most, waiting);
    }
    const share = (n: number) => Math.round(n / span / 0.1);
    return { queue, most, work: share(work), extra: share(extra), idle: 100 - share(work) - share(extra) };
}

/** The queue at a moment. */
export const lengthAt = (run: Run, ms: number) => run.queue.reduce((n, [t, length]) => (t <= ms ? length : n), 0);

export interface Result {
    /** What the reader said beforehand: that it grows, or not. */
    said: boolean;
}
export type Results = Partial<Record<Kind, Result>>;
export const right = (kind: Kind, every: number, results: Results) => results[kind]?.said === grows(kind, every);

export function goals(every: number, results: Results): [boolean, boolean, boolean] {
    const ok = (kind: Kind, growing: boolean) => right(kind, every, results) && grows(kind, every) === growing;
    return [ok('single', true), every === 5 && KINDS.some(k => ok(k, false)), ok('process', true) && ok('thread', false)];
}

/** What came of it and why: what a request takes, set against how often one comes. */
export function told(kind: Kind, every: number, said: boolean): string {
    const { cpu, extra, holds } = need(kind);
    const wrong = said === grows(kind, every) ? '' : '该判断有误。';
    const against = every === holds ? '恰好等于到达间隔' : `小于到达间隔 ${every} ms`;
    if (kind === 'single')
        return grows(kind, every)
            ? `${wrong}单线程服务器等待数据库时不接收请求，每个请求占用它 ${holds} ms，大于到达间隔 ${every} ms，队列因此增长。`
            : `${wrong}每个请求占用单线程服务器 ${holds} ms，${against}，服务器能够及时处理，队列因此不增长。`;
    if (grows(kind, every))
        return kind === 'process'
            ? `${wrong}每个请求占用 CPU ${cpu} ms，其中创建和切换占 ${extra} ms；到达间隔只有 ${every} ms，CPU 过载，队列因此增长。`
            : `${wrong}创建和切换的开销虽小，每个请求仍占用 CPU ${cpu} ms，大于到达间隔 ${every} ms，CPU 过载，队列因此增长。`;
    return `${wrong}每个请求只占用 CPU ${cpu} ms，${against}。请求等待数据库时不占用 CPU，队列因此不增长。`;
}
