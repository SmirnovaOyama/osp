/* A process table with seven places, and the calls that fill and empty it.
   Before exit or wait runs, the reader says what the table will look like:
   what they get done only counts when they saw it coming. */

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
/** The shell has started one command and waits for it, as shells do. */
export const FIRST: Table = {
    procs: [
        { pid: INIT, ppid: 0, state: 'wait' },
        { pid: SHELL, ppid: INIT, state: 'wait' },
        { pid: 3, ppid: SHELL, state: 'run' },
    ],
    next: 4,
};

export const P = (pid: number) => (pid === INIT ? '1 号进程' : pid === SHELL ? 'shell' : `P${pid}`);
const names = (list: readonly number[]) => list.map(P).join('、');
export const find = (t: Table, pid: number) => t.procs.find(p => p.pid === pid);
export const kids = (t: Table, pid: number) => t.procs.filter(p => p.ppid === pid);
export const under = (t: Table, pid: number): Proc[] => kids(t, pid).flatMap(k => [k, ...under(t, k.pid)]);
const set = (t: Table, pid: number, more: Partial<Proc>): Table => ({ ...t, procs: t.procs.map(p => (p.pid === pid ? { ...p, ...more } : p)) });
const drop = (t: Table, gone: readonly number[]): Table => ({ ...t, procs: t.procs.filter(p => !gone.includes(p.pid)) });

/** Nothing comes back when the table is full. */
export function fork(t: Table, pid: number): Table | null {
    if (t.procs.length >= SIZE) return null;
    const born: Table = { procs: [...t.procs, { pid: t.next, ppid: pid, state: 'run' }], next: t.next + 1 };
    return pid === SHELL ? set(born, SHELL, { state: 'wait' }) : born;
}

export type Waited = 'reap' | 'wait' | 'none';
export function wait(t: Table, pid: number): { table: Table; how: Waited; got?: number } {
    const mine = kids(t, pid);
    const dead = mine.find(k => k.state === 'zombie');
    if (dead) return { table: drop(t, [dead.pid]), how: 'reap', got: dead.pid };
    return mine.length ? { table: set(t, pid, { state: 'wait' }), how: 'wait' } : { table: t, how: 'none' };
}

export interface Ended {
    table: Table;
    /** Its parent was waiting, so its own place is free already. */
    reaped: boolean;
    /** Living children that process 1 took over. */
    adopted: number[];
    /** Dead ones that process 1 took over, and cleared away. */
    cleared: number[];
    /** Those that went with it. */
    killed: number[];
}
export function exit(t: Table, pid: number, all: boolean): Ended {
    const me = find(t, pid)!;
    const mine = kids(t, pid);
    const killed = all ? under(t, pid).map(p => p.pid) : [];
    const cleared = all ? [] : mine.filter(k => k.state === 'zombie').map(k => k.pid);
    const adopted = all ? [] : mine.filter(k => k.state !== 'zombie').map(k => k.pid);
    const reaped = find(t, me.ppid)!.state === 'wait';
    let table = drop(t, [...killed, ...cleared, ...(reaped ? [pid] : [])]);
    for (const k of adopted) table = set(table, k, { ppid: INIT });
    if (!reaped) table = set(table, pid, { state: 'zombie' });
    // Process 1 goes straight back to waiting; anybody else has what it waited for.
    else if (me.ppid !== INIT) table = set(table, me.ppid, { state: 'run' });
    return { table, reaped, adopted, cleared, killed };
}

/* ── what the reader does with it ── */

export type Call = 'fork' | 'wait' | 'exit';
export type Way = 'wait' | 'init';
export interface Question {
    id: 'left' | 'child' | 'wait';
    name: string;
    options: { id: string; label: string }[];
    right: string;
}
export interface Game {
    table: Table;
    /** Descendants go with their ancestor. */
    all: boolean;
    pick: number | null;
    call: 'wait' | 'exit' | null;
    said: Partial<Record<Question['id'], string>>;
    told: string;
    tone?: 'good' | 'bad';
    ways: readonly Way[];
    met: readonly [boolean, boolean, boolean];
}
export const START: Game = { table: FIRST, all: false, pick: 3, call: null, said: {}, told: 'shell 创建了 P3，随后执行 wait，等待 P3 终止。', ways: [], met: [false, false, false] };

/** What has to be said before the call runs. */
export function questions({ table, all, pick, call }: Game): Question[] {
    if (!call || pick === null) return [];
    if (call === 'wait')
        return [
            {
                id: 'wait',
                name: 'wait 的结果',
                options: [
                    { id: 'reap', label: '回收子进程' },
                    { id: 'wait', label: '进入等待' },
                    { id: 'none', label: '返回 −1' },
                ],
                right: wait(table, pick).how,
            },
        ];
    const after = exit(table, pick, all).table;
    const left: Question = { id: 'left', name: '占用表项数', options: Array.from({ length: SIZE - 1 }, (_, i) => ({ id: `${i + 2}`, label: `${i + 2}` })), right: `${after.procs.length}` };
    const mine = kids(table, pick);
    const child = mine.find(k => k.state !== 'zombie') ?? mine[0];
    if (!child) return [left];
    const pids = [...new Set([INIT, find(table, pick)!.ppid, pick])].map(String);
    return [left, { id: 'child', name: `${P(child.pid)} 的 PPID`, options: [...pids.map(id => ({ id, label: id })), { id: 'gone', label: '表项撤销' }], right: `${find(after, child.pid)?.ppid ?? 'gone'}` }];
}

