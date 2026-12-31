/* A process table with seven places, and the three calls that fill and empty
   it. The reader says who makes which call; everything after that is up to the
   rules, which are the same in every level. */

export const SIZE = 7;
export const INIT = 1;
export const SHELL = 2;

export type State = 'run' | 'wait' | 'zombie';
export const NAME: Record<State, string> = { run: '运行', wait: '等待', zombie: '僵尸' };
export interface Proc {
    pid: number;
    ppid: number;
    state: State;
}
export interface Table {
    procs: readonly Proc[];
    next: number;
}
export type Call = 'fork' | 'wait' | 'exit';
export const CALLS: readonly Call[] = ['fork', 'wait', 'exit'];
export interface Op {
    pid: number;
    call: Call;
}

export const P = (pid: number) => (pid === INIT ? '1 号进程' : pid === SHELL ? 'shell' : `P${pid}`);
const names = (list: readonly number[]) => list.map(P).join('、');
export const find = (t: Table, pid: number) => t.procs.find(p => p.pid === pid);
export const kids = (t: Table, pid: number) => t.procs.filter(p => p.ppid === pid);
const count = (t: Table, state: State) => t.procs.filter(p => p.state === state).length;

/** What a call came to, for the ear: somebody new, an entry freed, somebody blocked, nothing. */
export type Did = 'born' | 'freed' | 'held' | 'none';
export interface Frame {
    table: Table;
    did: Did;
    says?: string;
    bad?: boolean;
}

/** Why it can't make this call at all; nothing happens then, and no step is taken. */
export function refusal(t: Table, { pid, call }: Op): string | undefined {
    const p = find(t, pid);
    if (!p) return '该进程的表项已经撤销。';
    if (pid === INIT) return '1 号进程始终在等待子进程终止，并随时回收它们的表项。';
    if (p.state === 'zombie') return `${P(pid)} 早已终止，它不再执行任何系统调用，只占用一个表项。`;
    if (p.state === 'wait') return `${P(pid)} 正在等待子进程终止，它恢复运行之前不能执行系统调用。`;
    if (pid === SHELL && call === 'exit') return '用户没有注销，shell 因此不会终止。';
    return undefined;
}

export function step(t: Table, { pid, call }: Op): Frame {
    if (call === 'fork') {
        if (t.procs.length >= SIZE) return { table: t, did: 'none', bad: true, says: `七个表项全部被占用，${P(pid)} 的 fork 返回 −1，系统没有创建进程。` };
        return { table: { procs: [...t.procs, { pid: t.next, ppid: pid, state: 'run' }], next: t.next + 1 }, did: 'born', says: `${P(pid)} 创建了子进程 ${P(t.next)}，二者并发执行。` };
    }
    const mine = kids(t, pid);
    const dead = mine.filter(k => k.state === 'zombie').map(k => k.pid);
    if (call === 'wait') {
        if (dead.length) return { table: { ...t, procs: t.procs.filter(p => p.pid !== dead[0]) }, did: 'freed', says: `${P(pid)} 取走 ${P(dead[0])} 的退出码，系统撤销了 ${P(dead[0])} 的表项。一次 wait 只回收一个子进程。` };
        if (!mine.length) return { table: t, did: 'none', bad: true, says: `${P(pid)} 没有子进程，wait 立即返回 −1。` };
        return { table: { ...t, procs: t.procs.map(p => (p.pid === pid ? { ...p, state: 'wait' } : p)) }, did: 'held', says: `${P(pid)} 的子进程都没有终止，${P(pid)} 因此进入等待状态。` };
    }
    const parent = find(t, pid)!.ppid;
    const reaped = find(t, parent)!.state === 'wait';
    const procs = t.procs
        .filter(p => !dead.includes(p.pid) && !(reaped && p.pid === pid))
        .map((p): Proc => {
            if (p.pid === pid) return { ...p, state: 'zombie' };
            if (p.ppid === pid) return { ...p, ppid: INIT };
            // Process 1 goes straight back to waiting; anybody else has what it waited for.
            return reaped && p.pid === parent && parent !== INIT ? { ...p, state: 'run' } : p;
        });
    const orphans = mine.filter(k => k.state !== 'zombie').map(k => k.pid);
    const took = [orphans.length && `收养 ${names(orphans)}`, dead.length && `回收僵尸 ${names(dead)}`].filter(Boolean).join('，');
    const own = !reaped ? `${P(parent)} 没有等待，${P(pid)} 因此成为僵尸。` : parent === INIT ? `${P(pid)} 的表项也随即撤销。` : `${P(parent)} 正在等待，它回收 ${P(pid)}，恢复运行。`;
    return { table: { ...t, procs }, did: reaped || dead.length ? 'freed' : 'none', says: took ? `1 号进程${took}。${own}` : parent === INIT ? `${P(pid)} 终止，1 号进程随即回收它的表项。` : own };
}

