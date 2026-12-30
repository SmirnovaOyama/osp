/* One program, two processes, and a single set of registers. Every value
   remembers who wrote it, so a register that wasn't saved can be seen to hold
   what the other process left there. */

export type Who = 'A' | 'B';
export type Reg = 'PC' | 'PSW' | 'R1' | 'R2';
export const REGS: Reg[] = ['PC', 'PSW', 'R1', 'R2'];
export const DATA: Record<Who, { x: number; y: number; want: number }> = { A: { x: 7, y: 5, want: 2 }, B: { x: 4, y: 3, want: 7 } };
export const CODE = ['R1 = x', 'R2 = y', 'R1 = R1 + R2', '比较 R1 与 10', '若大于，R1 = R1 − 10', '输出 R1'];
export const END = CODE.length;

/** What the PSW holds is whether the comparison came out greater. */
export type Value = number | boolean;
export interface Cell {
    v: Value;
    by: Who;
    /** Kept when a value goes from a PCB back to the CPU, so that it can be seen to go. */
    id: number;
}
type Set4 = Partial<Record<Reg, Cell>>;

export interface Miss {
    who: Who;
    reg: Reg;
    v: Value;
    /** How many instructions the process had run by then. */
    ran: number;
    /** Until the process writes the register itself. */
    open: boolean;
    /** What it read there instead. */
    got?: Cell;
}
export interface Sim {
    cpu: Set4;
    pcb: Record<Who, Set4>;
    on: Who;
    /** What each has put out; null when it ran past the end and put out nothing. */
    out: Partial<Record<Who, number | null>>;
    ran: Record<Who, number>;
    misses: Miss[];
    /** A was taken off with some of its instructions run and some not. */
    broke: boolean;
    ids: number;
    /** What has just happened, and whether it was with a value that isn't the process's own. */
    says?: string;
    bad?: boolean;
}

