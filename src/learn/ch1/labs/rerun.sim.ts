/* Two processes share x. Each waits for its own device before every statement,
   so that nobody can tell how their statements will interleave. First the
   reader is the one who sets the devices' speeds; from then on it's the other
   way round: the reader draws arrows (this one waits for that one), and every
   order the arrows allow is tried. */

export interface Statement {
    id: string;
    who: 0 | 1;
    op: '+' | '×';
    by: number;
}
/** From the statement that has to be over to the one that waits for it. */
export interface Arrow {
    from: string;
    to: string;
}
export const NAMES = ['甲', '乙'] as const;
export const DEVICES = ['键盘', '磁盘'] as const;

const program = (a: string, b: string): Statement[] => [a, b].flatMap((all, who) => all.split(' ').map((s, i) => ({ id: `${'ab'[who]}${i + 1}`, who: who as 0 | 1, op: s[0] as '+' | '×', by: Number(s[1]) })));

export interface Level {
    program: readonly Statement[];
    want: number;
    /** How many arrows are enough; none can be drawn in the first level. */
    most: number;
    learnt: string;
    hints: readonly string[];
}
const FIRST = program('+1 +1 +1 +1', '×2 ×2 ×2');
export const LEVELS: readonly Level[] = [
    {
        program: FIRST,
        want: 22,
        most: 0,
        learnt: '程序没有改动，设备的快慢却决定了语句的次序，从而决定了结果。进程的速度不可预知，这样的结果也就无法保证。',
        hints: ['每条加法所加的 1，都会被随后的每一条乘法加倍。', '每条加法对结果的贡献只能是 8、4、2、1 之一。', '四个贡献之和等于 22 时，语句的次序只有一种。'],
    },
    {
        program: FIRST,
        want: 32,
        most: 1,
        learnt: '进程内部的次序会传递约束。第四条加法先于第一条乘法，十二对语句的先后便全部确定。',
        hints: ['x 等于 32 时，每一条加法都经过三次加倍。', '同一进程的语句依次执行，后一条完成时，前面各条必然已经完成。'],
    },
    {
        program: FIRST,
        want: 22,
        most: 5,
        learnt: '次序每从一个进程转到另一个进程，都需要一次同步。两个进程的速度仍然不可预知，x 的结果却已经确定。',
        hints: ['x 等于 22 的次序只有一种，它在第一关中已经出现。', '一支箭头只能使一个进程等待，另一个进程仍然可能执行得过早。', '次序从一个进程转到另一个进程时，后者应当等待前者。'],
    },
    {
        program: program('+3 ×2 +2 +1', '×2 ×2 +1'),
        want: 16,
        most: 3,
        learnt: '加法可以与加法互换次序，乘法可以与乘法互换次序，x 不变。同步只需约束影响结果的次序，不必约束全部次序。',
        hints: ['x 等于 16 时，最初所加的 3 恰好经过两次加倍。', '相邻的两条加法交换次序，x 不变；相邻的两条乘法也是如此。', '进程内部的次序会传递约束，一支箭头因此可以代替两支。'],
    },
];

/* ── orders ── */

/** Which process goes, step by step. */
export type Order = readonly (0 | 1)[];
type Done = readonly [number, number];

export const lane = (p: readonly Statement[], who: 0 | 1) => p.filter(s => s.who === who);
/** The statements of an order, in that order. */
export function spelt(p: readonly Statement[], order: Order): Statement[] {
    const next = [0, 0];
    return order.map(who => lane(p, who)[next[who]++]);
}
/** x after each of its steps. */
export function values(p: readonly Statement[], order: Order): number[] {
    let x = 0;
    return spelt(p, order).map(s => (x = s.op === '+' ? x + s.by : x * s.by));
}
export const result = (p: readonly Statement[], order: Order) => values(p, order).at(-1) ?? 0;

