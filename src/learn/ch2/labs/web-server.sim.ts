/* Four requests, shaped and timed by the reader, go to servers of different
   makes at once, each server with a processor of its own. A request computes,
   then waits for the database. A processor takes whoever has been ready the
   longest and stays with it until it asks the database or is done; of two that
   are answered at the same moment, whoever asked first. */

export interface Request {
    /** All of it in ms. */
    at: number;
    cpu: number;
    db: number;
}
export const NAMES = ['A', 'B', 'C', 'D'] as const;
/** The last moment one can come, in ms, and how long it can take in all. */
export const LATEST = 24;
export const STEP = 2;
export const LONGEST = 12;

export const pack = (all: readonly Request[]) => all.map(r => [r.at, r.cpu, r.db].join()).join(';');
/** The clock starts as the first one comes. */
export function unpack(text: string): Request[] {
    const read = text.split(';').map(r => r.split(',').map(Number));
    const whole = (x: number | undefined, low: number, high: number) => (Number.isInteger(x) ? Math.min(high, Math.max(low, x!)) : low);
    return NAMES.map((_, i) => {
        const [at, cpu, db] = read[i] ?? [];
        const c = whole(cpu, 1, LONGEST);
        return { at: i && whole(at, 0, LATEST), cpu: c, db: whole(db, 0, LONGEST - c) };
    });
}
/** One number of one request set anew; computing and waiting make room for one another. */
export const set = (all: readonly Request[], who: number, what: keyof Request, v: number): Request[] =>
    all.map((r, i) => (i !== who ? r : what === 'cpu' ? { ...r, cpu: v, db: Math.min(r.db, LONGEST - v) } : what === 'db' ? { ...r, db: v, cpu: Math.min(r.cpu, LONGEST - v) } : { ...r, at: v }));

export type Kind = 'single' | 'process' | 'thread' | 'pool';
/** Making one and switching to it, in tenths of a millisecond so that sums come out whole. */
const MAKE: Record<Kind, { name: string; about: string; create: number; swap: number; most: number }> = {
    single: { name: '单线程', about: '依次处理各个请求', create: 0, swap: 0, most: 1 },
    process: { name: '多进程', about: '每个请求另需 4 ms', create: 30, swap: 5, most: Infinity },
    thread: { name: '多线程', about: '每个请求另需 0.3 ms', create: 1, swap: 1, most: Infinity },
    pool: { name: '线程池', about: '池中只有三个线程', create: 0, swap: 1, most: 3 },
};
export const named = (kind: Kind) => MAKE[kind];
/** What a request costs beside its own work, in ms. */
export const extra = (kind: Kind) => (MAKE[kind].create + 2 * MAKE[kind].swap) / 10;

/** `wait` is for the server, `cost` creating and switching. */
export interface Piece {
    from: number;
    to: number;
    what: 'wait' | 'cost' | 'cpu' | 'db';
}
export interface Run {
    kind: Kind;
    /** What each request went through, from its coming to its end. */
    rows: Piece[][];
    /** From its coming to its end. */
    took: number[];
    /** From its coming until it's first attended to. */
    waited: number[];
    end: number;
}

export function serve(kind: Kind, all: readonly Request[]): Run {
    const { create, swap, most } = MAKE[kind];
    const rows: Piece[][] = all.map(() => []);
    const add = (who: number, from: number, long: number, what: Piece['what']) => {
        if (long > 0) rows[who].push({ from: from / 10, to: (from + long) / 10, what });
        return from + long;
    };
    const fresh = all.map((_, i) => i).sort((a, b) => all[a].at - all[b].at || a - b);
    /** Those who have asked the database, and when it answers. */
    const asked: { who: number; at: number }[] = [];
    const waited = all.map(() => 0);
    const ends = all.map(() => 0);
    let t = 0;
    /** When a thread was last let go of with none other left: whoever had been waiting for one is ready from then on. */
    let free = 0;
    while (fresh.length || asked.length) {
        asked.sort((a, b) => a.at - b.at);
        const back = asked[0]?.at ?? Infinity;
        const come = fresh.length && asked.length < most ? Math.max(all[fresh[0]].at * 10, free) : Infinity;
        if (back <= come) {
            const full = asked.length === most;
            const { who } = asked.shift()!;
            const from = Math.max(t, back);
            add(who, back, from - back, 'wait');
            t = add(who, from, swap, 'cost');
            if (full) free = t;
            ends[who] = t / 10;
        } else {
            const who = fresh.shift()!;
            const at = all[who].at * 10;
            const from = Math.max(t, come);
            waited[who] = (from - at) / 10;
            add(who, at, from - at, 'wait');
            t = add(who, add(who, from, create + swap, 'cost'), all[who].cpu * 10, 'cpu');
            if (all[who].db) asked.push({ who, at: add(who, t, all[who].db * 10, 'db') });
            else {
                t = add(who, t, swap, 'cost');
                if (asked.length + 1 === most) free = t;
                ends[who] = t / 10;
            }
        }
    }
    return { kind, rows, waited, took: ends.map((e, i) => tidy(e - all[i].at)), end: Math.max(...ends) };
}
export const tidy = (x: number) => Number(x.toFixed(2));

