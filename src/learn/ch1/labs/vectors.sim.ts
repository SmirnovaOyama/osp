import { between, rand } from '../../kit/rand.ts';

/* A program is being run when a device interrupts. The reader does what the
   hardware does: writes down where to come back to, looks up in the vector
   table where to go, and comes back. Every choice is carried out as it was
   made, so a wrong one shows in the sum the program prints or in who got
   what the device had. */

export type Op = readonly ['=' | '+=' | '/=', number] | readonly ['print'];
export interface Program {
    name: string;
    base: number;
    ops: readonly Op[];
}
const program = (name: string, base: number, first: number, adds: readonly number[]): Program => ({
    name,
    base,
    ops: [['=', first], ...adds.map(n => ['+=', n] as const), ['/=', 2], ['print']],
});
export const PROGRAMS = [program('甲', 320, 4, [6, 9, 3, 8]), program('乙', 480, 7, [5, 2, 8, 4]), program('丙', 640, 3, [8, 6, 5, 2])] as const;
/** The line that divides, and the one that prints. */
const DIVIDE = 5;
const PRINT = 6;

/** The table begins here, an entry an address. Entry `i` belongs to handler `i`. */
export const TABLE = 100;
export const HANDLERS = [
    { name: '键盘', at: 2000 },
    { name: '网卡', at: 2400 },
    { name: '时钟', at: 2800 },
    { name: '除以零', at: 3200 },
] as const;
const ZERO = 3;

export type Phase = 'idle' | 'save' | 'look' | 'back' | 'run' | 'end' | 'dead';
export interface State {
    phase: Phase;
    round: number;
    prog: number;
    /** The line the CPU is at; while a handler runs, `to` says which. */
    pc: number;
    r: number;
    to?: number;
    /** Who interrupted. */
    dev: number;
    /** The line written down, and the one gone back to. */
    saved?: number;
    ret?: number;
    /** The line it ought to be. */
    next: number;
    row: number;
    /** The handler that ran: the table may have been put right since. */
    door?: number;
    /** Which handler each entry of the table leads to. */
    vec: readonly number[];
    typed: number;
    got: { keys: string; packets: number; bad: number; ticks: number; stops: number };
    /** Devices that have been served and come back from without a mistake. */
    ok: readonly boolean[];
    /** A division by zero ended the program, as it should. */
    stopped: boolean;
    /** The keyboard went by its own entry to somebody else's handler. */
    misled: boolean;
    said: string;
    tone?: 'good' | 'bad';
}

const run = ([op, n]: Op, r: number) => (op === '=' ? n : op === '+=' ? r + n : op === '/=' ? r / n : r);
/** R as it is before line `i`. */
const before = (p: Program, i: number) => p.ops.slice(0, i).reduce((r, op) => run(op, r), 0);
export const answer = (p: Program) => before(p, PRINT);
/** The line that's in the CPU's hands when somebody comes. */
const held = (round: number) => between(rand(round * 7919), 1, DIVIDE - 1);

const settle = (s: State, round: number, prog = s.prog): State => {
    const pc = held(round);
    return { ...s, phase: 'idle', round, prog, pc, r: before(PROGRAMS[prog], pc), to: undefined, saved: undefined, ret: undefined, next: pc + 1 };
};
export const start = (): State =>
    settle({ phase: 'idle', round: 1, prog: 0, pc: 0, r: 0, dev: 0, next: 0, row: 0, vec: [0, 1, 2, 3], typed: 0, got: { keys: '', packets: 0, bad: 0, ticks: 0, stops: 0 }, ok: [false, false, false], stopped: false, misled: false, said: '' }, 1);

/** Where line `i` of the program at hand is. */
export const lineAt = (s: State, i: number) => PROGRAMS[s.prog].base + i;
/** Between them the program has run into a division by zero. */
export const faulty = (s: State) => s.dev === ZERO && (s.phase === 'look' || s.phase === 'dead');
export const altered = (s: State) => s.vec.some((to, i) => to !== i);
const letter = (s: State) => 'abcdefgh'[(s.typed - 1) % 8];

