/* A few statements, and arrows from each to whatever has to wait for it.
   Nothing else holds a statement back: every order the arrows allow is tried,
   and one that spoils the result is shown. First what follows from the data.
   Then six statements in which two sums that have nothing to do with one
   another share the variable t. After that the reader may give a variable
   another name wherever it stands, one place at a time. */

type Operand = string | number;
export interface Statement {
    id: string;
    /** What it writes, and what it reads. */
    to: string;
    l: string;
    op: '+' | '×';
    r: Operand;
}
/** From the statement that has to be over to the one that waits for it. */
export interface Arrow {
    from: string;
    to: string;
}
/** A place in the program: which statement, and what it writes (0) or reads (1, 2). */
export type Spot = `${string}.${0 | 1 | 2}`;

const lines = (...all: string[]): Statement[] =>
    all.map((line, i) => {
        const [to, , l, op, r] = line.split(' ');
        return { id: `S${i + 1}`, to, l, op: op as '+' | '×', r: /^\d+$/.test(r) ? Number(r) : r };
    });

export interface Level {
    program: readonly Statement[];
    first: Readonly<Record<string, number>>;
    /** The variable that counts, and in how many steps it has to be there. */
    out: string;
    steps: number;
    /** How many arrows there may be, and how many variables. */
    arrows?: number;
    variables?: number;
    /** The memory that's drawn. */
    cells: readonly string[];
    /** What each name can be changed into, in the order in which they come up. */
    names: Readonly<Record<string, readonly string[]>>;
    learnt: string;
    hints: readonly string[];
}
const SIX = lines('t = x + 1', 'a = t × 2', 't = y + 1', 'b = t × 3', 'c = b + 2', 'x = a + c');
const SHARED = { program: SIX, first: { x: 1, y: 4 }, out: 'x' };
export const LEVELS: readonly Level[] = [
    {
        program: lines('a = x + 2', 'b = y + 4', 'c = a + b', 'd = c + b'),
        first: { x: 1, y: 2 },
        out: 'd',
        steps: 3,
        arrows: 3,
        cells: ['x', 'y', 'a', 'b', 'c', 'd'],
        names: {},
        learnt: '先后关系可以传递：S2 先于 S3，S3 先于 S4，S2 便必然先于 S4，前趋图不必再为二者画出箭头。',
        hints: ['S3 读取 a 和 b，S4 读取 c 和 b。', 'S1 与 S2 互不使用对方的结果，可以在同一步中执行。', 'S4 也需要 S2 的结果，然而 S3 完成之时，S2 必然早已完成。'],
    },
    {
        ...SHARED,
        steps: 5,
        cells: ['x', 'y', 't', 'a', 'b', 'c'],
        names: {},
        learnt: 'S1、S2 与 S3、S4 两组计算只因共用 t 而不能重叠。无论哪一组先使用 t，结果都正确，步数却不相同。',
        hints: ['S1 和 S3 写入同一个变量 t，后写入的数据覆盖先写入的数据。', 'S5 不使用 t，它可以与使用 t 的语句同时执行。', 'S1、S2 是一组计算，S3、S4 是另一组。两组使用 t 的先后可以调换，x 的结果不会改变。'],
    },
    {
        ...SHARED,
        steps: 4,
        cells: ['x', 'y', 't', 'u', 'a', 'b', 'c'],
        names: { t: ['t', 'u'] },
        learnt: 'S1 与 S2 的先后来自数据的传递，无法消除。两组计算的先后只来自共用的 t，变量一经分开，这种先后便随之消失。',
        hints: ['两组计算不能重叠，只因为它们使用同一个 t。', '一条语句写入变量，另一条语句读取它，二者必须使用同一个名称。', '两组计算各有自己的变量之后，它们之间便不再需要箭头。'],
    },
    {
        ...SHARED,
        steps: 4,
        variables: 2,
        cells: ['x', 'y', 't', 'a', 'b', 'c'],
        names: { t: ['t', 'x', 'y'], a: ['a', 'x', 'y'], b: ['b', 'x', 'y'], c: ['c', 'x', 'y'] },
        learnt: 'S1 读取 x 之后，再没有语句需要 x 的旧值，x 便可以存放新的结果。变量能否重用，取决于旧值是否仍有用处。',
        hints: ['t、a、b、c 都只存放中间结果，它们不必各占一个变量。', '一条语句可以读取某个变量，再把结果写回同一个变量。', 'x 的初值只由 S1 读取，y 的初值只由 S3 读取。'],
    },
];

