/* Queues of PCBs, held together by nothing but pointers. The one thing that
   can be done is to copy a pointer into another, which then forgets what it
   held. A PCB that no head and no spare pointer leads to any more is lost. */

/** The heads of the three queues, a spare pointer, and the link in a PCB by its number. */
export type Head = 'R' | 'B' | 'X';
export type Cell = Head | 'T' | number;
/** What each pointer holds: the number of a PCB, or 0 for none. */
export type Memory = Readonly<Record<string, number>>;
export interface Move {
    from: Cell;
    to: Cell;
}

export const HEADS: readonly Head[] = ['R', 'B', 'X'];
export const NAME: Record<Head | 'T', string> = { R: '就绪', B: '阻塞', X: '执行', T: '暂存' };
export const pointer = (c: Cell) => (typeof c === 'number' ? ` PCB ${c} 的链接字` : `「${NAME[c]}」`);

export interface Level {
    /** What has happened, and what has to come of it. */
    event: string;
    /** How things stand on the board. */
    rows: readonly { head: Head | 'T'; pcbs: readonly number[] }[];
    start: Memory;
    goal: Partial<Record<Head, readonly number[]>>;
    /** The fewest copies that do, as the check has worked it out. */
    least: number;
    /** No more than these. */
    most?: number;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        event: 'PCB 2 等待的磁盘操作已经完成。它的优先级最高，因此应当成为就绪队列的队首。',
        rows: [
            { head: 'R', pcbs: [1, 4, 8] },
            { head: 'B', pcbs: [2, 3] },
            { head: 'T', pcbs: [] },
        ],
        start: { R: 1, B: 2, T: 0, 1: 4, 4: 8, 8: 0, 2: 3, 3: 0 },
        goal: { R: [2, 1, 4, 8], B: [3] },
        least: 4,
        learnt: '指针一经改写，原来的值便不复存在。系统必须先把旧值复制到别处，再改写指针，PCB 才不会丢失。',
        hints: ['系统只能从左侧的三个指针出发，沿链接字逐个找到 PCB。', '开始时，只有「阻塞」指向 PCB 2，只有 PCB 2 的链接字指向 PCB 3。', '「阻塞」的旧值最后属于「就绪」，然而「就绪」的旧值也有用处。'],
    },
    {
        event: '六个进程等待同一台磁盘。磁盘恢复工作，它们应当全部排到就绪队列的末尾。',
        rows: [
            { head: 'R', pcbs: [1, 4] },
            { head: 'B', pcbs: [2, 3, 6] },
            { head: 'T', pcbs: [7, 8, 9] },
        ],
        start: { R: 1, B: 2, T: 0, 1: 4, 4: 0, 2: 3, 3: 6, 6: 7, 7: 8, 8: 9, 9: 0 },
        goal: { R: [1, 4, 2, 3, 6, 7, 8, 9], B: [] },
        least: 2,
        most: 2,
        learnt: '队列只由指针构成。系统改写一个队尾的链接字和一个队首指针，便移动了整个队列，PCB 的数目无关紧要。',
        hints: ['六个 PCB 之间的先后次序没有改变。', '新的就绪队列只有一处是两段相接的地方。', '「阻塞」最后为空，它的旧值必须在此之前到达相接之处。'],
    },
    {
        event: 'PCB 5 用完时间片，应当排到就绪队列的末尾。PCB 1 接替它执行。',
        rows: [
            { head: 'R', pcbs: [1, 4, 8] },
            { head: 'B', pcbs: [2, 3] },
            { head: 'X', pcbs: [5] },
        ],
        start: { R: 1, B: 2, X: 5, 1: 4, 4: 8, 8: 0, 2: 3, 3: 0, 5: 0 },
        goal: { R: [4, 8, 5], B: [2, 3], X: [1] },
        least: 4,
        learnt: '四个指针首尾相承，每个旧值都直接到达最终的位置。系统从旧值无用的指针开始改写，便不需要暂存。',
        hints: ['PCB 5 将要离开「执行」。在此之前，另一个指针必须指向它。', '旧值不必暂存，它可以直接到达最终的位置。', '某个指针的旧值此后不再有用，系统可以首先改写它。'],
    },
    {
        event: 'PCB 2 等待的操作已经完成。它的优先级低于 PCB 4，高于 PCB 8。',
        rows: [
            { head: 'R', pcbs: [1, 4, 8] },
            { head: 'B', pcbs: [2, 3] },
            { head: 'X', pcbs: [5] },
        ],
        start: { R: 1, B: 2, X: 5, 1: 4, 4: 8, 8: 0, 2: 3, 3: 0, 5: 0 },
        goal: { R: [1, 4, 2, 8], B: [3], X: [5] },
        least: 5,
        learnt: '三个指针循环交换旧值，必须另有一处用于暂存。队尾的链接字原为空值，系统借用它，最后再恢复空值。',
        hints: ['三个指针都需要改写，其中每个指针的旧值都要传给另一个指针。', '空值不必保存，因为系统可以从别处再得到它。', '借用的指针最后必须恢复原来的值，否则队列没有正确的末尾。'],
    },
];