function refusal(p: Proc): string {
    if (p.pid === INIT) return '1 号进程始终等待子进程终止，它负责收养孤儿进程并回收它们的表项。';
    if (p.state === 'zombie') return `${P(p.pid)} 已经终止，它只保留一个表项，不能再执行系统调用。`;
    return `${P(p.pid)} 正在等待子进程终止，它被唤醒之前不能执行系统调用。`;
}

export function press(g: Game, call: Call): Game {
    const p = g.pick === null ? undefined : find(g.table, g.pick);
    if (!p) return g;
    const idle: Game = { ...g, call: null, said: {}, tone: undefined };
    if (p.state !== 'run' || p.pid === INIT) return { ...idle, told: refusal(p) };
    if (p.pid === SHELL && call === 'exit') return { ...idle, told: 'shell 是用户的登录进程，它在用户注销之前不会终止。' };
    if (call !== 'fork') return { ...idle, call };
    const born = fork(g.table, p.pid);
    if (!born) {
        const dead = g.table.procs.filter(x => x.state === 'zombie').length;
        return { ...idle, tone: 'bad', told: `进程表的 ${SIZE} 个表项全部被占用，系统不能创建进程，fork 返回 −1。${dead ? `其中 ${dead} 个表项属于僵尸进程。` : ''}` };
    }
    const kid = P(g.table.next);
    return { ...idle, table: born, told: p.pid === SHELL ? `shell 创建了子进程 ${kid}，随后执行 wait，等待 ${kid} 终止。` : `${P(p.pid)} 创建了子进程 ${kid}，二者并发执行。` };
}

export const pick = (g: Game, pid: number): Game => ({ ...g, pick: pid, call: null, said: {} });
export const setAll = (g: Game, all: boolean): Game => ({ ...g, all, said: {} });

/** What was wrong with an answer. A child of the one that ends goes to process 1 or goes away. */
function miss(q: Question, value: string): string {
    if (q.id === 'left') return `进程表占用 ${q.right} 个表项，而不是 ${value} 个。`;
    if (q.id === 'wait') return `wait 的结果不是「${q.options.find(o => o.id === value)!.label}」。`;
    return q.right === 'gone' ? `${q.name} 随表项一并撤销。` : `${q.name} 变为 ${q.right}。`;
}

/** The last answer sets the call going, right or wrong. */
export function say(g: Game, id: Question['id'], value: string): Game {
    const said = { ...g.said, [id]: value };
    const asked = questions(g);
    if (asked.some(q => said[q.id] === undefined)) return { ...g, said };
    const me = g.pick!;
    const wrong = asked.find(q => said[q.id] !== q.right);
    const done: Game = { ...g, call: null, said: {}, tone: wrong ? 'bad' : 'good' };
    const met: [boolean, boolean, boolean] = [...g.met];
    let way: Way | undefined;
    if (g.call === 'wait') {
        const { table, how, got } = wait(g.table, me);
        done.table = table;
        if (how === 'reap') way = 'wait';
        done.told = {
            reap: `子进程 ${P(got ?? 0)} 已经是僵尸进程，${P(me)} 取得它的退出码，系统随即撤销它的表项。`,
            wait: `${P(me)} 的子进程都没有终止，因此 ${P(me)} 进入等待状态。`,
            none: `${P(me)} 没有子进程，因此 wait 立即返回 −1。`,
        }[how];
    } else {
        const e = exit(g.table, me, g.all);
        const parent = find(g.table, me)!.ppid;
        done.table = e.table;
        if (e.reaped) done.pick = parent === INIT ? null : parent;
        if (e.cleared.length) way = 'init';
        if (!wrong && e.adopted.length) met[1] = true;
        if (!wrong && kids(g.table, me).some(k => e.killed.includes(k.pid) && kids(g.table, k.pid).some(x => x.state !== 'zombie'))) met[2] = true;
        done.told = [
            e.killed.length && `系统一并终止 ${names(e.killed)}，并撤销它们的表项。`,
            (e.adopted.length || e.cleared.length) && `1 号进程${[e.adopted.length && `收养孤儿进程 ${names(e.adopted)}`, e.cleared.length && `回收僵尸进程 ${names(e.cleared)}`].filter(Boolean).join('，并')}。`,
            e.reaped ? `${parent === INIT ? '1 号进程' : `${P(parent)} `}正在等待，它立即回收 ${P(me)}。` : `${P(parent)} 没有执行 wait，因此 ${P(me)} 成为僵尸进程，仍占用一个表项。`,
        ]
            .filter(Boolean)
            .join('');
    }
    if (wrong) done.told = miss(wrong, said[wrong.id]!) + done.told;
    else if (way && !g.ways.includes(way)) done.ways = [...g.ways, way];
    if (done.ways.length === 2) met[0] = true;
    done.met = met;
    return done;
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