export function knock(s: State, dev: number): State {
    if (s.phase !== 'idle') return s;
    const p = PROGRAMS[s.prog];
    if (dev === ZERO)
        return { ...s, phase: 'look', dev, pc: DIVIDE, saved: DIVIDE, r: before(p, DIVIDE), tone: undefined, said: `指令 \`${lineAt(s, DIVIDE)}\` 的除数是 0，CPU 无法执行它。这一事件由程序自身引起，与外部设备无关，它的编号是 3。` };
    const r = run(p.ops[s.pc], s.r);
    return { ...s, phase: 'save', dev, r, typed: s.typed + (dev === 0 ? 1 : 0), tone: undefined, said: `${HANDLERS[dev].name}发出中断请求。CPU 已经执行完指令 \`${lineAt(s, s.pc)}\`，它在转去处理中断之前，必须保存返回之后首先执行的指令的地址。` };
}

export function save(s: State, i: number): State {
    if (s.phase !== 'save') return s;
    return { ...s, phase: 'look', saved: i, said: `CPU 把 \`${lineAt(s, i)}\` 保存为断点。发出请求的是 ${s.dev} 号设备，向量表从单元 \`${TABLE}\` 开始排列。` };
}

/** What comes of `dev` being handled by handler `to`. */
function handle(s: State, to: number): { got: State['got']; what: string } {
    const { got, dev } = s;
    const a = letter(s);
    if (to === ZERO) return { got: { ...got, stops: got.stops + 1 }, what: '' };
    if (to === 0) {
        if (dev === 0) return { got: { ...got, keys: got.keys + a }, what: `该程序接收了字符 \`${a}\`。` };
        if (dev === 1) return { got: { ...got, keys: `${got.keys}%` }, what: '该程序把数据包的首字节误作键盘输入，因此多接收了一个字符 `%`。' };
        return { got, what: '该程序没有取得任何字符，时钟的这次中断也没有得到处理，系统时间因此变慢。' };
    }
    if (to === 1) {
        if (dev === 1) return { got: { ...got, packets: got.packets + 1 }, what: '该程序接收了一个数据包。' };
        if (dev === 0) return { got: { ...got, bad: got.bad + 1 }, what: `该程序把字符 \`${a}\` 误作数据包，并认定它已经损坏，因此丢弃了它。` };
        return { got, what: '该程序没有取得任何数据包，时钟的这次中断也没有得到处理，系统时间因此变慢。' };
    }
    const more = { ...got, ticks: got.ticks + 1 };
    if (dev === 2) return { got: more, what: '该程序使系统时间增加了一个单位。' };
    return { got: more, what: `该程序使系统时间多增加了一个单位，${dev === 0 ? `字符 \`${a}\` ` : '数据包'}却没有被接收。` };
}

export function look(s: State, row: number): State {
    if (s.phase !== 'look') return s;
    const to = s.vec[row];
    const door = HANDLERS[to];
    const { name } = PROGRAMS[s.prog];
    const other = PROGRAMS[(s.prog + 1) % PROGRAMS.length].name;
    const right = to === s.dev;
    const took = `单元 \`${TABLE + row}\` 存放着地址 \`${door.at}\`，CPU 因此转入${door.name}处理程序。`;
    if (s.dev === ZERO && to !== ZERO)
        return { ...s, row, tone: 'bad', said: `${took}该程序不能处理这一错误，CPU 返回 \`${lineAt(s, DIVIDE)}\` 之后再次除以 0，又发生了同样的错误。` };
    const { got, what } = handle(s, to);
    const next: State = { ...s, row, to, door: to, got, misled: s.misled || (s.dev === 0 && row === 0 && !right) };
    if (to === ZERO)
        return right
            ? { ...next, phase: 'dead', stopped: true, tone: undefined, said: `${took}处理程序终止了程序${name}，因此 CPU 不再返回断点，转而执行程序${other}。` }
            : { ...next, phase: 'dead', tone: 'bad', said: `${took}程序${name}没有任何错误，却被处理程序终止，CPU 转而执行程序${other}。` };
    return { ...next, phase: 'back', tone: right ? undefined : 'bad', said: right ? `${took}${what}处理已经结束，CPU 应当返回断点。` : `${took}${what}` };
}

