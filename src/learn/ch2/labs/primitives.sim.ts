import { oneOf, rand, shuffled, type Rand } from '../../kit/rand.ts';

/* Five PCBs, the queues they stand in, and what the control primitives do to
   them. A PCB's state field and its queue are written apart, so they can
   disagree: then nothing in the system finds the process again. */

export type Place = 'run' | 'ready' | 'readyS' | 'block' | 'blockS';
export const NAME: Record<Place, string> = { run: '执行', ready: '活动就绪', block: '活动阻塞', readyS: '静止就绪', blockS: '静止阻塞' };
export const QUEUE: Record<Place, string> = { run: 'CPU', ready: '就绪队列', readyS: '静止就绪队列', block: '阻塞队列', blockS: '静止阻塞队列' };
export const PLACES = Object.keys(QUEUE) as Place[];
export const COUNT = 5;
/** What a queue has room for; one of the five is always on the CPU when all is well. */
export const ROOM = COUNT - 1;

export interface Pcb {
    id: number;
    prio: number;
    /** What its state field says. */
    state: Place;
    /** Where it stands. */
    at: Place;
}
export type System = readonly Pcb[];
export const P = (id: number) => `P${id}`;

export type Kind = 'block' | 'wake' | 'wakeS' | 'holdRun' | 'hold' | 'holdBlock' | 'free' | 'seize' | 'freeBlock';
export const KIND: Record<Kind, { from: Place; to: Place; says: (p: string) => string; why: string }> = {
    block: { from: 'run', to: 'block', says: p => `进程 ${p} 请求读取磁盘，并执行阻塞原语。`, why: '它在磁盘完成操作之前不能继续执行。' },
    wake: { from: 'block', to: 'ready', says: p => `磁盘读入了 ${p} 所需的数据，系统对 ${p} 执行唤醒原语。`, why: '它等到了事件，但 CPU 仍被占用。' },
    wakeS: { from: 'blockS', to: 'readyS', says: p => `磁盘读入了 ${p} 所需的数据，系统对 ${p} 执行唤醒原语。`, why: '它不再等待事件，但仍被挂起。' },
    holdRun: { from: 'run', to: 'readyS', says: p => `用户发现进程 ${p} 执行异常，系统对它执行挂起原语。`, why: '它没有等待任何事件，只是被系统挂起。' },
    hold: { from: 'ready', to: 'readyS', says: p => `内存容量不足，系统对 ${p} 执行挂起原语。`, why: '它仍然只缺少 CPU，但不再参与调度。' },
    holdBlock: { from: 'block', to: 'blockS', says: p => `内存容量不足，系统对 ${p} 执行挂起原语。`, why: '它仍在等待事件，同时又被挂起。' },
    free: { from: 'readyS', to: 'ready', says: p => `内存容量充足，系统对 ${p} 执行激活原语。`, why: '它的优先级低于正在执行的进程，因此不能抢占 CPU。' },
    seize: { from: 'readyS', to: 'run', says: p => `内存容量充足，系统对 ${p} 执行激活原语。`, why: '它的优先级高于原来执行的进程，因此抢占 CPU。' },
    freeBlock: { from: 'blockS', to: 'block', says: p => `内存容量充足，系统对 ${p} 执行激活原语。`, why: '激活只解除挂起，它等待的事件尚未发生。' },
};
export const KINDS = Object.keys(KIND) as Kind[];
export interface Op {
    kind: Kind;
    who: number;
}

export const running = (s: System) => s.find(p => p.at === 'run');
const first = (s: System) => s.filter(p => p.at === 'ready').reduce<Pcb | undefined>((a, b) => (a && a.prio > b.prio ? a : b), undefined);
/** To the end of its queue, its state field written to match. */
const put = (s: System, id: number, to: Place): System => [...s.filter(p => p.id !== id), { ...s.find(p => p.id === id)!, at: to, state: to }];