const place = (p: readonly Statement[], id: string) => {
    const s = p.find(x => x.id === id)!;
    return { who: s.who, i: lane(p, s.who).indexOf(s) };
};
/** An arrow in words. */
export function told(p: readonly Statement[], { from, to }: Arrow): string {
    const [f, t] = [from, to].map(id => `${NAMES[place(p, id).who]}的第 ${place(p, id).i + 1} 条`);
    return `从${f}指向${t}的箭头`;
}
/** The arrows that hold back what a process would run next. */
export function holding(p: readonly Statement[], arrows: readonly Arrow[], done: Done, who: 0 | 1): Arrow[] {
    const next = lane(p, who)[done[who]];
    return next
        ? arrows.filter(a => {
              const f = place(p, a.from);
              return a.to === next.id && f.i >= done[f.who];
          })
        : [];
}
/** Every order that the arrows allow. */
export function orders(p: readonly Statement[], arrows: readonly Arrow[] = []): Order[] {
    const out: Order[] = [];
    const size = [lane(p, 0).length, lane(p, 1).length];
    const go = (done: Done, order: Order) => {
        if (order.length === p.length) return void out.push(order);
        for (const who of [0, 1] as const) if (done[who] < size[who] && !holding(p, arrows, done, who).length) go([done[0] + (who ? 0 : 1), done[1] + who], [...order, who]);
    };
    go([0, 0], []);
    return out;
}
const count = (order: Order): Done => [order.filter(w => !w).length, order.filter(w => w).length];

const wanted = LEVELS.map(l => orders(l.program).filter(o => result(l.program, o) === l.want));
/** The step after which x can't become what it should any more. */
export function slip(level: number, order: Order): number | undefined {
    const at = order.findIndex((_, i) => !wanted[level].some(good => order.slice(0, i + 1).every((w, j) => good[j] === w)));
    return at < 0 ? undefined : at;
}
/** What had been done by the other one when that step was taken. */
function blame(order: Order, at: number): string {
    const who = order[at];
    const done = count(order.slice(0, at));
    const other = done[who ? 0 : 1];
    return `${NAMES[who]}执行第 ${done[who] + 1} 条语句时，${NAMES[who ? 0 : 1]}${other ? `只执行了 ${other} 条` : '尚未执行任何语句'}`;
}

/* ── the speeds are the reader's ── */

export const [LEAST, MOST] = [3, 8];
/** Every wait, 甲's first; the statement itself takes no time worth drawing. */
export const START = '7777555';
export const waits = (text: string): number[] => (/^[3-8]{7}$/.test(text) ? text : START).split('').map(Number);
export const END = MOST * 4;

/** When each statement is run. */
export function times(w: readonly number[]): number[] {
    return w.map((_, i) => w.slice(i < 4 ? 0 : 4, i + 1).reduce((a, b) => a + b, 0));
}
/** Statement `i` moved to `t`, as far as its own wait allows: those after it move along. */
export function moved(w: readonly number[], i: number, t: number): number[] {
    const before = i === 0 || i === 4 ? 0 : times(w)[i - 1];
    return w.map((v, j) => (j === i ? Math.max(LEAST, Math.min(MOST, Math.round(t) - before)) : v));
}

export interface Timed {
    order: Order;
    /** When each step of the order is taken. */
    at: number[];
    end: number;
    won: boolean;
    slip?: number;
    says: string;
}
export function timed(w: readonly number[]): Timed {
    const l = LEVELS[0];
    // Ready at the same time, 甲 stands in front.
    const all = times(w).map((t, i) => ({ t, who: (i < 4 ? 0 : 1) as 0 | 1 })).sort((a, b) => a.t - b.t || a.who - b.who);
    const order = all.map(s => s.who);
    const at = all.map(s => s.t);
    const x = result(l.program, order);
    const wrong = slip(0, order);
    if (wrong === undefined) return { order, at, end: at[at.length - 1], won: true, says: l.learnt };
    const tie = order[wrong] === 0 && all.some(s => s.who === 1 && s.t === at[wrong]);
    const why = tie ? `第 ${at[wrong]} ms，两个进程同时结束等待，CPU 先执行甲的语句。` : `第 ${at[wrong]} ms，${blame(order, wrong)}。`;
    return { order, at, end: at[at.length - 1], won: false, slip: wrong, says: `${why}x 最终等于 ${x}，而不是 ${l.want}。` };
}