/* ── what the reader makes, as text ── */

export const same = (a: Arrow, b: Arrow) => a.from === b.from && a.to === b.to;
export const spell = (arrows: readonly Arrow[]) => arrows.map(a => `${a.from}>${a.to}`).join(' ');
export function unspell(level: number, text: string): Arrow[] {
    const known = (id: string) => LEVELS[level].program.some(s => s.id === id);
    return text.split(' ').flatMap(x => {
        const [from, to] = x.split('>');
        return from !== to && known(from) && known(to) ? [{ from, to }] : [];
    });
}

const at = (s: Statement, n: 0 | 1 | 2): Operand => (n === 0 ? s.to : n === 1 ? s.l : s.r);
/** What a place can be called. What's read at first and what comes out in the end keep their names. */
export function choices(level: number, s: Statement, n: 0 | 1 | 2): readonly string[] | undefined {
    return LEVELS[level].names[at(s, n)];
}
/** The program with the names that the reader has given: `S3.0=u S4.1=u`. */
export function renamed(level: number, text: string): Statement[] {
    const given = new Map(text.split(' ').map(x => x.split('=') as [string, string]));
    return LEVELS[level].program.map(s => {
        const name = (n: 0 | 1 | 2) => {
            const to = given.get(`${s.id}.${n}`);
            return to !== undefined && choices(level, s, n)?.includes(to) ? to : at(s, n);
        };
        return { ...s, to: String(name(0)), l: String(name(1)), r: name(2) };
    });
}
/** The next name for one place, and for no other. */
export function rename(level: number, text: string, id: string, n: 0 | 1 | 2): string {
    const s = LEVELS[level].program.find(x => x.id === id)!;
    const now = at(renamed(level, text).find(x => x.id === id)!, n);
    const all = choices(level, s, n);
    if (!all) return text;
    const next = all[(all.indexOf(String(now)) + 1) % all.length];
    const spot: Spot = `${id}.${n}`;
    const rest = text.split(' ').filter(x => x && !x.startsWith(`${spot}=`));
    return (next === at(s, n) ? rest : [...rest, `${spot}=${next}`]).join(' ');
}

/* ── what the arrows say ── */

/** The arrows followed from one to the other, both ends included. */
export function path(arrows: readonly Arrow[], from: string, to: string): string[] | undefined {
    const ways = [[from]];
    const seen = new Set<string>();
    for (const way of ways)
        for (const a of arrows) {
            if (a.from !== way[way.length - 1]) continue;
            if (a.to === to) return [...way, to];
            if (seen.has(a.to)) continue;
            seen.add(a.to);
            ways.push([...way, a.to]);
        }
    return undefined;
}
const free = (p: readonly Statement[], arrows: readonly Arrow[], done: readonly string[]) => p.filter(s => !done.includes(s.id) && arrows.every(a => a.to !== s.id || done.includes(a.from))).map(s => s.id);
/** Every order they allow. */
export function orders(p: readonly Statement[], arrows: readonly Arrow[]): string[][] {
    const out: string[][] = [];
    const go = (done: string[]) => {
        if (done.length === p.length) return void out.push(done);
        for (const id of free(p, arrows, done)) go([...done, id]);
    };
    go([]);
    return out;
}
/** Whoever has everything before it done starts at once, together with the others. */
export function together(p: readonly Statement[], arrows: readonly Arrow[]): string[][] {
    const out: string[][] = [];
    for (;;) {
        const now = free(p, arrows, out.flat());
        if (!now.length) return out;
        out.push(now);
    }
}
/** A longest way through the arrows. */
function longest(p: readonly Statement[], arrows: readonly Arrow[]): string[] {
    const steps = together(p, arrows);
    const way = [steps[steps.length - 1][0]];
    for (let i = steps.length - 2; i >= 0; i--) way.unshift(steps[i].find(id => arrows.some(a => a.from === id && a.to === way[0]))!);
    return way;
}