/** Something the level asks for: how much there is of it, and how much there should be. */
export interface Want {
    name: string;
    goal: number;
    of: (t: Table) => number;
}
export interface Level {
    from: Table;
    most: number;
    wants: readonly Want[];
    /** What's still missing when the steps are used up. */
    short: (t: Table) => string;
    learnt: string;
    hints: readonly string[];
}
const table = (text: string): Table => {
    const procs = text.split(' ').map((p): Proc => {
        const [, pid, ppid, s] = /^(\d+)<(\d+)(.)$/.exec(p)!;
        return { pid: Number(pid), ppid: Number(ppid), state: s === 'r' ? 'run' : s === 'w' ? 'wait' : 'zombie' };
    });
    return { procs, next: Math.max(...procs.map(p => p.pid)) + 1 };
};
const running = (t: Table) => count(t, 'run');
const zombies = (t: Table) => count(t, 'zombie');
const others = (t: Table) => t.procs.filter(p => p.state === 'run' && p.pid !== 3).length;
/** All but the first two come from the shell, by however many steps. */
const heirs = (t: Table) => t.procs.filter(p => p.state === 'run' && p.pid > SHELL).length;
const all = (...parts: (string | false)[]) => `${parts.filter(Boolean).join('，')}。`;

export const LEVELS: readonly Level[] = [
    {
        from: table('1<0w 2<1w 3<2r'),
        most: 8,
        wants: [
            { name: '占用的表项', goal: SIZE, of: t => t.procs.length },
            { name: 'P3 以外的运行进程', goal: 0, of: others },
        ],
        short: t => all(t.procs.length < SIZE && `进程表仍有 ${SIZE - t.procs.length} 个空闲表项`, others(t) > 0 && `P3 以外还有 ${others(t)} 个进程正在运行`),
        learnt: '子进程终止之后，系统仍为它保留表项，等待父进程取走退出码。父进程不执行 wait，僵尸便一直占用进程表。',
        hints: ['每个进程都占用一个表项，与它是否正在运行无关。', '目标只限制正在运行的进程，没有限制已经终止的进程。', 'P4 终止之后，它的表项能否保留，取决于 P3 执行哪一种系统调用。'],
    },
    {
        from: table('1<0w 2<1w 3<2r 4<3z 5<3z 6<3z 7<3z'),
        most: 6,
        wants: [{ name: '运行的进程', goal: SIZE - 1, of: running }],
        short: t => all(`只有 ${running(t)} 个进程正在运行`, zombies(t) > 0 && `${zombies(t)} 个僵尸仍占用表项`, find(t, SHELL)!.state === 'wait' && 'shell 仍在等待子进程终止'),
        learnt: '父进程终止之后，1 号进程收养它的全部子进程，并立即回收其中的僵尸。一次 exit 因此取代了四次 wait。',
        hints: ['P3 逐一回收四个僵尸，便只剩下两步可用。', 'shell 也是六个进程之一，它正在等待。', '目标没有要求 P3 继续运行。'],
    },
    {
        from: table('1<0w 2<1r'),
        most: 5,
        wants: [
            { name: 'shell 的子进程', goal: 0, of: t => kids(t, SHELL).length },
            { name: '运行的后代', goal: 2, of: heirs },
        ],
        short: t => {
            const mine = kids(t, SHELL).map(k => k.pid);
            return all(mine.length > 0 && `${names(mine)} 仍是 shell 的子进程`, heirs(t) < 2 && `正在运行的后代${heirs(t) ? '只有一个' : '一个也没有'}`);
        },
        learnt: '中间的进程先行终止，1 号进程便收养它的子进程。许多后台服务由两次 fork 产生，因而不再依附于 shell。',
        hints: ['shell 直接创建的进程，在表项撤销之前始终是它的子进程。', '一个进程的 PPID 只在一种情况下改变：它的父进程终止。', '两个后代应当由另一个进程创建，而那个进程不能留在表中。'],
    },
    {
        from: table('1<0w 2<1r 3<1r 4<3z 5<3z 6<3z'),
        most: 7,
        wants: [
            { name: '僵尸进程', goal: 0, of: zombies },
            { name: '1 号进程的子进程', goal: 5, of: t => kids(t, INIT).length },
        ],
        short: t => all(zombies(t) > 0 && `${names(t.procs.filter(p => p.state === 'zombie').map(p => p.pid))} 仍是僵尸`, kids(t, INIT).length < 5 && `1 号进程只有 ${kids(t, INIT).length} 个子进程`),
        learnt: '1 号进程始终在等待，并立即回收已经终止的子进程。由被收养的进程充当中间进程，便无须其他进程执行 wait。',
        hints: ['由 shell 创建中间进程，或者由 P3 逐一回收僵尸，都需要八步。', '中间进程如果是 1 号进程的子进程，它终止之后便无须 shell 回收。', 'P3 立即终止，僵尸便全部消失，但是表中再也没有这样的中间进程。'],
    },
];

