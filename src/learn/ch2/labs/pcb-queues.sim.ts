import { between, oneOf, shuffled, type Rand } from '../../kit/rand.ts';

/* Nine PCBs in memory, numbered from 1; 0 stands for an empty pointer. First
   they are looked through, kept in one of three ways; then the queues are
   changed a pointer at a time, and what no pointer leads to any more is lost. */

export type State = 'ready' | 'block' | 'run' | 'free';
export const NAME: Record<State, string> = { ready: '就绪', block: '阻塞', run: '执行', free: '空闲' };
const HEADS = Object.keys(NAME) as State[];
export const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const TOP = 20;
/** The number stays on the line its name is on. */
export const pcb = (i: number) => `PCB\u00a0${i}`;

/* ── looking for the one to run ── */

export type Mode = 'table' | 'chain' | 'index';
export interface Hunt {
    mode: Mode;
    /** Who is in each state: for a queue in its order, for an index as its table has them. */
    lists: Record<State, number[]>;
    /** By number; 0 for a PCB nobody has. */
    prio: number[];
}
const SHARE: Record<Mode, Record<State, number>> = {
    table: { ready: 4, block: 3, run: 1, free: 1 },
    chain: { ready: 3, block: 2, run: 1, free: 3 },
    index: { ready: 3, block: 3, run: 1, free: 2 },
};
/** As many different priorities as asked for. */
const priorities = (n: number, r: Rand) => shuffled(Array.from({ length: TOP }, (_, i) => i + 1), r).slice(0, n);

export function hunt(mode: Mode, r: Rand): Hunt {
    const order = shuffled(ALL, r);
    const lists = Object.fromEntries(HEADS.map(s => [s, order.splice(0, SHARE[mode][s])])) as Record<State, number[]>;
    const some = [...lists.ready, ...lists.block, ...lists.run];
    const prio = Array<number>(10).fill(0);
    priorities(some.length, r).forEach((p, i) => (prio[some[i]] = p));
    // The highest of all is one that can't be run, or the state would never matter.
    const top = some.reduce((a, b) => (prio[b] > prio[a] ? b : a));
    if (lists.ready.includes(top)) [prio[top], prio[lists.block[0]]] = [prio[lists.block[0]], prio[top]];
    if (mode === 'chain') lists.ready.sort((a, b) => prio[b] - prio[a]);
    return { mode, lists, prio };
}
export const stateIn = (h: Hunt, i: number) => HEADS.find(s => h.lists[s].includes(i))!;
export const best = (h: Hunt) => h.lists.ready.reduce((a, b) => (h.prio[b] > h.prio[a] ? b : a));

export interface Verdict {
    /** Open: nothing seen speaks against it, and nothing proves it. */
    is: 'right' | 'wrong' | 'open';
    says: string;
}
/** What can be said of choosing `pick`, by what has been seen and nothing else. */
export function judge(h: Hunt, seen: readonly number[], pick: number): Verdict {
    const state = stateIn(h, pick);
    if (state === 'run') return { is: 'wrong', says: `${pcb(pick)} 的进程正在让出 CPU，系统应当从就绪进程中选择接替者。` };
    if (state === 'free') return { is: 'wrong', says: `${pcb(pick)} 处于空闲状态，它没有对应任何进程，系统无法执行它。` };
    if (state === 'block') return { is: 'wrong', says: `${pcb(pick)} 的进程处于阻塞状态。它在等待事件，即使优先级较高，也不能执行。` };
    const { ready } = h.lists;
    const n = seen.length;
    if (h.mode === 'chain') {
        if (pick !== ready[0]) return { is: 'wrong', says: `${pcb(pick)} 不在就绪队列的队首。队列按优先级由高到低排列，因此 ${pcb(ready[0])} 的优先级更高。` };
        return { is: 'right', says: `就绪队列的队首就是优先级最高的就绪进程，系统${n === 1 ? '只需查看这 1 个 PCB' : `只需查看 1 个 PCB，其余 ${n - 1} 次查看没有必要`}。` };
    }
    const above = ready.find(i => seen.includes(i) && h.prio[i] > h.prio[pick]);
    if (above) return { is: 'wrong', says: `${pcb(above)} 同样处于就绪状态，它的优先级是 ${h.prio[above]}，高于 ${pcb(pick)} 的优先级 ${h.prio[pick]}。` };
    const left = (h.mode === 'table' ? ALL : ready).filter(i => !seen.includes(i)).length;
    if (left) return { is: 'open', says: h.mode === 'table' ? `系统尚未查看其余 ${left} 个 PCB，其中可能有优先级更高的就绪进程，因此不能断定 ${pcb(pick)} 的优先级最高。` : `就绪索引表中还有 ${left} 个 PCB 未经查看，因此系统不能断定 ${pcb(pick)} 的优先级最高。` };
    if (h.mode === 'table') return { is: 'right', says: `${pcb(pick)} 的优先级最高。表中没有记录进程的次序，系统必须查看全部 9 个 PCB 才能断定这一点。` };
    return { is: 'right', says: `${pcb(pick)} 的优先级最高。就绪索引表只登记了 3 个 PCB，系统${n === 3 ? '查看它们就能断定这一点' : `只需查看这 3 个，其余 ${n - 3} 次查看没有必要`}。` };
}

