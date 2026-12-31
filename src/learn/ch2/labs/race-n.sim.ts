/* Two programs each add one to N five times over: fetch, add, put back. The
   order they run in is a way across a square, from corner to corner, A's
   instructions along it and B's down it. An adding counts only as long as the
   value in N was reached by way of it; all the others are lost. */

export type Who = 'A' | 'B';
export const other = (w: Who): Who => (w === 'A' ? 'B' : 'A');
export const CODE = ['R = N', 'R = R + 1', 'N = R'] as const;
/** The same three, as short as they can be said. */
export const SHORT = ['读', '加', '写'] as const;
export const LOOPS = 5;
export const LEN = LOOPS * CODE.length;

export interface Level {
    /** What's to become of N. */
    want: number;
    /** How many instructions a program is sure of before another gets the CPU. */
    least: number;
    /** How often the CPU may change hands. */
    most?: number;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        want: 5,
        least: 1,
        most: 2,
        learnt: '加 1 由三条指令组成。程序在中途停止，恢复之后写回由旧值算出的结果，另一方在此期间的五次加 1 全部丢失。',
        hints: ['一次加 1 包含读出、加 1、写回三条指令，切换可以落在它们之间。', '程序停止执行时，寄存器保留着已经读出的值，N 的变化与它无关。', '切换只有两次，因此其中一个程序必须从头到尾连续执行。'],
    },
    {
        want: 2,
        least: 1,
        learnt: '两个程序先后用旧值覆盖对方的结果。程序和初值都没有改变，N 的值却随执行次序而改变，因此结果不可再现。',
        hints: ['写回的值只比读出的值大 1，与此前已经完成多少次加 1 无关。', '最后一次写回的值若为 2，执行写回的程序此前读出的值必定为 1。', '最后写回的程序第五次读出的值应当为 1，而它此前已经完成四次加 1。'],
    },
    {
        want: 4,
        least: 3,
        learnt: '延长时间片只能减少切换，切换仍会落在读出与写回之间。两个程序互斥地执行这三条指令，N 才必定为 10。',
        hints: ['三条指令足以完成一次加 1，然而一段的起点不必是循环的起点。', '一段可以依次执行加 1、写回、读出，程序停止时仍然持有旧值。', '最后一次写回仍须等待另一方全部结束，这一次读出的值应当为 3。'],
    },
];

/** Who runs, instruction by instruction: 'AAABBB…'. */
export type Way = string;
export const spot = (way: Way) => {
    const x = way.split('A').length - 1;
    return { A: x, B: way.length - x };
};
export const segments = (way: Way) => (way.match(/A+|B+/g) ?? []).map(s => ({ who: s[0] as Who, n: s.length }));
export const switches = (way: Way) => Math.max(0, segments(way).length - 1);
export const whole = (way: Way) => way.length === 2 * LEN;

/** What comes of a way that has been drawn: no turn before the clock allows
 *  it, nothing beyond the end of a program, and what's left when one of them
 *  has ended is the other's. */
export function settled(way: Way, least: number): Way {
    let out = '';
    for (const { who, n } of segments(way)) {
        const mine = spot(out)[who];
        // Two pieces of the same program may have come together.
        const on = out.match(new RegExp(`${who}*$`))![0].length;
        out += who.repeat(Math.min(LEN - mine, Math.max(n, least - on)));
    }
    const { A, B } = spot(out);
    return A === LEN ? out + 'B'.repeat(LEN - B) : B === LEN ? out + 'A'.repeat(LEN - A) : out;
}
/** Without its last instruction, or without all that can't be without it. */
export function shorter(way: Way, least: number): Way {
    for (let n = way.length - 1; n > 0; n--) {
        const next = settled(way.slice(0, n), least);
        if (next.length < way.length) return next;
    }
    return '';
}

