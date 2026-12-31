/* One program, two processes, and a single set of registers. What the system
   does when a process gives up the CPU is written by the reader, in cards:
   which registers go to the PCB, when the other process's turn begins, which
   come back. Every value remembers who left it there, so a process that goes
   on with something that isn't its own can be caught at it. */

export type Who = 'A' | 'B';
export type Reg = 'PC' | 'PSW' | 'R1' | 'R2';
export const REGS: readonly Reg[] = ['PC', 'PSW', 'R1', 'R2'];
export const DATA: Record<Who, { x: number; y: number; want: number }> = { A: { x: 7, y: 5, want: 2 }, B: { x: 4, y: 3, want: 7 } };
export const CODE = ['R1 = x', 'R2 = y', 'R1 = R1 + R2', '比较 R1, 10', '大于则减 10', '输出 R1'] as const;
/** Places between two lines, where a process can be made to stop. */
export const GAPS = CODE.length - 1;

/** A card: put a register by, bring one back, go over to the other process, return to it. */
export interface Op {
    op: 'save' | 'load' | 'next' | 'back';
    reg?: Reg;
}
/** What the PSW holds is whether the comparison came out greater. */
export type Value = number | boolean;
export interface Cell {
    v: Value;
    /** Whose it is; the system's own when it needed the register for itself. */
    by: Who | 'os';
}
export type Regs = Record<Reg, Cell>;
/** Where each PCB lies: that's what the system leaves in R1 as it goes from one to the other. */
const LIES: Record<Who, number> = { A: 40, B: 60 };

export interface Frame {
    cpu: Regs;
    pcb: Record<Who, Regs>;
    on: Who;
    /** The line that has just been run by `on`. */
    ran?: number;
    /** The system is at work: which card, where it stands, and with what in its hands. */
    card?: number;
    at?: string;
    holds?: Cell;
    /** After which line it was called. */
    knock?: number;
    out: Partial<Record<Who, Value>>;
    /** How often the system has been called by now. */
    calls: number;
}
export type Verdict = 'ok' | 'wrong' | 'again' | 'stays' | 'dead' | 'lost';
export interface Run {
    frames: Frame[];
    verdict: Verdict;
    says: string;
    when: When;
}
/** After which of its lines each of the two is made to stop. */
export type When = Record<Who, readonly number[]>;

export const other = (w: Who): Who => (w === 'A' ? 'B' : 'A');
export const show = (v: Value) => (typeof v === 'number' ? String(v).replace('-', '−') : v ? '大于' : '不大于');
const said = (c: Cell) => (typeof c.v === 'number' ? ` ${show(c.v)}` : `「${show(c.v)}」`);

/** Both from their beginning, with the reader's cards run each time one of them stops or ends. */
export function run(cards: readonly Op[], when: When): Run {
    const fresh = (by: Who): Regs => ({ PC: { v: 0, by }, PSW: { v: false, by }, R1: { v: 0, by }, R2: { v: 0, by } });
    const pcb = { A: fresh('A'), B: fresh('B') };
    /** What each of them itself last had in every register, whatever is there now. */
    const own = { A: pcb.A, B: pcb.B };
    let cpu = pcb.A;
    let on: Who = 'A';
    let calls = 0;
    const out: Frame['out'] = {};
    const frames: Frame[] = [];
    const put = (more: Partial<Frame> = {}) => frames.push({ cpu, pcb: { ...pcb }, on, out: { ...out }, calls, ...more });
    const end = (verdict: Verdict, says: string): Run => ({ frames, verdict, says, when });
    /** The first time one of them went on with something that wasn't what it had left. */
    let slip: { who: Who; reg: Reg; line: number; got: Cell } | undefined;

    /** The system's turn; it says why there's no going on, if there isn't. */
    const system = (after: number): Run | undefined => {
        calls++;
        put({ knock: after });
        const was = on;
        for (const [i, c] of cards.entries()) {
            if (c.op === 'save' || c.op === 'load') {
                const reg = c.reg!;
                const [from, to] = c.op === 'save' ? [cpu, on] : [pcb[on], 'cpu'];
                const holds = from[reg];
                put({ card: i, at: `${c.op === 'save' ? 'cpu' : on}-${reg}`, holds });
                if (c.op === 'save') pcb[on] = { ...pcb[on], [reg]: holds };
                else cpu = { ...cpu, [reg]: holds };
                put({ card: i, at: `${to}-${reg}` });
            } else if (c.op === 'next') {
                on = other(on);
                cpu = { ...cpu, R1: { v: LIES[on], by: 'os' } };
                put({ card: i, at: 'cpu-R1' });
            } else {
                put({ card: i, at: 'cpu-PC' });
                if (out[on] === undefined) return undefined;
                return end('dead', `进程 ${on} 已经终止，系统却返回了 ${on}${on === was ? `，进程 ${other(on)} 没有得到 CPU` : ''}。`);
            }
        }
        return end('stays', '切换程序没有返回任何一个进程，CPU 停留在操作系统中。');
    };

    put();
    /** How often each has begun over: twice is enough to see that it never ends. */
    const begun = { A: 0, B: 0 };
    for (;;) {
        const line = cpu.PC.v as number;
        if (line === 0 && ++begun[on] > 3) break;
        if (typeof line !== 'number' || line >= CODE.length) return end('lost', `进程 ${on} 恢复之后，PC 中的内容是进程 ${cpu.PC.by} 留下的 ${show(cpu.PC.v)}。程序只有六行，${on} 因此无法继续执行。`);
        const [r1, r2] = [cpu.R1.v as number, cpu.R2.v as number];
        const reads = ([['PC'], ['PC'], ['PC', 'R1', 'R2'], ['PC', 'R1'], ['PC', 'PSW', 'R1'], ['PC', 'R1']] as Reg[][])[line];
        for (const reg of reads) if (!slip && cpu[reg].v !== own[on][reg].v) slip = { who: on, reg, line, got: cpu[reg] };
        const now = (v: Value): Cell => ({ v, by: on });
        const wrote: Partial<Regs> = [{ R1: now(DATA[on].x) }, { R2: now(DATA[on].y) }, { R1: now(r1 + r2) }, { PSW: now(r1 > 10) }, cpu.PSW.v ? { R1: now(r1 - 10) } : {}, {}][line];
        cpu = { ...cpu, ...wrote, PC: now(line + 1) };
        own[on] = { ...own[on], ...wrote, PC: cpu.PC };
        const last = line === CODE.length - 1;
        if (last) out[on] = r1;
        put({ ran: line });
        if (out.A !== undefined && out.B !== undefined) break;
        if (!last && !when[on].includes(line)) continue;
        const stuck = system(line);
        if (stuck) return stuck;
    }
    const wrong = (['A', 'B'] as const).find(w => out[w] !== DATA[w].want);
    if (!wrong) return end('ok', '');
    if (out[wrong] === undefined) return end('again', `进程 ${wrong} 恢复之后，PC 没有指向断点。它反复执行同样的几行，始终没有输出结果。`);
    const so = `${wrong} 输出 ${show(out[wrong]!)}，正确的结果是 ${DATA[wrong].want}。`;
    if (slip?.who !== wrong) return end('wrong', `进程 ${so}`);
    const { reg, got } = slip;
    const whose = got.by === wrong ? '先前的旧值' : got.by === 'os' ? '系统留下的' : `进程 ${got.by} 留下的`;
    return end('wrong', `进程 ${wrong} 恢复之后，${reg} 中的内容是${whose}${said(got)}。${so}`);
}