/** Every PCB that this pointer leads to, in order. In a ring it stops where it would begin again. */
export function chain(m: Memory, from: Cell): { list: number[]; back?: number } {
    const list: number[] = [];
    for (let p = m[from]; p; p = m[p]) {
        if (list.includes(p)) return { list, back: p };
        list.push(p);
    }
    return { list };
}
/** Those that nothing leads to. */
export function lost(m: Memory): number[] {
    const found = new Set([...HEADS, 'T' as const].flatMap(h => chain(m, h).list));
    return Object.keys(m).map(Number).filter(p => p && !found.has(p));
}
export const copied = (m: Memory, { from, to }: Move): Memory => ({ ...m, [to]: m[from] });
export const reached = (l: Level, m: Memory) =>
    HEADS.every(h => {
        const { list, back } = chain(m, h);
        return !back && list.join() === (l.goal[h] ?? []).join();
    });

export interface Frame {
    m: Memory;
    /** Which queue each PCB is counted in; it stays there as long as that queue leads to it. */
    of: Readonly<Record<number, Head | undefined>>;
    lost: readonly number[];
    move?: Move;
    says?: string;
    bad?: boolean;
}
export interface Run {
    frames: Frame[];
    /** The moves that were made: none after the end. */
    moves: Move[];
    won: boolean;
    /** Nothing more can be done but to go back. */
    over: boolean;
}

function owners(m: Memory, before: Frame['of']): Frame['of'] {
    const lists = HEADS.map(h => [h, chain(m, h).list] as const);
    return Object.fromEntries(
        Object.keys(m).map(Number).filter(Boolean).map(p => {
            const of = lists.filter(([, list]) => list.includes(p)).map(([h]) => h);
            return [p, of.find(h => h === before[p]) ?? of[0]];
        }),
    );
}

/** The first ring that a head leads into. */
function ring(m: Memory): string | undefined {
    for (const h of HEADS) {
        const { list, back } = chain(m, h);
        if (back) return `「${NAME[h]}」的链由 PCB ${list[list.length - 1]} 回到 PCB ${back}，形成环路。`;
    }
}
/** The first two heads that lead to the same PCB. */
function shared(m: Memory): string | undefined {
    for (const [i, a] of HEADS.entries())
        for (const b of HEADS.slice(i + 1)) {
            const other = chain(m, b).list;
            const p = chain(m, a).list.find(x => other.includes(x));
            if (p) return `「${NAME[a]}」与「${NAME[b]}」此时都通向 PCB ${p}。`;
        }
}
/** What there is to be said of the memory after a copy, where nothing is lost. */
function told(m: Memory, { from, to }: Move): string {
    const did = m[to] ? `${pointer(to)}取得${pointer(from)}的值 ${m[to]}。` : `${pointer(to)}取得空值，不再指向任何 PCB。`;
    return did + (ring(m) ?? shared(m) ?? '');
}

export function follow(l: Level, moves: readonly Move[]): Run {
    const none = Object.fromEntries(Object.keys(l.start).filter(Number).map(p => [p, undefined]));
    const frames: Frame[] = [{ m: l.start, of: owners(l.start, none), lost: [] }];
    const done: Move[] = [];
    for (const move of moves) {
        const { m: was, of } = frames[frames.length - 1];
        if (!(move.from in was) || !(move.to in was) || was[move.from] === was[move.to]) break;
        const m = copied(was, move);
        const gone = lost(m);
        const put = (says: string, bad = false) => frames.push({ m, of: owners(m, of), lost: gone, move, says: says.trim(), bad });
        done.push(move);
        if (gone.length) {
            put(`${pointer(move.to)}原来的值 ${was[move.to]} 已经被覆盖。系统从左侧的指针出发，再也无法找到 PCB ${gone.join('、')}。`, true);
            return { frames, moves: done, won: false, over: true };
        }
        if (reached(l, m)) {
            put(l.learnt);
            return { frames, moves: done, won: true, over: true };
        }
        if (done.length === l.most) {
            const [ready, left] = (['R', 'B'] as const).map(h => chain(m, h).list.length);
            put(`指针已经改写两次。${ring(m) ?? (left ? `就绪队列有 ${ready} 个 PCB，阻塞队列仍有 ${left} 个。` : `就绪队列只有 ${ready} 个 PCB，其余的 PCB 只能由「暂存」找到。`)}`, true);
            return { frames, moves: done, won: false, over: true };
        }
        put(told(m, move));
    }
    return { frames, moves: done, won: false, over: false };
}

/** The copies as a line of text, to be kept, and back again: `T<B B<2`. */
export const pack = (moves: readonly Move[]) => moves.map(x => `${x.to}<${x.from}`).join(' ');
const cell = (s: string): Cell => (/\d/.test(s) ? Number(s) : (s as Cell));
export const unpack = (text: string): Move[] => text.split(' ').filter(x => /^[RBXT\d]<[RBXT\d]$/.test(x)).map(x => ({ to: cell(x[0]), from: cell(x[2]) }));