/** The way as it goes on, or goes instead, to pass through a spot. */
export function toward(way: Way, x: number, y: number, least: number): Way {
    const end = spot(way);
    let keep = way.length;
    if (x <= end.A || y <= end.B) {
        // As far as it has gone without having passed the spot either way.
        keep = 0;
        for (let n = 1; n <= way.length; n++) {
            const p = spot(way.slice(0, n));
            if (p.A <= x && p.B <= y) keep = n;
        }
    }
    const from = spot(way.slice(0, keep));
    const [right, down] = [x - from.A, y - from.B];
    return settled(way.slice(0, keep) + (right >= down ? 'A'.repeat(right) : 'B'.repeat(down)), least);
}

/** One instruction carried out, or none yet. */
export interface Frame {
    n: number;
    r: Partial<Record<Who, number>>;
    /** N has been written by the other since this was fetched, and it's still to be put back. */
    stale: Record<Who, boolean>;
    /** Which addings have been put back and don't count, by their number. */
    lost: Record<Who, readonly number[]>;
    /** Addings lost to this very instruction. */
    wiped: number;
}
export interface Run {
    frames: Frame[];
    won: boolean;
    says: string;
}

interface Put {
    who: Who;
    loop: number;
    /** The one whose value this one was reached from. */
    from?: Put;
}
export function judge(l: Level, way: Way): Run {
    const frames: Frame[] = [{ n: 0, r: {}, stale: { A: false, B: false }, lost: { A: [], B: [] }, wiped: 0 }];
    const at = { A: 0, B: 0 };
    const read: Partial<Record<Who, { put?: Put; n: number }>> = {};
    const puts: Put[] = [];
    let now: Put | undefined;
    /** The last time a value that was out of date came to be put back. */
    let last: { who: Who; read: number; wrote: number; wiped: number; then: number } | undefined;
    for (const w of way as Iterable<Who>) {
        const f = frames[frames.length - 1];
        const step = at[w] % CODE.length;
        const next: Frame = { ...f, r: { ...f.r }, stale: { ...f.stale }, wiped: 0 };
        if (step === 0) {
            next.r[w] = f.n;
            read[w] = { put: now, n: f.n };
        } else if (step === 1) next.r[w]!++;
        else {
            next.n = f.r[w]!;
            if (last) last.then++;
            // All that was put back since the fetching is the other's.
            if (f.stale[w]) {
                next.wiped = puts.length - 1 - (read[w]!.put ? puts.indexOf(read[w]!.put!) : -1);
                last = { who: w, read: read[w]!.n, wrote: next.n, wiped: next.wiped, then: 0 };
            }
            now = { who: w, loop: Math.floor(at[w] / CODE.length), from: read[w]!.put };
            puts.push(now);
            next.stale = { A: false, B: false };
            const o = other(w);
            next.stale[o] = at[o] % CODE.length > 0;
            const counts = new Set<Put>();
            for (let p: Put | undefined = now; p; p = p.from) counts.add(p);
            const gone = (who: Who) => puts.filter(p => p.who === who && !counts.has(p)).map(p => p.loop);
            next.lost = { A: gone('A'), B: gone('B') };
        }
        at[w]++;
        frames.push(next);
    }
    const { n } = frames[frames.length - 1];
    const turns = switches(way);
    const over = l.most !== undefined && turns > l.most;
    const won = whole(way) && n === l.want && !over;
    const says = won
        ? l.learnt
        : !last
          ? `系统每次都在程序写回结果之后才切换，没有一次加 1 丢失，N 因此为 ${n}。`
          : over && n <= l.want
            ? `N 的最终值为 ${n}，然而系统切换了 ${turns} 次，超过了 ${l.most} 次的限度。`
            : `程序 ${last.who} 读出 ${last.read}，后来写回 ${last.wrote}，抹去程序 ${other(last.who)} 的 ${last.wiped} 次加 1。${last.then ? `此后的 ${last.then} 次加 1 全部保留` : '两个程序此后不再加 1'}，N 因此为 ${n}。`;
    return { frames, won, says };
}
