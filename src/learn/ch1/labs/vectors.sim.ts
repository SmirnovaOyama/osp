/* A processor whose wiring for an interrupt is the reader's. First only the
   table: which entry leads to which handler. Then all of it: what's put away
   before the handler begins, in which order, and what's brought back. The
   transfers are carried out one after another as they were connected, so what
   was forgotten, or done too late, shows in what the program prints. */

export interface Link {
    from: string;
    to: string;
}

/* ── the table ── */

export const TABLE = 100;
/** What each device calls itself with. They aren't in the order of the handlers. */
export const DEVICES = [
    { id: 'net', name: '网卡', number: 0, sends: '数据包' },
    { id: 'clock', name: '时钟', number: 1, sends: '时钟脉冲' },
    { id: 'keys', name: '键盘', number: 2, sends: '字符 `a`' },
] as const;
export const HANDLERS = [
    { id: 'keys', name: '键盘处理', at: 2000 },
    { id: 'net', name: '网卡处理', at: 2400 },
    { id: 'clock', name: '时钟处理', at: 2800 },
] as const;
type Dev = (typeof DEVICES)[number]['id'];

const TOOK: Record<Dev, Record<Dev, string>> = {
    keys: { keys: '', net: '键盘处理程序把数据包误作字符，屏幕上因此多出一个 `%`。', clock: '键盘处理程序没有取得字符，系统时间也没有增加。' },
    net: { net: '', keys: '网卡处理程序把字符 `a` 误作损坏的数据包，并且丢弃了它。', clock: '网卡处理程序没有取得数据包，系统时间也没有增加。' },
    clock: { clock: '', keys: '时钟处理程序增加了系统时间，字符 `a` 却没有被接收。', net: '时钟处理程序增加了系统时间，数据包却没有被接收。' },
};
/** Where a device's interrupt ends up, and what's wrong with that. */
export function answer(links: readonly Link[], dev: Dev): { cell: number; to?: Dev; says?: string } {
    const d = DEVICES.find(x => x.id === dev)!;
    const cell = TABLE + d.number;
    const to = links.find(l => l.from === `c${cell}.out`)?.to.split('.')[0] as Dev | undefined;
    if (!to) return { cell, says: `${d.name}的编号是 ${d.number}，CPU 读取 ${cell} 号单元，其中却没有任何入口地址。` };
    if (to === dev) return { cell, to };
    return { cell, to, says: `${d.name}的编号是 ${d.number}，${cell} 号单元却指向${HANDLERS.find(h => h.id === to)!.name}程序。${TOOK[to][dev]}` };
}

/* ── all of it ── */

export const BASE = 320;
/** Program 甲: what each line does to R. The last one prints it. */
export const LINES = ['= 4', '+ 6', '+ 9', '+ 3', '+ 8', '÷ 2', '印出'] as const;
const DO: ((r: number) => number)[] = [() => 4, r => r + 6, r => r + 9, r => r + 3, r => r + 8, r => r / 2];
export const RIGHT = 15;
const ENTRY = 2000;
const SECOND = 2400;
/** A handler: it needs R for itself, takes what the device has, and returns. */
export const HANDLER = ['R = 0', '接收', '返回'] as const;

export type Mode = 'user' | 'kernel';
type Value = number | Mode;
export interface Machine {
    pc: Value;
    mode: Value;
    r: Value;
    c1?: Value;
    c2?: Value;
    c3?: Value;
    stack: Value[];
}
export interface Frame {
    m: Machine;
    /** Which way things are going: into the handler, or back out of it. */
    way?: 'enter' | 'leave';
    /** The transfer that's being made, by its place in the reader's list. */
    link?: number;
    word?: string;
    /** An interrupt comes in front of this frame's line. */
    knock?: boolean;
    printed?: Value;
    /** How deep in handlers. */
    deep: number;
}
export interface Plan {
    enter: readonly Link[];
    leave: readonly Link[];
}
/** A plan as a line of text, to be kept, and back again. Without a stack its wires are left out. */
export const spell = (p: Plan) => [p.enter, p.leave].map(all => all.map(l => `${l.from}>${l.to}`).join(' ')).join('|');
export function unspell(text: string, stack: boolean): Plan {
    const [enter, leave] = [0, 1].map(i => (text.split('|')[i] ?? '').split(' ').flatMap(x => (/^[a-z0-9.]+>[a-z0-9.]+$/.test(x) && (stack || !x.includes('stack')) ? [{ from: x.split('>')[0], to: x.split('>')[1] }] : [])));
    return { enter, leave };
}
export type Verdict = 'ok' | 'unserved' | 'lost' | 'again' | 'sum' | 'mode' | 'nowhere';
export interface Run {
    frames: Frame[];
    verdict: Verdict;
    says: string;
    /** Before which line it was interrupted. */
    before: number;
}

export const shown = (v?: Value) => (v === undefined ? '—' : v === 'user' ? '用户态' : v === 'kernel' ? '内核态' : String(v));
const end = (key: string) => key.split('.')[0] as Exclude<keyof Machine, 'stack'> | 'stack' | 'vec';

const astray = (pc?: Value) => `PC 装入的内容是「${shown(pc)}」，它不是断点的地址，CPU 因此转到没有程序的位置。`;