/* ── what comes of it ── */

/** A name without a value in it hasn't been written yet. */
export type Memory = Readonly<Record<string, number | undefined>>;
const work = (s: Statement, l?: number, r?: number) => (l === undefined || r === undefined ? undefined : s.op === '+' ? l + r : l * r);
const read = (m: Memory, o: Operand) => (typeof o === 'number' ? o : m[o]);
const step = (m: Memory, s: Statement): Memory => ({ ...m, [s.to]: work(s, read(m, s.l), read(m, s.r)) });

interface Source {
    /** Who worked it out; nobody, if it was there at first. */
    by?: string;
    value: number;
}
/** What every place that reads should find: as in the program from top to bottom, before any name was changed. */
const SOURCES = LEVELS.map(({ program, first }) => {
    let m: Memory = first;
    const by: Record<string, string> = {};
    const out: Record<string, Source> = {};
    for (const s of program) {
        for (const n of [1, 2] as const) {
            const o = at(s, n);
            if (typeof o === 'string') out[`${s.id}.${n}`] = { by: by[o], value: m[o]! };
        }
        m = step(m, s);
        by[s.to] = s.id;
    }
    return out;
});
export const WANT = LEVELS.map(({ program, first, out }) => program.reduce(step, first as Memory)[out]!);
/** Whether `to` works with what `from` has worked out. */
export const feeds = (level: number, from: string, to: string) => ([1, 2] as const).some(n => SOURCES[level][`${to}.${n}`]?.by === from);
/** A variable that one of them writes and the other uses. */
export const shared = (a: Statement, b: Statement): string | undefined => (b.to === a.to || b.l === a.to || b.r === a.to ? a.to : a.l === b.to || a.r === b.to ? b.to : undefined);

interface Wrong {
    /** Where in the order, and which variable. */
    at: number;
    name: string;
    says: string;
}
/** The first statement in an order that finds what it shouldn't. */
function wrong(level: number, p: readonly Statement[], order: readonly string[]): Wrong | undefined {
    const { first, out } = LEVELS[level];
    let m: Memory = first;
    const by: Record<string, string> = {};
    for (const [i, id] of order.entries()) {
        const s = p.find(x => x.id === id)!;
        for (const n of [1, 2] as const) {
            const want = SOURCES[level][`${id}.${n}`];
            const name = at(s, n);
            if (!want || typeof name === 'number') continue;
            const got = m[name];
            if (got === want.value) continue;
            const maker = p.find(x => x.id === want.by);
            const early = maker && !order.slice(0, i).includes(maker.id);
            const says = early
                ? `${maker.id} 尚未执行，${id} 已经读取 ${name}，${got === undefined ? `而 ${name} 没有值` : `得到 ${got}，而不是 ${want.value}`}。`
                : maker && maker.to !== name
                  ? `${maker.id} 把 ${want.value} 写入 ${maker.to}，${id} 却读取 ${name}，${got === undefined ? `而 ${name} 没有值` : `得到 ${got}`}。`
                  : `${by[name]} 在 ${id} 之前改写了 ${name}，${id} 因此读到 ${got ?? '无效的值'}，而不是 ${want.value}。`;
            return { at: i, name, says };
        }
        m = step(m, s);
        by[s.to] = id;
    }
    if (m[out] !== WANT[level]) return { at: order.indexOf(by[out]), name: out, says: `${by[out]} 在 ${p[p.length - 1].id} 之后又改写了 ${out}。` };
}

export interface Frame {
    memory: Memory;
    done: readonly string[];
    /** At work: it has read its variables, and hasn't written yet. */
    busy: readonly string[];
}
export interface Run {
    /** What's executed at each step: several at once only when nothing can go wrong. */
    steps: string[][];
    /** The first is how things stand before any of it. */
    frames: Frame[];
    won: boolean;
    says: string;
    /** How many orders the arrows allow, and how many of them come out right. */
    orders: number;
    right: number;
    /** Who found what it shouldn't, and where. */
    slip?: { id: string; name: string };
    /** Arrows to be pointed at: a ring, one too many, one that takes a step. */
    blame: Arrow[];
}