/* ── changing the pointers ── */

/** A pointer: the head of a queue, or the link in a PCB. */
export type At = State | number;
export interface Pointers {
    head: Record<State, number>;
    link: number[];
}
export interface World {
    ptr: Pointers;
    prio: number[];
}
export type Kind = 'io' | 'slice' | 'pick' | 'ask' | 'new';
export const SAYS: Record<Kind, string> = {
    io: '磁盘操作完成，阻塞队列的第一个进程转入就绪队列。',
    slice: '时间片用完，正在执行的进程回到就绪队列。',
    pick: 'CPU 空闲，就绪队列的第一个进程转为执行。',
    ask: '正在执行的进程请求 I/O，它转入阻塞队列的末尾。',
    new: '系统创建进程，空闲队列的第一个 PCB 转入就绪队列。',
};
export interface Happening {
    kind: Kind;
    /** The one PCB it moves. The system holds on to it all the while. */
    who: number;
    start: World;
    goal: Pointers;
}

export const get = (p: Pointers, at: At) => (typeof at === 'number' ? p.link[at] : p.head[at]);
export const set = (p: Pointers, at: At, to: number): Pointers => (typeof at === 'number' ? { ...p, link: p.link.map((x, i) => (i === at ? to : x)) } : { ...p, head: { ...p.head, [at]: to } });
const EVERY: At[] = [...HEADS, ...ALL];
export const differ = (a: Pointers, b: Pointers) => EVERY.filter(at => get(a, at) !== get(b, at));

/** Everyone met from `i` on; a ring is gone round once. */
export function follow(p: Pointers, i: number): number[] {
    const way: number[] = [];
    for (; i && !way.includes(i); i = p.link[i]) way.push(i);
    return way;
}
export const stateBy = (p: Pointers, i: number) => HEADS.find(s => follow(p, p.head[s]).includes(i));
export function lost(p: Pointers, who: number): number[] {
    const met = new Set([who, ...Object.values(p.head)].flatMap(i => follow(p, i)));
    return ALL.filter(i => !met.has(i));
}

const START: Pointers = { head: { ready: 1, block: 2, run: 5, free: 6 }, link: [0, 4, 3, 0, 8, 0, 7, 9, 0, 0] };

/** `who` put into the ready queue where its priority says. */
function insert({ ptr, prio }: World, who: number): Pointers {
    const queue = follow(ptr, ptr.head.ready);
    const before = queue.filter(i => prio[i] > prio[who]).pop();
    return set(set(ptr, who, queue.find(i => prio[i] < prio[who]) ?? 0), before ?? 'ready', who);
}
export function happen(start: World, kind: Kind): Happening {
    const { ptr } = start;
    const from = ({ io: 'block', slice: 'run', pick: 'ready', ask: 'run', new: 'free' } as const)[kind];
    const who = ptr.head[from];
    const out: World = { ...start, ptr: set(ptr, from, ptr.link[who]) };
    const goal = kind === 'pick' ? set(set(out.ptr, 'run', who), who, 0) : kind === 'ask' ? set(out.ptr, follow(ptr, ptr.head.block).pop() ?? 'block', who) : insert(out, who);
    return { kind, who, start, goal };
}

/** The first: a disk is done, and the one that waited goes between two others. */
export function first(r: Rand): Happening {
    const [a, b, c, d] = priorities(4, r).sort((x, y) => y - x);
    const prio = Array<number>(10).fill(0);
    const middle = r() < 0.5;
    [prio[1], prio[2], prio[4], prio[8]] = middle ? [a, b, c, d] : [a, c, b, d];
    const rest = Array.from({ length: TOP }, (_, i) => i + 1).filter(p => !prio.includes(p));
    [prio[3], prio[5]] = shuffled(rest, r);
    return happen({ ptr: START, prio }, 'io');
}
/** What can follow. An idle CPU is given to someone before anything else. */
export function next(last: Happening, r: Rand): Happening {
    const world: World = { ptr: last.goal, prio: last.start.prio };
    const { ready, block, run, free } = world.ptr.head;
    if (!run && ready) return happen(world, 'pick');
    const can: Kind[] = [...(block ? (['io'] as const) : []), ...(run && ready ? (['slice'] as const) : []), ...(run ? (['ask'] as const) : []), ...(free ? (['new'] as const) : [])];
    const other = can.filter(k => k !== last.kind);
    const kind = oneOf(r, other.length ? other : can);
    if (kind !== 'new') return happen(world, kind);
    const spare = Array.from({ length: TOP }, (_, i) => i + 1).filter(p => !world.prio.includes(p));
    return happen({ ...world, prio: world.prio.map((p, i) => (i === free ? spare[between(r, 0, spare.length - 1)] : p)) }, 'new');
}