/** What can be asked for. A process woken above the running one is left out: whether waking seizes the CPU differs between systems. */
export function ops(s: System): Op[] {
    const cpu = running(s)!;
    return KINDS.flatMap(kind =>
        s
            .filter(p => {
                if (p.at !== KIND[kind].from) return false;
                if (kind === 'block' || kind === 'holdRun') return !!first(s);
                if (kind === 'wake' || kind === 'free') return p.prio < cpu.prio;
                return kind !== 'seize' || p.prio > cpu.prio;
            })
            .map(p => ({ kind, who: p.id })),
    );
}

/** What a primitive leaves behind when nothing is left out. */
export function perform(s: System, { kind, who }: Op): System {
    const cpu = running(s)!;
    if (kind === 'seize') return put(put(s, cpu.id, 'ready'), who, 'run');
    const next = put(s, who, KIND[kind].to);
    return cpu.id === who ? put(next, first(s)!.id, 'run') : next;
}

export interface Said {
    text: string;
    tone?: 'good' | 'bad';
}
export interface Game {
    seed: number;
    n: number;
    /** The last number given to a process. */
    made: number;
    asked: Record<Kind, number>;
    /** Before the operation, and as the reader has it now. */
    was: System;
    now: System;
    op: Op;
    /** Not judged wrong yet in this operation. */
    clean: boolean;
    /** Operations done with nothing judged wrong on the way. */
    right: number;
    /** Lost in this operation, and lost in all. */
    lost: readonly number[];
    gone: number;
    seized: boolean;
    said: Said | null;
}

/** The next operation: of a kind that has been asked for least. */
function ask(g: Omit<Game, 'op' | 'now' | 'clean' | 'lost'>, r: Rand): Game {
    const all = ops(g.was);
    const least = Math.min(...all.map(o => g.asked[o.kind]));
    const op = oneOf(r, all.filter(o => g.asked[o.kind] === least));
    return { ...g, n: g.n + 1, asked: { ...g.asked, [op.kind]: least + 1 }, op, now: g.was, clean: true, lost: [] };
}

export function start(seed: number): Game {
    const r = rand(seed);
    const ids = shuffled([1, 2, 3, 4, 5], r);
    const prios = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], r).slice(0, COUNT).sort((a, b) => b - a);
    const at: Place[] = ['readyS', 'run', 'ready', 'ready', 'block'];
    const was = at.map((p, i) => ({ id: ids[i], prio: prios[i], state: p, at: p }));
    return ask({ seed, n: 0, made: COUNT, asked: Object.fromEntries(KINDS.map(k => [k, 0])) as Record<Kind, number>, was, right: 0, gone: 0, seized: false, said: null }, r);
}

/** What was said is about the system as it stood: a change takes it away. */
export function write(g: Game, id: number, state: Place): Game {
    if (g.lost.length || g.now.some(p => p.id === id && p.state === state)) return g;
    return { ...g, said: null, now: g.now.map(p => (p.id === id ? { ...p, state } : p)) };
}

export function move(g: Game, id: number, to: Place): Game {
    const p = g.now.find(x => x.id === id);
    if (!p || p.at === to || g.lost.length) return g;
    const there = g.now.filter(x => x.at === to);
    if (to === 'run' && there.length) return { ...g, said: { text: `CPU 在同一时刻只能执行一个进程，${P(there[0].id)} 仍然占用 CPU。`, tone: 'bad' } };
    if (there.length >= ROOM) return { ...g, said: { text: '五个进程不可能全部位于同一个队列，CPU 应当执行其中一个就绪进程。', tone: 'bad' } };
    return { ...g, said: null, now: [...g.now.filter(x => x.id !== id), { ...p, at: to }] };
}