export interface Level {
    servers: readonly Kind[];
    /** What the time axis reaches to: no server takes longer. */
    axis: number;
    /** The level whose requests are found here at first. */
    from?: number;
    learnt: string;
    hints: readonly string[];
}
export const START = '0,4,4;4,4,4;8,4,4;12,4,4';
/** What a query takes at the least in the second level, and how long the CPU has to stand still in the fourth. */
const QUERY = 5;
const IDLE = 8;
export const LEVELS: readonly Level[] = [
    {
        servers: ['single', 'thread'],
        axis: 62,
        learnt: '一个线程等待数据库时，CPU 执行其他线程，各次查询因此重叠。计算只能逐一占用 CPU，多线程不能缩短它。',
        hints: ['单线程服务器等待数据库时，不处理其他请求。', '多线程使各次查询彼此重叠，却不能使计算彼此重叠。', '请求到达得越集中，查询所占的比例越大，两台服务器的差距就越大。'],
    },
    {
        servers: ['single', 'thread'],
        axis: 62,
        from: 0,
        learnt: '多线程只能利用请求之间重叠的等待。请求互不重叠时，服务器得不到任何好处，只是多付出创建和切换线程的开销。',
        hints: ['在单线程服务器中，细线表示请求正在等待前一个请求结束。', '多线程省去的正是这种等待。没有这种等待，它就无法加快任何请求。', '最后一个请求至迟在 24 ms 到达，前三个请求必须在此之前逐一完成。'],
    },
    {
        servers: ['single', 'process', 'thread'],
        axis: 72,
        from: 0,
        learnt: '并发省去等待，也付出创建和切换的开销。每个进程的开销为 4 ms，抵消了全部收益；每个线程只需 0.3 ms。',
        hints: ['灰色的部分表示创建和切换所用的时间，它也占用 CPU。', '查询很长时，多进程也有利可图；查询很短时，多线程也没有等待可以省去。', '请求仍须集中到达。各次查询重叠所省去的时间，应当少于四个进程的开销之和。'],
    },
    {
        servers: ['thread', 'pool'],
        axis: 62,
        from: 2,
        learnt: '线程等待数据库时让出 CPU，却仍然占用线程池中的一个位置。全部线程都在等待时，新的请求便无法执行。',
        hints: ['CPU 空闲而请求不能执行，可见它缺少的不是 CPU。', '线程等待数据库时，仍然属于原来的请求。', '短请求到达时，线程池中不能留有空闲的线程，其他请求的计算也应当已经结束。'],
    },
];

export interface Judged {
    runs: Run[];
    end: number;
    won: boolean;
    says: string;
    /** Beside each request: what this level is about, once it has ended. */
    marks: { text: string; bad: boolean }[];
}
/** How long the processor stands still from a moment on, and how long it works between two. */
const still = (run: Run, from: number) => tidy(Math.min(...run.rows.flat().map(p => (works(p) && p.to > from ? Math.max(0, p.from - from) : Infinity))));
const busy = (run: Run, from: number, to: number) => tidy(sum(run.rows.flat().map(p => (works(p) ? Math.max(0, Math.min(to, p.to) - Math.max(from, p.from)) : 0))));
export const works = (p: Piece) => p.what === 'cpu' || p.what === 'cost';
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

