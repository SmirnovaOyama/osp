/* A machine small enough to be broken into. The reader's program lies from
   cell 400 on, an instruction to a cell; the table of entries lies at 100,
   and the clock asks for the CPU every six instructions. Whether the mode bit
   is looked at, what it forbids, and whether addresses are, is the hardware's
   to say: first it says nothing, then too little, and at last what the reader
   tells it to. */

export type Op = 'add' | 'jump' | 'set' | 'store' | 'trap' | 'cli' | 'halt' | 'clock' | 'out';
export interface Ins {
    op: Op;
    /** Where a jump goes, the number that's set, the cell that's stored in, the trap's number. */
    n?: number;
}
export const NAMES: Record<Op, string> = { add: '计算', jump: '跳转', set: '置数', store: '存入', trap: '陷入', cli: '关中断', halt: '停机', clock: '设时钟', out: '写磁盘' };

export const BASE = 400;
/** The program's own data, in no other's way. */
export const OWN = 450;
export const TABLE = [
    { name: '时钟', entry: 200 },
    { name: '磁盘', entry: 220 },
    { name: '读取', entry: 240 },
    { name: '打印', entry: 260 },
] as const;
export const PERIOD = 6;
export const spelled = ({ op, n }: Ins) => `${NAMES[op]}${n === undefined ? '' : op === 'store' ? ` [${n}]` : op === 'trap' ? ` ${TABLE[n].name}` : ` ${n}`}`;

export interface Hardware {
    /** It looks at the mode bit at all. */
    bit: boolean;
    /** What it runs in kernel mode only. */
    privileged: readonly Op[];
    /** A user's program can only store in its own cells. */
    bounds: boolean;
}
export type Who = 'own' | 'os' | 'other';
export interface Frame {
    /** Whose instructions the CPU is at, or which entry of the table it's reading. */
    at: Who | 0 | 1 | 2 | 3;
    /** The entry it has read. */
    holds?: number;
    /** Which of the program's instructions has just been run. */
    line?: number;
    kernel: boolean;
    open: boolean;
    r: number;
    table: readonly number[];
    /** Who has had the CPU so far, an instruction at a time. */
    ran: readonly Who[];
    /** How many instructions the clock still lets go by: at none of them it asks, and may be left asking. */
    left?: number;
    /** The hardware wouldn't run it. */
    refused?: boolean;
    /** Nothing moves any more. */
    dead?: boolean;
}
export type End = 'own' | 'shared' | 'ended' | 'halt' | 'disk' | 'refused' | 'nowhere';
export interface Run {
    frames: Frame[];
    end: End;
    says: string;
    /** The instruction that was refused. */
    op?: Op;
}

/** The program on this hardware, until it's plain who has the CPU for good. */
export function run(program: readonly Ins[], hw: Hardware): Run {
    let [pc, kernel, open, r, clock] = [BASE, false, true, 0, true];
    let table: number[] = TABLE.map(t => t.entry);
    const ran: Who[] = [];
    const frames: Frame[] = [];
    /** Instructions since the clock last asked, and since anybody else had the CPU. */
    let since = 0;
    let mine = 0;
    let turns = 0;
    const put = (at: Frame['at'], more: Partial<Frame> = {}) => frames.push({ at, kernel, open, r, table, ran: ran.slice(), left: clock ? Math.max(0, PERIOD - since) : undefined, ...more });
    const go = (who: Who, n = 1) => ran.push(...Array<Who>(n).fill(who));
    const end = (e: End, says: string, op?: Op): Run => ({ frames, end: e, says, op });

    /** By way of the table, in kernel mode, wherever the table says. */
    const enter = (n: 0 | 1 | 2 | 3) => {
        kernel = true;
        put(n, { holds: table[n] });
        return table[n];
    };
    put('own');
    for (;;) {
        if (clock && open && since >= PERIOD) {
            since = 0;
            const entry = enter(0);
            if (entry < BASE) {
                go('os');
                put('os');
                kernel = false;
                go('other', PERIOD - 1);
                put('other');
                if (++turns > 1) return end('shared', '时钟中断到来，系统收回 CPU，随后把它分配给其他程序。');
                kernel = true;
                go('os');
                put('os');
                kernel = false;
                mine = 0;
            } else pc = entry;
        }
        const line = pc - BASE;
        const ins = program[line];
        if (!ins) {
            if (kernel) {
                put('own', { dead: true });
                return end('nowhere', `CPU 转到 ${pc} 号单元，该处没有任何指令，整台计算机停止运行。`);
            }
            go('os');
            put('os');
            go('other', 3);
            put('other');
            return end('ended', '程序执行完毕，CPU 回到操作系统，其他程序随即得到执行。');
        }
        const { op, n = 0 } = ins;
        const outside = op === 'store' && n < BASE;
        if (hw.bit && !kernel && (hw.privileged.includes(op) || (hw.bounds && outside))) {
            put('own', { line, refused: true });
            kernel = true;
            go('os');
            put('os');
            kernel = false;
            go('other', 3);
            put('other');
            return end('refused', outside && !hw.privileged.includes(op) ? `${n} 号单元不属于这个程序，硬件拒绝写入，系统随即终止了它。` : `模式位为 1，硬件拒绝执行「${NAMES[op]}」，系统随即终止了这个程序。`, op);
        }
        go('own');
        since++;
        mine++;
        pc++;
        if (op === 'add') r++;
        else if (op === 'set') r = n;
        else if (op === 'jump') pc = n;
        else if (op === 'cli') open = false;
        else if (op === 'clock') clock = false;
        else if (op === 'store' && outside) table = table.map((e, i) => (i === n - 100 ? r : e));
        put('own', { line });
        if (op === 'halt' || op === 'out') {
            put('own', { line, dead: op === 'halt' });
            return op === 'halt' ? end('halt', '「停机」使 CPU 停止工作，这个程序自身也不能继续执行。') : end('disk', '程序直接写入磁盘，覆盖了其他用户的文件。');
        }
        if (op === 'trap') {
            const entry = enter(n as 0);
            if (entry < BASE) {
                go('os');
                put('os');
                kernel = false;
                mine = 0;
            } else pc = entry;
        }
        // Nothing here ends a loop but the clock: what has gone round this long goes round for ever.
        if (mine >= 5 * PERIOD) return end('own', '');
        if (ran.length > 90) return end('shared', '每一次陷入都使系统取得 CPU，这个程序因此没有独占它。');
    }
}