const CUT: Record<Place, (p: string) => string> = {
    run: p => `系统按状态查找正在执行的进程，因此不会保存 ${p} 的现场`,
    ready: p => `调度程序只选择活动就绪的进程，因此不会选中 ${p}`,
    block: p => `唤醒原语只处理状态相符的进程，因此不会唤醒 ${p}`,
    readyS: p => `激活原语只处理状态相符的进程，因此不会激活 ${p}`,
    blockS: p => `激活原语只处理状态相符的进程，因此不会激活 ${p}`,
};
export const lossOf = (p: Pcb) => `${P(p.id)} 位于${p.at === 'run' ? ' CPU' : QUEUE[p.at]}，状态字段却是「${NAME[p.state]}」。${CUT[p.at](P(p.id))}，该进程从此丢失。`;

/** What's wrong with a system that at least agrees with itself; null if nothing is. */
export function fault(now: System, was: System, op: Op): string | null {
    const goal = perform(was, op);
    const at = (s: System, id: number) => s.find(p => p.id === id)!.at;
    const off = goal.filter(p => at(now, p.id) !== p.at).map(p => p.id);
    if (!off.length) return null;
    if (off.includes(op.who)) return `${P(op.who)} 应当转入${NAME[KIND[op.kind].to]}状态。${KIND[op.kind].why}`;
    const old = running(was)!.id;
    const cpu = running(goal)!.id;
    if (cpu !== old && off.includes(cpu)) return running(now) ? `CPU 应当分配给 ${P(cpu)}，它在就绪队列中的优先级最高。` : `CPU 已经空闲。系统应当重新调度，把 CPU 分配给就绪队列中优先级最高的进程。`;
    if (op.kind === 'seize' && off.includes(old)) return `${P(old)} 失去了 CPU，但它没有等待任何事件，因此应当回到就绪队列。`;
    return `这一操作与 ${P(off[0])} 无关，${P(off[0])} 的状态和队列都不应当改变。`;
}

export function told(was: System, op: Op): string {
    const cpu = running(perform(was, op))!.id;
    const old = running(was)!.id;
    const more = op.kind === 'seize' ? `${P(old)} 回到就绪队列。` : old === op.who ? `CPU 空闲之后，系统调度了 ${P(cpu)}。` : '';
    return `${P(op.who)} 转入${NAME[KIND[op.kind].to]}状态。${KIND[op.kind].why}${more}`;
}

export function finish(g: Game): Game {
    if (g.lost.length) return g;
    const lost = g.now.filter(p => p.state !== p.at);
    if (lost.length) return { ...g, clean: false, lost: lost.map(p => p.id), gone: g.gone + lost.length, said: { text: lossOf(lost.find(p => p.id === g.op.who) ?? lost[0]), tone: 'bad' } };
    const wrong = fault(g.now, g.was, g.op);
    if (wrong) return { ...g, clean: false, said: { text: wrong, tone: 'bad' } };
    return ask({ ...g, was: g.now, right: g.right + Number(g.clean), seized: g.seized || g.op.kind === 'seize', said: { text: told(g.was, g.op), tone: g.clean ? 'good' : undefined } }, rand(g.seed + g.n * 101));
}

/** The same operation from its beginning. */
export const redo = (g: Game): Game => ({ ...g, now: g.was, lost: [], said: null });

/** On without the lost: the rest is put right, and new processes take their places. */
export function goOn(g: Game): Game {
    if (!g.lost.length) return g;
    const r = rand(g.seed + g.n * 101);
    let s: System = perform(g.was, g.op).filter(p => !g.lost.includes(p.id));
    let made = g.made;
    if (!running(s) && first(s)) s = put(s, first(s)!.id, 'run');
    while (s.length < COUNT) {
        const prio = oneOf(r, [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(x => s.every(p => p.prio !== x)));
        const cpu = running(s);
        const at: Place = !cpu ? 'run' : prio < cpu.prio ? 'ready' : 'readyS';
        s = [...s, { id: ++made, prio, state: at, at }];
    }
    const fresh = Array.from({ length: made - g.made }, (_, i) => P(g.made + 1 + i));
    return ask({ ...g, made, was: s, said: { text: `系统丢失了 ${g.lost.map(P).join('、')}，完成了其余的步骤，随后创建了 ${fresh.join('、')}。` } }, r);
}