/* ── the arrows are the reader's ── */

export const same = (a: Arrow, b: Arrow) => a.from === b.from && a.to === b.to;
/** Arrows as a line of text, to be kept, and back again. */
export const spell = (arrows: readonly Arrow[]) => arrows.map(a => `${a.from}>${a.to}`).join(' ');
export const unspell = (text: string): Arrow[] =>
    text.split(' ').flatMap(x => {
        const [from, to] = x.split('>');
        return /^(a[1-4]|b[1-3])>(a[1-4]|b[1-3])$/.test(x) && from !== to ? [{ from, to }] : [];
    });

export interface Tried {
    /** The order that's shown. Where the arrows go round in a ring it ends early. */
    order: Order;
    /** Everything x can come to. */
    values: number[];
    /** How many orders are left. */
    left: number;
    won: boolean;
    stuck: boolean;
    slip?: number;
    says: string;
}
const HAN = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'];
/** What they do when both hurry, 乙 before 甲: what an arrow holds back is seen to wait. */
function hurried(p: readonly Statement[], arrows: readonly Arrow[]): Order {
    let order: Order = [];
    for (;;) {
        const done = count(order);
        const who = ([1, 0] as const).find(w => done[w] < lane(p, w).length && !holding(p, arrows, done, w).length);
        if (who === undefined) return order;
        order = [...order, who];
    }
}
export function tried(level: number, arrows: readonly Arrow[]): Tried {
    const { program: p, want, most, learnt } = LEVELS[level];
    const all = orders(p, arrows);
    if (!all.length) {
        const order = hurried(p, arrows);
        const done = count(order);
        const names = ([0, 1] as const).flatMap(who => {
            const a = holding(p, arrows, done, who)[0];
            if (!a) return [];
            const f = place(p, a.from);
            return [`${NAMES[who]}的第 ${done[who] + 1} 条语句等待${f.who === who ? '其后' : NAMES[f.who]}的第 ${f.i + 1} 条`];
        });
        return { order, values: [], left: 0, won: false, stuck: true, says: `${names.join('，')}。${names.length > 1 ? '两个进程都' : '该进程'}无法继续，x 停在 ${values(p, order).at(-1) ?? 0}。` };
    }
    const found = [...new Set(all.map(o => result(p, o)))].sort((a, b) => a - b);
    const bad = all.filter(o => result(p, o) !== want).map(order => ({ order, at: slip(level, order)!, off: Math.abs(result(p, order) - want) }));
    if (bad.length) {
        // The one that goes wrong first, and of those the one that ends farthest off.
        const { order, at } = bad.reduce((a, b) => (b.at - a.at || a.off - b.off) < 0 ? b : a);
        const x = result(p, order);
        const more = found.length > 1 ? `x 最终等于 ${x}。设备的快慢可以使 x 得到 ${found.length} 种不同的值。` : `无论设备快慢，x 始终等于 ${x}，而不是 ${want}。`;
        return { order, values: found, left: all.length, won: false, stuck: false, slip: at, says: `${blame(order, at)}。${more}` };
    }
    const order = hurried(p, arrows);
    const base = { order, values: found, left: all.length, stuck: false };
    if (arrows.length <= most) return { ...base, won: true, says: learnt };
    const idle = arrows.find(a => orders(p, arrows.filter(b => b !== a)).length === all.length);
    // None of them is idle, and yet fewer would do: they rule out orders that were right, or keep every one of those, which nobody asked for.
    const right = wanted[level].length;
    const why = idle ? `${told(p, idle)}没有增加任何约束。` : all.length < right ? `箭头只允许 ${all.length} 种次序，而得到 ${want} 的次序共有 ${right} 种。` : `箭头保留了全部 ${right} 种正确的次序，然而目标只要求结果始终正确。`;
    const over = `x 始终等于 ${want}，箭头却多于${HAN[most]}支。`;
    return { ...base, won: false, says: over + why };
}