const links = (way: readonly string[]) => way.slice(1).map((to, i): Arrow => ({ from: way[i], to }));
export const variables = (p: readonly Statement[]) => [...new Set(p.flatMap(s => [s.to, s.l, s.r]))].filter((o): o is string => typeof o === 'string');
const HAN = ['零', '一', '两', '三', '四', '五', '六'];

/** Each step in two frames: everything at work reads, then everything writes. */
function film(level: number, p: readonly Statement[], steps: readonly string[][]): Frame[] {
    const frames: Frame[] = [{ memory: LEVELS[level].first, done: [], busy: [] }];
    for (const ids of steps) {
        const { memory, done } = frames[frames.length - 1];
        const now = p.filter(s => ids.includes(s.id));
        const wrote = Object.fromEntries(now.map(s => [s.to, step(memory, s)[s.to]]));
        frames.push({ memory, done, busy: ids }, { memory: { ...memory, ...wrote }, done: [...done, ...ids], busy: [] });
    }
    return frames;
}

export function judge(level: number, arrows: readonly Arrow[], names = ''): Run {
    const l = LEVELS[level];
    const p = renamed(level, names);
    const want = WANT[level];
    const all = orders(p, arrows);
    const base = { won: false, orders: all.length, right: 0, blame: [] as Arrow[] };
    const make = (steps: string[][], more: Partial<Run> & { says: string }): Run => ({ ...base, steps, frames: film(level, p, steps), ...more });

    if (!all.length) {
        const way = p.map(s => path(arrows, s.id, s.id)).filter(w => w !== undefined).sort((a, b) => a.length - b.length)[0];
        const steps = together(p, arrows).flat().map(id => [id]);
        return make(steps, { blame: links(way), says: `${way.join('→')} 构成环路。环路上的语句互相等待，没有一条能够开始，${l.out} 因此得不到正确的结果。` });
    }
    const spoilt = all.flatMap(order => {
        const w = order.reduce((m, id) => step(m, p.find(s => s.id === id)!), l.first as Memory)[l.out] !== want ? wrong(level, p, order) : undefined;
        return w ? [{ order, w }] : [];
    });
    const right = all.length - spoilt.length;
    if (spoilt.length) {
        // The one that goes wrong first; of those, the one nearest to the program.
        const { order, w } = spoilt.reduce((a, b) => (b.w.at < a.w.at ? b : a));
        const made = make(order.map(id => [id]), { right, slip: { id: order[w.at], name: w.name }, says: '' });
        const got = made.frames[made.frames.length - 1].memory[l.out];
        return { ...made, says: `${w.says}${got === undefined ? `${l.out} 因此无法算出。` : `${l.out} 最终等于 ${got}，而不是 ${want}。`}` };
    }
    const steps = together(p, arrows);
    const fair = `${l.out} 始终等于 ${want}`;
    if (steps.length > l.steps) {
        const by = (id: string) => p.find(s => s.id === id)!;
        const idle = links(longest(p, arrows)).filter(a => !feeds(level, a.from, a.to));
        const a = idle.find(x => !shared(by(x.from), by(x.to))) ?? idle[0];
        const v = shared(by(a.from), by(a.to));
        return make(steps, { right, blame: [a], says: `${fair}，执行却需要${HAN[steps.length]}步。${a.to} 等待 ${a.from}，${v ? `只因为二者共用变量 ${v}` : '然而二者没有共用任何变量'}。` });
    }
    if (l.arrows !== undefined && arrows.length > l.arrows) {
        const rest = (a: Arrow) => arrows.filter(b => !same(a, b));
        const a = arrows.find(x => path(rest(x), x.from, x.to))!;
        return make(steps, { right, blame: [a], says: `${fair}，箭头却多于${HAN[l.arrows]}支。${path(rest(a), a.from, a.to)!.join('→')} 已经规定了 ${a.from} 与 ${a.to} 的先后。` });
    }
    const used = variables(p);
    const more = l.cells.filter(v => used.includes(v) && !(v in l.first));
    if (l.variables !== undefined && more.length) return make(steps, { right, says: `${fair}，执行也只需要${HAN[steps.length]}步，然而程序仍然使用变量 ${more.join('、')}。` });
    return make(steps, { right, won: true, says: l.learnt });
}
