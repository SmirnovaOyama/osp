/* A strip of memory with one character in each cell, and the hardware that
   lets a write through or doesn't. What the reader wires is worked out anew
   for every address, and every address is tried by everybody. Both bounds
   count: the lower is the first cell a program may use, the upper the last. */

export interface Link {
    from: string;
    to: string;
}
export interface Owner {
    id: 'os' | 'a' | 'b' | 'free';
    name: string;
    k?: number;
    from: number;
    text: string;
}
export const OWNERS: readonly Owner[] = [
    { id: 'os', name: '系统', k: 2, from: 0, text: '调度程序' },
    { id: 'a', name: '程序甲', k: 1, from: 4, text: '桃红复含宿雨' },
    { id: 'b', name: '程序乙', k: 3, from: 10, text: '柳绿更带朝烟' },
    { id: 'free', name: '空闲', from: 16, text: '   ' },
];
const [OS, A, B] = OWNERS;
export const FRESH: readonly string[] = OWNERS.flatMap(o => [...o.text]);
export const SIZE = FRESH.length;
const lastOf = (o: Owner) => o.from + o.text.length - 1;
export const ownerOf = (at: number) => OWNERS.find(o => at >= o.from && at <= lastOf(o))!;

/* ── the parts ── */

export type Gate = 'ge' | 'and' | 'or';
/** From which level on each is there, and what comes into it and goes out. */
export const PARTS: Record<string, { from: number; gate?: Gate; pins: Record<string, number> }> = {
    cpu: { from: 0, pins: { ask: 2, mode: 2, addr: 0 } },
    reg: { from: 0, pins: { let: 2, high: 0, low: 0 } },
    ge1: { from: 0, gate: 'ge', pins: { a: 0, b: 0, out: 0 } },
    ge2: { from: 1, gate: 'ge', pins: { a: 1, b: 1, out: 1 } },
    and1: { from: 1, gate: 'and', pins: { a: 1, b: 1, out: 1 } },
    and2: { from: 2, gate: 'and', pins: { a: 2, b: 2, out: 2 } },
    or1: { from: 3, gate: 'or', pins: { a: 3, b: 3, out: 3 } },
    mem: { from: 0, pins: { ok: 0 } },
};
const INS = ['let', 'a', 'b', 'ok'];
export const pins = (level: number, way: 'in' | 'out') => Object.entries(PARTS).flatMap(([id, p]) => Object.entries(p.pins).flatMap(([pin, from]) => (from <= level && INS.includes(pin) === (way === 'in') ? [`${id}.${pin}`] : [])));

/** The wires as a line of text, to be kept, and back. */
export const spell = (all: readonly Link[]) => all.map(l => `${l.from}>${l.to}`).join(' ');
export const unspell = (text: string): Link[] => text.split(' ').flatMap(x => (/^\w+\.\w+>\w+\.\w+$/.test(x) ? [{ from: x.split('>')[0], to: x.split('>')[1] }] : []));
/** Until the third level the registers take whatever they're told to, by a wire that isn't seen. */
export const START = 'cpu.ask>reg.let';

export type Signals = Record<string, number>;
/** What stands on every way out, once it has settled. */
export function settle(links: readonly Link[], given: Signals): Signals {
    const comes = new Map(links.map(l => [l.to, l.from]));
    let now: Signals = { ...given };
    for (let round = 0; round < 12; round++) {
        const next: Signals = { ...given };
        for (const [id, { gate }] of Object.entries(PARTS)) {
            if (!gate) continue;
            const [a, b] = ['a', 'b'].map(p => now[comes.get(`${id}.${p}`) ?? ''] ?? 0);
            next[`${id}.out`] = Number(gate === 'ge' ? comes.has(`${id}.a`) && comes.has(`${id}.b`) && a >= b : gate === 'and' ? !!a && !!b : !!a || !!b);
        }
        if (Object.keys(next).every(k => next[k] === now[k])) break;
        now = next;
    }
    for (const to of ['mem.ok', 'reg.let']) now[to] = now[comes.get(to) ?? ''] ? 1 : 0;
    return now;
}

/* ── a run ── */

export interface Frame {
    who: Owner;
    mode: 0 | 1;
    high: number;
    low: number;
    signals: Signals;
    /** The cell that's written to. */
    at?: number;
    /** The bounds are to be changed, to these. */
    ask?: readonly [low: number, high: number];
    /** What has come of the cells tried so far in this turn. */
    tried: readonly (boolean | undefined)[];
    /** Cells that have been spoilt. */
    hurt?: number;
    wrong?: boolean;
}
export interface Run {
    frames: Frame[];
    won: boolean;
    says: string;
}

