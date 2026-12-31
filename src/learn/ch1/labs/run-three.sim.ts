/* Pieces of computing and pieces of waiting, put together by the reader into
   programs. The CPU takes the uppermost program that can go on and stays with
   it to the end of the piece; whether another's computing falls into its
   waiting is up to how they were put together. */

export interface Level {
    compute: readonly number[];
    io: readonly number[];
    /** One device for all of them, first come, first served; otherwise each has its own. */
    shared: boolean;
    /** What the time axis reaches to: no arrangement takes longer. */
    axis: number;
    /** How long a frame stands. */
    pace: number;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        compute: [20, 30, 40, 50],
        io: [40, 50],
        shared: false,
        axis: 180,
        pace: 340,
        learnt: '多道程序设计没有加快任何一段计算。一道程序等待 I/O 时，CPU 执行另一道程序，两者的时间因此重叠。',
        hints: ['CPU 空闲时，系统执行最上面的就绪程序，中途不转向其他程序。', '一道程序等待 I/O 时，只有另一道程序的计算能够填补 CPU 的空闲。', '较长的 I/O 段必须与另一道程序中足够长的计算段重叠。'],
    },
    {
        compute: [30, 30, 40, 40, 50, 50],
        io: [90, 90, 100],
        shared: false,
        axis: 290,
        pace: 240,
        learnt: '一段计算可以同时填补两道程序的等待。I/O 时间越长，内存中就需要越多的程序，CPU 才不会空闲。',
        hints: ['每个 I/O 段都长于任何一个计算段，因此一段计算填不满一次等待。', '三道程序各有自己的设备，一段计算可以同时落在两道程序的等待之中。', '第一段和最后一段计算都不能填补等待，居中的两段计算则能各填补两次。'],
    },
    {
        compute: [30, 30, 40, 40, 50, 50],
        io: [30, 50, 100],
        shared: true,
        axis: 340,
        pace: 240,
        learnt: '磁盘逐一服务各道程序，排队也延长了等待。系统尽早启动磁盘，并使它连续工作，CPU 才能同时保持繁忙。',
        hints: ['三个 I/O 段必须逐一使用磁盘，它们合计需要 180 ms。', '第一段计算结束之前，磁盘没有工作；最后一段计算开始之后，磁盘也没有工作。', '全程只有 240 ms，磁盘一旦启动，便没有间断的余地。'],
    },
];
/** Time goes by in steps of this. */
export const STEP = 10;
export const NAMES = ['A', 'B', 'C'] as const;
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);

/** With no idle moment, all is done when all the computing is. */
export const target = (l: Level) => sum(l.compute);
/** One program after another, each wait sat out. */
export const alone = (l: Level) => sum(l.compute) + sum(l.io);

/** Pieces go by number, the computing ones first. A place holds one, or none:
 *  three in a row make a program, computing, I/O, computing. */
export type Laid = readonly (number | undefined)[];
export const pieces = (l: Level) => [...l.compute.map(ms => ({ ms, io: false })), ...l.io.map(ms => ({ ms, io: true }))];
export const isIo = (place: number) => place % 3 === 1;

export const pack = (laid: Laid) => laid.map(p => p ?? '').join();
export function unpack(text: string, l: Level): Laid {
    const all = pieces(l);
    const seen = new Set<number>();
    const read = text.split(',');
    return all.map((_, place) => {
        const p = read[place] ? Number(read[place]) : NaN;
        if (all[p]?.io !== isIo(place) || seen.has(p)) return undefined;
        seen.add(p);
        return p;
    });
}

/** Where a piece let go of at `place` comes to lie: in its own program's nearest place of its kind. */
export function lands(l: Level, laid: Laid, piece: number, place: number): number | undefined {
    const { io } = pieces(l)[piece];
    if (io === isIo(place)) return place;
    const first = place - (place % 3);
    return io ? first + 1 : [first, first + 2].find(p => laid[p] === undefined);
}
/** What lay there goes where this one came from. */
export function put(laid: Laid, piece: number, place: number): Laid {
    const from = laid.indexOf(piece);
    return laid.map((p, i) => (i === place ? piece : i === from ? laid[place] : p));
}

export interface Span {
    from: number;
    to: number;
}
export interface Run {
    /** When each place's piece had its turn. */
    spans: Span[];
    /** When the CPU had nothing to do. */
    gaps: Span[];
    end: number;
    won: boolean;
    says: string;
}
const names = (who: readonly number[]) => `程序 ${who.map(i => NAMES[i]).join('、')} `;

/** All of it, once every place is taken. */
export function judge(l: Level, laid: Laid): Run | undefined {
    if (laid.includes(undefined)) return undefined;
    const all = pieces(l);
    const ms = laid.map(p => all[p!].ms);
    const programs = NAMES.slice(0, laid.length / 3).map((_, i) => i);
    const spans: Span[] = [];
    const gaps: Span[] = [];
    let t = 0;
    let free = 0;
    for (;;) {
        const left = programs.filter(i => !spans[i * 3 + 2]);
        if (!left.length) break;
        const back = (i: number) => spans[i * 3 + 1]?.to ?? 0;
        const next = left.find(i => back(i) <= t);
        if (next === undefined) {
            const to = Math.min(...left.map(back));
            gaps.push({ from: t, to });
            t = to;
            continue;
        }
        const first = next * 3;
        const at = spans[first] ? first + 2 : first;
        spans[at] = { from: t, to: t + ms[at] };
        t += ms[at];
        if (at === first) {
            const from = l.shared ? Math.max(free, t) : t;
            free = from + ms[first + 1];
            spans[first + 1] = { from, to: free };
        }
    }
    const won = !gaps.length;
    return { spans, gaps, end: t, won, says: won ? l.learnt : why(l, programs, spans, gaps) };
}

/** What each of them was at in the longest gap. */
function why(l: Level, programs: readonly number[], spans: readonly Span[], gaps: readonly Span[]): string {
    const gap = gaps.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    const over = programs.filter(i => spans[i * 3 + 2].to <= gap.from);
    const rest = programs.filter(i => !over.includes(i));
    const on = rest.filter(i => spans[i * 3 + 1].from <= gap.from);
    const queue = rest.filter(i => !on.includes(i));
    const parts = [
        `${names(on)}${l.shared ? '正在使用磁盘' : '正在等待 I/O'}`,
        queue.length ? `${names(queue)}排队等待` : '',
        over.length ? `${names(over)}已经结束` : '',
    ];
    return `CPU 从 ${gap.from} ms 空闲到 ${gap.to} ms。${parts.filter(Boolean).join('，')}。`;
}

/** What an empty place takes up. */
const ROOM = { compute: 40, io: 50 };
/** Where every place is drawn at `now`: a piece that has had no turn yet is
 *  pushed along by the time that goes by. Before a run, they lie end to end. */
export function drawn(l: Level, laid: Laid, run?: Run, now = 0): Span[] {
    const all = pieces(l);
    let end = 0;
    return laid.map((p, place) => {
        const ms = p === undefined ? ROOM[isIo(place) ? 'io' : 'compute'] : all[p].ms;
        if (place % 3 === 0) end = 0;
        const turn = run?.spans[place];
        const from = !run ? end : turn!.from <= now ? turn!.from : Math.max(end, now);
        end = from + ms;
        return { from, to: end };
    });
}