export const called = (at: At) => (typeof at === 'number' ? `${pcb(at)} 的链接字` : at === 'run' ? '执行指针' : `${NAME[at]}队列指针`);

/** Who went, and by which pointer: one changed too early, or one that should have been left alone. */
export function missing({ start, goal }: Happening, gone: readonly number[], at: At, was: number): string {
    const who = gone.length > 3 ? `${pcb(was)} 等 ${gone.length} 个 PCB` : `PCB\u00a0${gone.join('、')}`;
    if (get(goal, at) === get(start.ptr, at)) return `这一事件不涉及${gap(at)}，系统却改写了它，因此丢失了 ${who}。`;
    return `系统过早地改写了${gap(at)}，因此丢失了 ${who}。系统应当先用另一个指针指向 ${pcb(was)}，然后改写${gap(at)}。`;
}
/** A space where a name in Latin letters follows Chinese ones. */
const gap = (at: At) => (typeof at === 'number' ? ' ' : '') + called(at);

/** Why `at` shouldn't lead to `to`, though nobody is lost by it. */
export function amiss({ kind, who, start, goal }: Happening, at: At, to: number): string {
    const due = get(goal, at);
    const name = called(at);
    const { prio } = start;
    if (at === to) return `${name}指向了该 PCB 自身，系统沿着它不能到达下一个 PCB。`;
    if (due === get(start.ptr, at)) return `这一事件不涉及${gap(at)}，它应当仍然${due ? `指向 ${pcb(due)}` : '为空'}。`;
    const queue = typeof at === 'number' ? stateBy(goal, at)! : at;
    if (queue === 'run') return at === 'run' ? (due ? `就绪队列的第一个进程是 ${pcb(who)}，执行指针应当指向它。` : `${pcb(who)} 的进程已经让出 CPU，执行指针应当为空。`) : `正在执行的进程不属于任何队列，${name}应当为空。`;
    if (queue === 'free') return due ? `${pcb(who)} 离开之后，${pcb(due)} 成为空闲队列的第一个 PCB。` : `${pcb(who)} 是最后一个空闲的 PCB，空闲队列指针应当为空。`;
    if (queue === 'block') {
        if (kind === 'ask') return at === 'block' ? `阻塞队列原来为空，${pcb(who)} 应当成为它的第一个 PCB。` : `阻塞队列按进程到达的先后排列，${pcb(who)} 应当紧接在 ${pcb(at as number)} 之后。`;
        return due ? `${pcb(who)} 离开之后，${pcb(due)} 成为阻塞队列的第一个 PCB。` : `${pcb(who)} 是阻塞队列中唯一的 PCB，它离开之后，阻塞队列指针应当为空。`;
    }
    if (!due) return at === 'ready' ? `${pcb(who)} 是就绪队列中唯一的 PCB，它离开之后，就绪队列指针应当为空。` : `${pcb(at as number)} 的优先级最低，它位于队尾，因此链接字应当为空。`;
    if (!to) return `就绪队列在此之后还有 PCB，${name}不应当为空。`;
    if (stateBy(goal, to) !== 'ready') return `${pcb(to)} 不属于就绪队列，${name}不应当指向它。`;
    if (at === 'ready') return `${pcb(to)} 的优先级不是最高的，它不应当位于就绪队列的队首。`;
    if (prio[to] > prio[at as number]) return `${pcb(to)} 的优先级高于 ${pcb(at as number)}，它应当排在 ${pcb(at as number)} 之前。`;
    return `${pcb(due)} 的优先级介于 ${pcb(at as number)} 和 ${pcb(to)} 之间，${pcb(at as number)} 应当先指向 ${pcb(due)}。`;
}

/** One pointer put right. */
export function mended(at: At, to: number, left: number): string {
    return `${called(at)}已经${to ? `指向 ${pcb(to)}` : '改为空'}，系统还需要修改 ${left} 个指针。`;
}
/** All of them. */
export function settled({ kind, who, goal }: Happening): string {
    if (kind === 'pick') return `${pcb(who)} 的进程开始执行，就绪队列指针${goal.head.ready ? `指向了 ${pcb(goal.head.ready)}` : '变为空'}。没有任何 PCB 丢失。`;
    if (kind === 'ask') return `${pcb(who)} 已经转入阻塞队列的末尾，CPU 随之空闲。没有任何 PCB 丢失。`;
    const queue = follow(goal, goal.head.ready);
    const i = queue.indexOf(who);
    const [a, b] = [queue[i - 1], queue[i + 1]];
    const place = a && b ? `它排在 ${pcb(a)} 之后、${pcb(b)} 之前` : a ? `它的优先级最低，因此位于队尾` : b ? `它的优先级最高，因此位于队首` : '它是队列中唯一的 PCB';
    return `${pcb(who)} 已经转入就绪队列，${place}。没有任何 PCB 丢失。`;
}
