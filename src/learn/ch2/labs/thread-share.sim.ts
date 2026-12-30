import { rand, shuffled } from '../../kit/rand.ts';

/* Two that run, and what there is one of. Nothing here says which things are
   shared: the two are built as a system builds them, one of them does
   something, and what the other finds afterwards is the answer. */

export type Pair = 'threads' | 'fork';
export type Item = 'global' | 'heap' | 'file' | 'local' | 'pc' | 'pid';
export const ITEMS: Item[] = ['global', 'heap', 'file', 'local', 'pc', 'pid'];
export const NAME: Record<Item, string> = { global: '全局变量', heap: '堆', file: '文件的读写位置', local: '局部变量', pc: '程序计数器', pid: '进程标识符' };

interface Process {
    global: number;
    heap: number;
    pid: number;
    /** The entry in the system's table of open files, which `fork` doesn't copy. */
    open: { at: number };
}
interface Runner {
    process: Process;
    local: number;
    pc: number;
}

function start(pair: Pair): [Runner, Runner] {
    const process: Process = { global: 5, heap: 3, pid: 1200, open: { at: 0 } };
    const first: Runner = { process, local: 1, pc: 3 };
    return [first, { ...first, process: pair === 'threads' ? process : { ...process, pid: 1201 } }];
}
/** Which of the two does something: T1, or the child. */
export const ACTS: Record<Pair, 0 | 1> = { threads: 0, fork: 1 };
export const WHO: Record<Pair, readonly [string, string]> = { threads: ['T1', 'T2'], fork: ['父进程', '子进程'] };

const DOES: Partial<Record<Item, (r: Runner) => void>> = {
    global: r => void (r.process.global = 9),
    heap: r => void (r.process.heap = 7),
    file: r => void (r.process.open.at += 100),
    local: r => void (r.local = 2),
    pc: r => void (r.pc = 8),
};
const FINDS: Record<Item, (r: Runner) => number> = { global: r => r.process.global, heap: r => r.process.heap, file: r => r.process.open.at, local: r => r.local, pc: r => r.pc, pid: r => r.process.pid };

/** What each of the two finds, once one of them has done something. */
export function after(pair: Pair, item: Item): [number, number] {
    const two = start(pair);
    DOES[item]?.(two[ACTS[pair]]);
    return [FINDS[item](two[0]), FINDS[item](two[1])];
}
export const shared = (pair: Pair, item: Item) => after(pair, item)[0] === after(pair, item)[1];
export const written = (item: Item, v: number) => ({ global: `g = ${v}`, heap: `*h = ${v}`, file: `${v}`, local: `n = ${v}`, pc: `第 ${v} 行`, pid: `${v}` })[item];

/** What one of them does, told before the reader judges. */
export function act(pair: Pair, item: Item): string {
    const who = pair === 'threads' ? 'T1 ' : '子进程';
    return {
        global: `${who}把全局变量 \`g\` 的值由 5 改为 9。`,
        heap: `${who}通过指针 \`h\` 把堆中的数据由 3 改为 7。`,
        file: pair === 'threads' ? `${who}从进程已打开的文件中读出 100 个字节。` : `${who}从父进程已打开的文件中读出 100 个字节。`,
        local: pair === 'threads' ? `两个线程执行同一个函数，${who}把局部变量 \`n\` 由 1 改为 2。` : `${who}把局部变量 \`n\` 的值由 1 改为 2。`,
        pc: `${who}由第 3 行执行到第 8 行。`,
        pid: `${who}调用 \`getpid()\`，得到 ${after(pair, 'pid')[ACTS[pair]]}。`,
    }[item];
}