/** 甲 run from its beginning, interrupted in front of line `before`; the handler, too, if `nested`. */
export function run(plan: Plan, before: number, nested = false): Run {
    let m: Machine = { pc: BASE, mode: 'user', r: 0, stack: [] };
    const frames: Frame[] = [];
    let deep = 0;
    const put = (more: Partial<Frame> = {}) => frames.push({ m: { ...m, stack: m.stack.slice() }, deep, ...more });
    const out = (verdict: Verdict, says: string): Run => ({ frames, verdict, says, before });
    let trouble: string | undefined;

    const move = (way: 'enter' | 'leave', entry: number) =>
        plan[way].forEach((l, i) => {
            const [from, to] = [end(l.from), end(l.to)];
            let v: Value | undefined;
            if (from === 'vec') v = entry;
            else if (from === 'stack') {
                v = m.stack[m.stack.length - 1];
                m = { ...m, stack: m.stack.slice(0, -1) };
            } else v = m[from] as Value | undefined;
            if (v === undefined) {
                trouble ??= from === 'stack' ? '栈已经没有内容，CPU 却仍从栈中取出数据。' : '';
                v = 0;
            }
            if (to === 'stack') m = { ...m, stack: [...m.stack, v] };
            else m = { ...m, [to]: v } as Machine;
            // The hardware goes over to kernel mode as it takes the handler's address.
            if (from === 'vec') m = { ...m, mode: 'kernel' };
            put({ way, link: i, word: shown(v) });
        });

    put();
    let came = 0;
    /** How often each line of a handler has come round since the last interrupt. */
    let round = new Map<number, number>();
    for (let n = 0; n < 70; n++) {
        const { pc } = m;
        const here = typeof pc === 'number' ? pc : -1;
        const due = came === 0 ? here === BASE + before : nested && came === 1 && deep > 0 && here === ENTRY + 1;
        if (due) {
            came++;
            round = new Map();
            put({ knock: true });
            const entry = came === 1 ? ENTRY : SECOND;
            move('enter', entry);
            if (m.pc !== entry) {
                const name = typeof m.pc === 'number' && m.pc >= BASE && m.pc < BASE + LINES.length;
                if (!name) return out('nowhere', astray(m.pc));
                return out('unserved', '中断到来之后，PC 没有装入处理程序的入口。CPU 继续执行程序甲，设备的数据没有被接收。');
            }
            deep++;
            put();
            continue;
        }
        if (here >= BASE && here < BASE + LINES.length) {
            const i = here - BASE;
            if (i === LINES.length - 1) {
                put({ printed: m.r });
                if (m.r !== RIGHT) return out('sum', `程序甲印出 ${shown(m.r)}，正确的结果是 ${RIGHT}。处理程序改写了 R，而程序甲的 R 没有恢复。`);
                if (m.mode !== 'user') return out('mode', `程序甲印出 ${RIGHT}，然而它返回之后处于内核态，能够执行一切特权指令。`);
                return out('ok', '');
            }
            m = { ...m, r: typeof m.r === 'number' ? DO[i](m.r) : NaN, pc: here + 1 };
            put();
            continue;
        }
        const entry = here >= SECOND && here < SECOND + HANDLER.length ? SECOND : here >= ENTRY && here < ENTRY + HANDLER.length ? ENTRY : undefined;
        if (entry === undefined) return out('nowhere', trouble || astray(pc));
        const i = here - entry;
        round.set(here, (round.get(here) ?? 0) + 1);
        if (round.get(here)! > 2) break;
        if (i < 2) {
            if (i === 0) m = { ...m, r: 0 };
            m = { ...m, pc: here + 1 };
            put();
            continue;
        }
        const was = deep;
        move('leave', 0);
        deep = typeof m.pc === 'number' && m.pc >= ENTRY ? Math.max(1, was - 1) : 0;
        put();
        if (trouble) return out('nowhere', trouble);
        if (m.pc === here) return out('lost', '处理程序已经结束，PC 却没有得到断点的地址，CPU 停在处理程序中，程序甲不再执行。');
    }
    return out('again', nested ? '第二次中断覆盖了第一次中断保存的内容。CPU 返回处理程序之后，再也找不到程序甲的断点。' : 'PC 保存得过迟，其中已经是处理程序的入口。CPU 每次返回，都再次进入处理程序。');
}

/** Every place where 甲 can be interrupted, tried. */
export function trials(plan: Plan, nested = false): Run[] {
    return LINES.map((_, i) => run(plan, i, nested)).slice(1);
}

export interface Level {
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        learnt: '设备只提供编号，CPU 以编号查得单元，再由单元查得入口。更换处理程序时，系统只须改写向量表。',
        hints: ['CPU 用设备的编号加上 100，得到向量所在的单元。', '单元与处理程序的次序不必相同，每个单元存放它自己的入口地址。'],
    },
    {
        learnt: '断点、模式位和寄存器共同构成现场。硬件必须先保存现场，再装入入口，程序才能在任何一处继续执行。',
        hints: ['处理程序会改写 R，也会改变模式位。', '传送按照编号的次序进行，PC 装入入口之后，原来的地址便不复存在。', '返回时，每一项内容回到它原来的寄存器。'],
    },
    {
        learnt: '每一次中断都把现场压入栈，返回时按照相反的次序弹出，因此中断可以一层一层地嵌套。',
        hints: ['第二次中断使用同样的线路，它把内容写入同样的单元。', '栈不会覆盖先前的内容。', '最后压入的内容最先弹出。'],
    },
];