export function judge(level: number, all: readonly Request[]): Judged {
    const runs = LEVELS[level].servers.map(k => serve(k, all));
    const [one, other, third] = runs;
    const [won, says, marks] = [times, slower, dearer, stuck][level](all, one, other, third);
    return { runs, end: Math.max(...runs.map(r => r.end)), won, says: won ? LEVELS[level].learnt : says, marks };
}
type Found = [won: boolean, says: string, marks: Judged['marks']];

/** Why the threads didn't gain more. */
function limit(all: readonly Request[], single: Run): string {
    const empty = tidy(single.end - sum(all.map(r => r.cpu + r.db)));
    const cpu = sum(all.map(r => r.cpu));
    if (empty) return `其中 ${empty} ms 没有任何请求可以处理。`;
    if (cpu > all.length) return `四个请求的计算合计 ${cpu} ms，这部分时间不能重叠。`;
    return `四次查询合计 ${sum(all.map(r => r.db))} ms，能够重叠的等待有限。`;
}

function times(all: readonly Request[], single: Run, thread: Run): Found {
    const by = Math.floor((single.end / thread.end) * 100) / 100;
    return [single.end >= 3 * thread.end, `单线程用时 ${single.end} ms，是多线程的 ${by} 倍。${limit(all, single)}`, []];
}

function slower(all: readonly Request[], single: Run, thread: Run): Found {
    const later = all.map((_, i) => tidy(thread.took[i] - single.took[i]));
    const marks = later.map(x => ({ text: `${x < 0 ? '提前' : '推迟'} ${Math.abs(x)} ms`, bad: x < 0 }));
    const brief = all.findIndex(r => r.db < QUERY);
    if (brief >= 0) return [false, `请求 ${NAMES[brief]} 只查询 ${all[brief].db} ms，不足 ${QUERY} ms。`, marks];
    const quick = later.findIndex(x => x < 0);
    if (quick < 0) return [true, '', marks];
    return [false, `请求 ${NAMES[quick]} 在单线程服务器中等待了 ${single.waited[quick]} ms。多线程服务器缩短了这段等待，使它提前 ${-later[quick]} ms 完成。`, marks];
}

function dearer(all: readonly Request[], single: Run, process: Run, thread: Run): Found {
    if (thread.end * 2 > single.end) return [false, `多线程用时 ${thread.end} ms，超过单线程 ${single.end} ms 的一半。${limit(all, single)}`, []];
    if (process.end > single.end) return [true, '', []];
    return [false, `多进程的开销合计 ${extra('process') * all.length} ms，它省去的等待却更多，因此用时 ${process.end} ms，${process.end < single.end ? '少于' : '等于'}单线程的 ${single.end} ms。`, []];
}

function stuck(all: readonly Request[], _: Run, pool: Run): Found {
    const marks = pool.waited.map(w => ({ text: w ? `等待 ${w} ms` : '没有等待', bad: false }));
    const brief = all.flatMap((r, i) => (r.cpu === 1 && !r.db ? [i] : []));
    if (!brief.length) return [false, '四个请求之中，没有一个只需 1 ms 便能完成。', marks];
    if (brief.some(i => pool.waited[i] >= IDLE && still(pool, all[i].at) >= IDLE)) return [true, '', marks];
    const who = brief.reduce((a, b) => (pool.waited[b] > pool.waited[a] ? b : a));
    const { at } = all[who];
    const waited = pool.waited[who];
    if (!waited) return [false, `请求 ${NAMES[who]} 在 ${at} ms 到达时，线程池中还有空闲的线程，CPU 也处于空闲状态，该请求立即得到执行。`, marks];
    // A thread that comes back and ends takes one switch before it can be had.
    if (still(pool, at) < tidy(waited - extra('pool') / 2)) return [false, `请求 ${NAMES[who]} 等待了 ${waited} ms，然而 CPU 并非一直空闲，它在此期间工作了 ${busy(pool, at, at + waited)} ms。`, marks];
    return [false, `请求 ${NAMES[who]} 只等待了 ${waited} ms，CPU 几乎一直空闲。此时一个线程完成查询，该请求随即得到执行。`, marks];
}