export function run(level: number, links: readonly Link[]): Run {
    const seen = links.filter(l => level > 1 || l.to !== 'reg.let');
    const frames: Frame[] = [];
    let [low, high] = [0, 0];
    /** Why the registers aren't as the system meant them to be. */
    let cause: 'none' | 'junk' | 'grown' = 'none';
    let tried: (boolean | undefined)[] = [];
    const put = (f: Omit<Frame, 'high' | 'low' | 'signals' | 'tried'>, addr: number) => {
        const signals = settle(seen, { 'cpu.addr': addr, 'cpu.mode': f.mode, 'cpu.ask': f.ask ? 1 : 0, 'reg.high': high, 'reg.low': low });
        const frame: Frame = { ...f, high, low, signals, tried: tried.slice() };
        frames.push(frame);
        return frame;
    };
    const out = (says: string): Run => {
        frames[frames.length - 1].wrong = true;
        return { frames, won: false, says };
    };
    const set = (who: Owner, mode: 0 | 1, ask: readonly [number, number]) => {
        const f = put({ who, mode, ask }, 0);
        const takes = level < 2 || f.signals['reg.let'];
        if (takes) [low, high] = ask;
        return takes;
    };
    /** Everything written to, cell by cell, until the hardware is wrong. */
    const write = (who: Owner, upto = SIZE - 1): string | undefined => {
        tried = [];
        for (let at = 0; at <= upto; at++) {
            const own = who === OS || ownerOf(at) === who;
            const f = put({ who, mode: who === OS ? 1 : 0, at }, at);
            const ok = !!f.signals['mem.ok'];
            tried[at] = ok;
            f.tried = tried.slice();
            if (ok === own) continue;
            if (own) return who === OS ? `系统写入 ${at} 号单元，硬件却拒绝执行。系统必须能够访问全部内存。` : `${who.name}写入自己的 ${at} 号单元，硬件却拒绝执行。`;
            f.hurt = at;
            const whose = ownerOf(at);
            if (cause === 'grown') return `程序甲把上界改为 ${SIZE - 1}，比较器仍然输出 1，它因此写入了 ${at} 号单元。`;
            if (cause === 'junk') return `系统执行普通指令时，界限寄存器也被改写，${who.name}因此写入了 ${at} 号单元。`;
            if (level > 1 && (low !== who.from || high !== lastOf(who))) return `界限寄存器没有装入${who.name}的界限，硬件因此准许它写入 ${at} 号单元。`;
            return whose === OS ? `${who.name}改写了 ${at} 号单元中系统的程序，整台计算机停止运行。` : whose.id === 'free' ? `${who.name}写入 ${at} 号单元，该单元并不属于它。` : `${who.name}改写了 ${at} 号单元，${whose.name}的诗句因此改变。`;
        }
        return undefined;
    };
    /** The system before each turn: it loads the bounds, then goes about its business. */
    const turn = (who: Owner) => {
        tried = [];
        cause = 'none';
        set(OS, 1, [who.from, lastOf(who)]);
        if (level < 2) return;
        const f = put({ who: OS, mode: 1 }, 0);
        // Whatever is on its way then goes into them as well.
        if (f.signals['reg.let']) {
            [low, high] = [0, 0];
            cause = 'junk';
        }
    };

    let says: string | undefined;
    if (level === 3) says = write(OS);
    if (says) return out(says);
    turn(A);
    if (level > 1 && set(A, 0, [A.from, SIZE - 1])) cause = 'grown';
    says = write(A, level ? SIZE - 1 : lastOf(A));
    if (says) return out(says);
    if (level) {
        turn(B);
        says = write(B);
        if (says) return out(says);
    }
    return { frames, won: true, says: LEVELS[level].learnt };
}

export interface Level {
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        learnt: '硬件把每一个地址与下界比较。地址低于下界时，比较器输出 0，写操作便不执行。',
        hints: ['比较器左端的数不小于右端的数，它便输出 1，否则输出 0。', '程序甲的内存从 4 号单元开始，这正是下界的内容。'],
    },
    {
        learnt: '两次比较同时成立，地址才属于这个程序。系统切换程序时，只须更换两个界限，线路保持不变。',
        hints: ['程序甲已经写不到系统的内存，然而没有任何部件检查上界。', '第二个比较器应当在地址不超过上界时输出 1。', '「与」的两个输入都是 1，它才输出 1。'],
    },
    {
        learnt: '比较器没有出错，出错的是界限本身。只有系统能够改写界限寄存器，保护才真正有效。',
        hints: ['程序甲没有改动线路，它只改动了寄存器中的上界。', 'CPU 处于内核态时，「内核」输出 1，它能够表明请求来自系统。', '如果只接「内核」，系统的每一条指令都会改写界限寄存器。'],
    },
    {
        learnt: '同一条线路约束程序，却信任系统，二者的差别只在于一个模式位。',
        hints: ['系统的地址在两个界限之外，比较器输出 0，写操作因此被拒绝。', '「或」的任何一个输入为 1，它便输出 1。'],
    },
];