/** One interrupt for each of them, after every line there is. */
export function trials(cards: readonly Op[]): Run[] {
    const all: Run[] = [];
    for (let a = 0; a < GAPS; a++) for (let b = 0; b < GAPS; b++) all.push(run(cards, { A: [a], B: [b] }));
    // Both after the same line is the plainest to look at.
    return all.sort((p, q) => Number(p.when.A[0] !== p.when.B[0]) - Number(q.when.A[0] !== q.when.B[0]));
}

export interface Level {
    /** Cards there may be. */
    most: number;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        most: 6,
        learnt: 'PC 指明断点，R1 存放中间结果。第三行之后，程序不再使用另外两个寄存器中的内容，系统便不必保存它们。',
        hints: ['CPU 只有一套寄存器，换入的进程会覆盖前一个进程留下的内容。', '第三行执行完毕之后，剩下的三行只使用其中两个寄存器的内容。', '系统换进程时借用了 R1，因此 R1 必须在换进程之后恢复。'],
    },
    {
        most: 12,
        learnt: '系统不能预知中断在何时到来，因此它必须保存全部寄存器。这些内容合在一起，就是进程的现场。',
        hints: ['第二行刚刚装入 R2，第三行还没有使用它，此刻时钟也可能到来。', 'PSW 记录了比较的结果，第五行依靠它作出判断。'],
    },
    {
        most: 6,
        learnt: '进程自己选择让出的时刻，寄存器中仍然有用的内容便最少，每次切换的开销也随之减少。',
        hints: ['切换程序只能保存两项，进程让出的时候，另外两项必须已经没有用处。', '第三行使用 R2，第五行使用 PSW，进程不应当在这两行之前让出 CPU。'],
    },
];

export interface Result {
    run: Run;
    won: boolean;
    says: string;
    /** After each line, whether being stopped there does no harm. */
    marks?: (boolean | undefined)[];
}
/** What comes of the reader's cards on a level, and which run shows it. `yields` is where the processes stop of themselves. */
export function judge(level: number, cards: readonly Op[], yields: readonly number[]): Result {
    const { most, learnt } = LEVELS[level];
    const over = cards.length > most ? `两个结果都正确，然而切换程序用了 ${cards.length} 张卡片，本关只容许 ${most} 张。` : '';
    const tell = (r: Run, more = '', marks?: Result['marks']): Result => {
        const says = r.verdict !== 'ok' ? r.says : over || more || learnt;
        return { run: r, won: says === learnt, says, marks };
    };
    if (level === 0) return tell(run(cards, { A: [2], B: [2] }));
    if (level === 2) return tell(run(cards, { A: yields, B: yields }), yields.length === 3 ? '' : `每个进程让出了 ${yields.length} 次 CPU，本关需要三次。`);
    const all = trials(cards);
    const bad = all.find(r => r.verdict !== 'ok');
    return tell(
        bad ?? all[2],
        '',
        Array.from({ length: GAPS }, (_, i) => all.find(r => r.when.A[0] === i && r.when.B[0] === i)!.verdict === 'ok'),
    );
}