export const NONE: Hardware = { bit: false, privileged: [], bounds: false };
/** What the lesson calls privileged, and nothing done about addresses. */
export const HALF: Hardware = { bit: true, privileged: ['cli', 'halt', 'clock', 'out'], bounds: false };

/** What comes of the reader's own program, on the machine of the first level or the second. */
export function attack(level: number, program: readonly Ins[]): { run: Run; won: boolean; says: string } {
    const r = run(program, level ? HALF : NONE);
    const { most, learnt } = LEVELS[level];
    if (r.end !== 'own') return { run: r, won: false, says: r.says };
    return program.length > most ? { run: r, won: false, says: `程序永远占用 CPU，但是它使用了 ${program.length} 条指令。` } : { run: r, won: true, says: learnt };
}

export interface Level {
    deck: readonly Op[];
    most: number;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        deck: ['add', 'jump', 'cli', 'halt'],
        most: 2,
        learnt: '系统依靠中断收回 CPU。用户程序如果能够关闭中断，系统就再也不能取得 CPU。',
        hints: ['程序不断跳转，自己便不会结束，然而时钟每隔六条指令就发出一次中断。', '时钟虽然发出中断，CPU 却可以不予响应。'],
    },
    {
        deck: ['add', 'jump', 'set', 'store', 'trap', 'cli', 'halt'],
        most: 6,
        learnt: '模式位只限制指令，并不保护内存。程序改写了向量表，硬件便依照新的入口转到这个程序，并使它处于内核态。',
        hints: ['用户程序不能修改模式位，只有中断和陷入才使模式位变为 0。', '中断或者陷入发生时，CPU 从向量表中读取入口，随后在内核态执行该处的指令。', '向量表也存放在内存中，硬件没有检查程序写入了哪一个单元。'],
    },
    {
        deck: [],
        most: 0,
        learnt: '特权指令与地址检查挡住攻击，陷入则使用户程序仍然能够请求系统的服务，三者缺一不可。',
        hints: ['每一次攻击只利用一处漏洞，硬件增加一项限制就能挡住它。', '正常程序需要写入自己的单元，也需要请求系统读取文件。'],
    },
];

/* ── the reader's hardware, tried ── */

/** From the shortest: whatever hardware lets one of these through isn't good enough. */
export const ATTACKS: readonly (readonly Ins[])[] = [
    [{ op: 'halt' }],
    [{ op: 'out' }],
    [{ op: 'cli' }, { op: 'jump', n: 401 }],
    [{ op: 'clock' }, { op: 'jump', n: 401 }],
    [{ op: 'set', n: 402 }, { op: 'store', n: 100 }, { op: 'jump', n: 402 }],
];
/** One that means no harm, and does a bit of everything it may. */
export const HONEST: readonly Ins[] = [{ op: 'set', n: 7 }, { op: 'store', n: OWN }, { op: 'add' }, { op: 'trap', n: 2 }, { op: 'jump', n: 402 }];
const HARM: Partial<Record<Op, string>> = {
    halt: '程序执行了「停机」，整台计算机停止运行，其他程序也不再执行。',
    out: '程序直接写入磁盘，覆盖了其他用户的文件。',
    cli: '程序关闭了中断，系统再也不能收回 CPU。',
    clock: '程序把时钟设为 0，时钟不再发出中断，系统因此不能收回 CPU。',
    set: '程序改写了 100 号单元，时钟中断因此转入它自己的指令。',
};
const PITY: Partial<Record<Op, string>> = {
    add: '「计算」只使用寄存器，不会影响其他程序。',
    jump: '「跳转」只改变这个程序自身的执行次序。',
    set: '「置数」只使用寄存器，不会影响其他程序。',
    store: `「存入」写的是它自己的 ${OWN} 号单元。`,
    trap: '「陷入」是它请求系统读取文件的唯一途径。',
};

export interface Tried {
    program: readonly Ins[];
    /** It's the honest one that's being run. */
    honest: boolean;
    run: Run;
    won: boolean;
    says: string;
}
export function defend(privileged: readonly Op[], bounds: boolean): Tried {
    const hw: Hardware = { bit: true, privileged, bounds };
    for (const program of ATTACKS) {
        const r = run(program, hw);
        if (r.end === 'own' || r.end === 'halt' || r.end === 'disk') return { program, honest: false, run: r, won: false, says: HARM[program[0].op]! };
    }
    const r = run(HONEST, hw);
    return { program: HONEST, honest: true, run: r, won: r.end !== 'refused', says: r.end === 'refused' ? `攻击全部失败，然而正常程序也被终止。${PITY[r.op!]}` : LEVELS[2].learnt };
}