/** What the other finds, and why. */
export const WHY: Record<Pair, Record<Item, string>> = {
    threads: {
        global: 'T2 随后读出的 `g` 也是 9。全局变量属于进程，两个线程使用同一份。',
        heap: 'T2 随后读出的数据也是 7。堆属于进程，两个线程使用同一个堆。',
        file: 'T2 随后从第 100 个字节之后开始读取。打开的文件属于进程，两个线程使用同一个读写位置。',
        local: 'T2 的 `n` 仍然是 1。局部变量存放在栈中，每个线程都有自己的栈。',
        pc: 'T2 仍然停留在第 3 行。两个线程的执行进度不同，它们分别保存程序计数器。',
        pid: 'T2 得到的也是 1200。两个线程属于同一个进程，因此它们得到相同的标识符。',
    },
    fork: {
        global: '父进程的 `g` 仍然是 5。`fork` 为子进程复制了全局变量，双方各自修改自己的一份。',
        heap: '父进程读出的数据仍然是 3。`fork` 为子进程复制了堆，双方各自修改自己的一份。',
        file: '父进程随后从第 100 个字节之后开始读取。双方的文件描述符指向系统中同一个打开文件的表项。',
        local: '父进程的 `n` 仍然是 1。`fork` 为子进程复制了栈，双方各自修改自己的一份。',
        pc: '父进程仍然停留在第 3 行。两个进程分别接受调度，各自保存程序计数器。',
        pid: '父进程的标识符是 1200。系统在创建子进程时，为它分配了新的标识符。',
    },
};
export const SUM: Record<Pair, string> = { threads: '两个线程共享四项内容，各有一份局部变量和程序计数器。', fork: '父子进程只共享文件的读写位置，其余五项内容各有一份。' };

/** Six to judge, in an order of their own. One mistake and the round is lost. */
export interface Round {
    seed: number;
    /** What the reader said, one after another: is it shared? */
    said: readonly boolean[];
}
export const open = (seed: number): Round => ({ seed, said: [] });
export const order = (r: Round) => shuffled(ITEMS, rand(r.seed * 7919));
export const lost = (pair: Pair, r: Round) => order(r).some((item, i) => i < r.said.length && r.said[i] !== shared(pair, item));
export const won = (pair: Pair, r: Round) => r.said.length === ITEMS.length && !lost(pair, r);
export const judge = (pair: Pair, r: Round, says: boolean): Round => (lost(pair, r) || won(pair, r) ? r : { ...r, said: [...r.said, says] });

/* T1 hands over the address of a variable of its own. What T1 does keeps its
   order; T2 does one thing, by name or by address, and the reader says when. */

export const T1 = ['int x = 1;', 'p = &x;', 'print(x);'] as const;
export const T2 = { name: 'x = 9;', address: '*p = 9;' } as const;
export type Step = 'T1' | keyof typeof T2;
export const LENGTH = T1.length + 1;
/** Whether this can come next. */
export const fits = (plan: readonly Step[], step: Step) => (step === 'T1' ? plan.filter(s => s === 'T1').length < T1.length : plan.every(s => s === 'T1'));

export interface Memory {
    x?: number;
    /** p has the address of x; until then it's null. */
    p: boolean;
    out?: number;
}
export type End = 'compile' | 'null' | 'seen' | 'late';
/** How memory stands before the first step and after each one that ran, and how it ended. */
export function run(plan: readonly Step[]): { states: Memory[]; end: End } {
    const states: Memory[] = [{ p: false }];
    if (plan.includes('name')) return { states, end: 'compile' };
    let line = 0;
    for (const step of plan) {
        const m = states[states.length - 1];
        if (step === 'T1') states.push([{ ...m, x: 1 }, { ...m, p: true }, { ...m, out: m.x }][line++]);
        else if (m.p) states.push({ ...m, x: 9 });
        else return { states, end: 'null' };
    }
    return { states, end: states[states.length - 1].out === 9 ? 'seen' : 'late' };
}
export const TOLD: Record<End, string> = {
    compile: 'T2 的函数没有声明 `x`，编译程序因此报告错误，程序没有执行。名称 `x` 只在 T1 的函数中有效。',
    null: 'T1 尚未给 `p` 赋值，`p` 是空指针。T2 访问空指针引起错误，系统终止整个进程，T1 也随之停止。',
    seen: 'T1 输出 9。两个线程共用地址空间，因此 T2 能够按照 `p` 中的地址修改 T1 栈中的 `x`。',
    late: 'T1 输出 1 之后，T2 才把 `x` 改为 9。T2 修改了 T1 的局部变量，但是 T1 没有输出新的值。',
};