export const other = (w: Who): Who => (w === 'A' ? 'B' : 'A');
export const show = (v: Value) => (typeof v === 'number' ? String(v).replace('-', '−') : v ? '大于' : '不大于');
/** The same inside a sentence, with the space a number wants before it. */
const said = (v: Value) => (typeof v === 'number' ? ` ${show(v)}` : `「${show(v)}」`);
const list = (names: readonly string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join('、')} 和 ${names[names.length - 1]}`);

export const open = (): Sim => ({
    cpu: { PC: { v: 0, by: 'A', id: 0 } },
    pcb: { A: {}, B: { PC: { v: 0, by: 'B', id: 1 } } },
    on: 'A',
    out: {},
    ran: { A: 0, B: 0 },
    misses: [],
    broke: false,
    ids: 2,
});
export const over = (s: Sim) => s.out.A !== undefined && s.out.B !== undefined;
export const right = (s: Sim, w: Who) => s.out[w] === DATA[w].want;
/** The PCB of the running process has this register as it now stands. */
export const saved = (s: Sim, reg: Reg) => s.cpu[reg] !== undefined && s.pcb[s.on][reg]?.v === s.cpu[reg]!.v;
/** The line a process goes on from; none when nobody has kept it. */
export const line = (s: Sim, w: Who): number | undefined => (s.out[w] !== undefined ? END : ((s.on === w ? s.cpu : s.pcb[w]).PC?.v as number | undefined));

/** One register to the PCB of the running process, or out of it again. */
export function save(s: Sim, reg: Reg): Sim {
    const cell = s.cpu[reg];
    if (!cell || over(s)) return s;
    const mine = { ...s.pcb[s.on] };
    const undo = saved(s, reg);
    if (undo) delete mine[reg];
    else mine[reg] = { ...cell, id: s.ids };
    return { ...s, pcb: { ...s.pcb, [s.on]: mine }, ids: s.ids + 1, bad: false, says: undo ? `系统从进程 ${s.on} 的 PCB 中删去了 ${reg} 的内容。` : `系统把 ${reg} 的内容${said(cell.v)}${typeof cell.v === 'number' ? ' ' : ''}存入进程 ${s.on} 的 PCB。` };
}

/** What a PCB has goes to the CPU; the rest of the CPU stays as it was. */
function load(s: Sim, w: Who, before: string): Sim {
    const kept = REGS.filter(r => s.pcb[w][r]);
    const rest = REGS.some(r => !s.pcb[w][r] && s.cpu[r]);
    const took = kept.length ? `，并从 PCB 中取出 ${list(kept)}。${rest ? '其余寄存器的内容没有改变。' : ''}` : `。${w} 的 PCB 中没有现场，全部寄存器的内容都没有改变。`;
    return { ...s, on: w, cpu: { ...s.cpu, ...s.pcb[w] }, pcb: { ...s.pcb, [w]: {} }, says: `${before}换入进程 ${w}${took}` };
}

export const canSwap = (s: Sim) => s.out.A === undefined && s.out.B === undefined;
export function swap(s: Sim): Sim {
    if (!canSwap(s)) return s;
    const lost = REGS.filter(r => s.cpu[r] && !saved(s, r)).map((reg): Miss => ({ who: s.on, reg, v: s.cpu[reg]!.v, ran: s.ran[s.on], open: true }));
    return load({ ...s, bad: false, misses: [...s.misses, ...lost], broke: s.broke || (s.on === 'A' && s.ran.A > 0) }, other(s.on), `系统换下进程 ${s.on}，`);
}

/** The process on the CPU runs the line the CPU's PC has, with what the CPU holds, whoever left it there. */
export function step(s: Sim): Sim {
    if (over(s)) return s;
    const w = s.on;
    const pc = s.cpu.PC!.v as number;
    if (pc >= END) return end({ ...s, misses: noted(s, ['PC']) }, null, `进程 ${w} 的 PC 越过了程序的末尾，${w} 没有输出结果。`);
    const [r1, r2] = [s.cpu.R1?.v as number, s.cpu.R2?.v as number];
    const more = s.cpu.PSW?.v as boolean;
    const { x, y } = DATA[w];
    const does: { reads: Reg[]; reg?: Reg; v?: Value; says: string }[] = [
        { reads: [], reg: 'R1', v: x, says: `进程 ${w} 把 x 的值 ${x} 装入 R1。` },
        { reads: [], reg: 'R2', v: y, says: `进程 ${w} 把 y 的值 ${y} 装入 R2。` },
        { reads: ['R1', 'R2'], reg: 'R1', v: r1 + r2, says: `进程 ${w} 把 R1 与 R2 相加，R1 变为${said(r1 + r2)}。` },
        { reads: ['R1'], reg: 'PSW', v: r1 > 10, says: `进程 ${w} 比较 R1 与 10，PSW 记录了「${show(r1 > 10)}」。` },
        more ? { reads: ['PSW', 'R1'], reg: 'R1', v: r1 - 10, says: `PSW 记录了「大于」，进程 ${w} 从 R1 中减去 10，R1 变为${said(r1 - 10)}。` } : { reads: ['PSW'], says: `PSW 记录了「不大于」，进程 ${w} 没有改变 R1。` },
        { reads: ['R1'], says: '' },
    ];
    const { reads, reg, v, says } = does[pc];
    const used: Reg[] = ['PC', ...reads];
    const theirs = used.filter(r => s.cpu[r]!.by !== w);
    const old = used.filter(r => s.cpu[r]!.by === w && s.misses.some(m => m.open && m.who === w && m.reg === r && m.v !== s.cpu[r]!.v));
    const cpu: Set4 = { ...s.cpu, PC: { v: pc + 1, by: w, id: s.cpu.PC!.id } };
    if (reg) cpu[reg] = { v: v!, by: w, id: s.cpu[reg]?.id ?? s.ids };
    const wrote: Reg[] = reg ? ['PC', reg] : ['PC'];
    const next: Sim = {
        ...s,
        cpu,
        ids: s.ids + 1,
        ran: { ...s.ran, [w]: s.ran[w] + 1 },
        misses: noted(s, used).map(m => (m.who === w && wrote.includes(m.reg) ? { ...m, open: false } : m)),
        says: `${says}${theirs.length ? `${w} 所用的 ${list(theirs)} 是进程 ${other(w)} 留下的内容。` : old.length ? `${w} 所用的 ${list(old)} 是先前保存的旧值。` : ''}`,
        bad: theirs.length + old.length > 0,
    };
    return pc === END - 1 ? end(next, r1, `进程 ${w} 输出${said(r1)}，${r1 === DATA[w].want ? '然后终止' : `正确的结果应为 ${DATA[w].want}`}。`) : next;
}

/** What the running process found where something of its own should have been. */
const noted = (s: Sim, used: readonly Reg[]) => s.misses.map(m => (m.open && !m.got && m.who === s.on && used.includes(m.reg) ? { ...m, got: s.cpu[m.reg] } : m));

function end(s: Sim, out: number | null, says: string): Sim {
    // Its PCB goes with it, and any copy still in there.
    const next = { ...s, out: { ...s.out, [s.on]: out }, pcb: { ...s.pcb, [s.on]: {} } };
    if (over(next)) return { ...next, says: verdict(next), bad: !(right(next, 'A') && right(next, 'B')) };
    return { ...load(next, other(s.on), `${says}系统`), bad: !right(next, s.on) };
}

/** How it all came out, and by what. */
function verdict(s: Sim): string {
    const wrong = (['A', 'B'] as const).filter(w => !right(s, w));
    const [m, second] = s.misses;
    if (!m) return s.broke ? '系统每次切换都完整地保存了现场，进程 A 恢复之后从断点继续执行，两个进程都得到了正确的结果。' : '系统没有在进程 A 的执行途中切换进程，两个进程都输出了正确的结果。';
    if (second) return `系统一共漏存了 ${s.misses.length} 个寄存器的内容，${wrong.length ? `${wrong.map(w => `进程 ${w}`).join(' 和')} 因此没有得到正确的结果` : '两个进程的结果恰好仍然正确'}。`;
    const lost = `系统漏存了进程 ${m.who} 的 ${m.reg}`;
    const used = m.got && (m.got.by === m.who ? `先前保存的旧值${said(m.got.v)}` : `进程 ${m.got.by} 留下的${said(m.got.v)}`);
    if (wrong.length) return `${lost}。${m.who} 恢复之后使用了${used}，因此${s.out[m.who] === null ? '没有输出结果' : '输出了错误的结果'}。`;
    if (!m.got) return `${lost}。${m.who} 恢复之后并不需要 ${m.reg} 原来的内容，因此两个结果仍然正确。`;
    if (m.got.v === m.v) return `${lost}。CPU 中残留的内容恰好与它相同，因此两个结果仍然正确。`;
    return `${lost}。${m.who} 恢复之后使用了${used}，但这一错误恰好没有影响结果。`;
}

/** Which of the three tasks this run has done. */
export function done(s: Sim): [boolean, boolean, boolean] {
    if (!over(s)) return [false, false, false];
    const fine = right(s, 'A') && right(s, 'B');
    const one = s.misses.length === 1;
    return [fine && !s.misses.length && s.broke, one && typeof s.out.A === 'number' && !right(s, 'A'), one && fine && s.misses[0].ran > 0];
}