export const pack = (ops: readonly Op[]) => ops.map(o => `${o.pid}${o.call}`).join();
/** A draft from another time may hold anything: it's read as far as it makes sense. */
export const unpack = (text: string): Op[] =>
    text.split(',').flatMap(x => {
        const m = /^(\d+)(fork|wait|exit)$/.exec(x);
        return m ? [{ pid: Number(m[1]), call: m[2] as Call }] : [];
    });

export const met = (l: Level, t: Table) => l.wants.every(w => w.of(t) === w.goal);
export interface Run {
    /** The table before the first call, and after each. */
    frames: Frame[];
    ops: Op[];
    won: boolean;
    /** Nothing more can be done: it's solved, or the steps are used up. */
    over: boolean;
}
export function follow(l: Level, wanted: readonly Op[]): Run {
    const frames: Frame[] = [{ table: l.from, did: 'none' }];
    const ops: Op[] = [];
    let won = false;
    for (const op of wanted) {
        const t = frames[frames.length - 1].table;
        if (won || ops.length === l.most || refusal(t, op)) break;
        const f = step(t, op);
        ops.push(op);
        won = met(l, f.table);
        const last = ops.length === l.most;
        frames.push(won ? { ...f, says: l.learnt, bad: false } : last ? { ...f, says: `${'一二三四五六七八'[l.most - 1]}步已经用完。${l.short(f.table)}`, bad: true } : f);
    }
    return { frames, ops, won, over: won || ops.length === l.most };
}

export interface Row {
    proc: Proc;
    depth: number;
    row: number;
    /** Where its line comes down from: the row of the sibling before it, or of its parent. */
    from: number;
    first: boolean;
}
/** Everybody under their parent, first come first, and how deep they stand. */
export function rows(t: Table): Row[] {
    const out: Row[] = [];
    const go = (proc: Proc, depth: number, from: number, first: boolean) => {
        const row = out.length;
        out.push({ proc, depth, row, from, first });
        let above = row;
        kids(t, proc.pid).forEach((k, i) => {
            const at = out.length;
            go(k, depth + 1, above, i === 0);
            above = at;
        });
    };
    go(find(t, INIT)!, 0, 0, true);
    return out;
}