export function back(s: State, i: number): State {
    return s.phase === 'back' ? { ...s, phase: 'run', pc: i, ret: i, to: undefined } : s;
}

const span = (s: State, from: number, to: number) => (from === to ? `\`${lineAt(s, from)}\`` : `\`${lineAt(s, from)}\` 至 \`${lineAt(s, to)}\``);
function verdict(s: State): State {
    const { ret = 0, next } = s;
    const want = answer(PROGRAMS[s.prog]);
    const bad = (said: string): State => ({ ...s, phase: 'end', said, tone: 'bad' });
    if (ret === 0) return bad(`CPU 从 \`${lineAt(s, 0)}\` 开始重新计算，程序印出 ${s.r}，结果正确，但先前执行过的 ${next} 条指令全部重复执行了一遍。`);
    if (ret < next) return bad(`CPU 重复执行了指令 ${span(s, ret, next - 1)}，程序因此印出 ${s.r}，而正确的结果是 ${want}。`);
    if (ret > next) return bad(`CPU 没有执行指令 ${span(s, next, ret - 1)}，程序因此印出 ${s.r}，而正确的结果是 ${want}。`);
    if (s.saved !== next) return bad(`程序印出 ${s.r}，结果正确，但保存的断点是 \`${lineAt(s, s.saved ?? 0)}\`。实际的 CPU 只依据断点返回，不能自行纠正这一错误。`);
    if (s.door !== s.dev) return bad(`CPU 返回 \`${lineAt(s, next)}\`，程序印出 ${s.r}，结果没有受到影响，但${HANDLERS[s.dev].name}的中断请求没有得到处理。`);
    if (s.row !== s.dev) return bad(`程序印出 ${s.r}，中断也得到了处理，但这只是巧合：CPU 查找的是单元 \`${TABLE + s.row}\`，而不是 ${s.dev} 号设备对应的单元。`);
    return { ...s, phase: 'end', ok: s.ok.map((x, i) => x || i === s.dev), tone: 'good', said: `CPU 返回断点 \`${lineAt(s, next)}\`，程序${PROGRAMS[s.prog].name}继续执行，印出 ${s.r}。这次中断没有影响它的结果。` };
}

/** What goes on by itself: the program to its end, then the next time round. */
export function tick(s: State): State {
    if (s.phase === 'run') return s.pc === PRINT ? verdict(s) : { ...s, r: run(PROGRAMS[s.prog].ops[s.pc], s.r), pc: s.pc + 1 };
    if (s.phase === 'end') return settle(s, s.round + 1);
    if (s.phase === 'dead') return settle(s, s.round + 1, (s.prog + 1) % PROGRAMS.length);
    return s;
}

/** Entry `row` made to lead to the next handler along. */
export function alter(s: State, row: number): State {
    if (s.phase !== 'idle') return s;
    const to = (s.vec[row] + 1) % HANDLERS.length;
    return { ...s, vec: s.vec.map((x, i) => (i === row ? to : x)), tone: undefined, said: `单元 \`${TABLE + row}\` 的内容改为 \`${HANDLERS[to].at}\`，它${to === row ? '重新' : '现在'}指向${HANDLERS[to].name}处理程序的入口。` };
}
export const mend = (s: State): State => ({ ...s, vec: [0, 1, 2, 3], tone: undefined, said: '向量表已经复原，每一项都指向与它对应的处理程序。' });
