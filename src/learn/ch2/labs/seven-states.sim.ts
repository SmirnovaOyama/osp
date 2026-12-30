import { oneOf, type Rand } from '../../kit/rand.ts';

/* The seven states a process can be in, and what takes it from one to
   another. Some things happen near it and change nothing. */

export type State = 'new' | 'ready' | 'run' | 'block' | 'readyS' | 'blockS' | 'end';
export const NAME: Record<State, string> = { new: '创建', ready: '活动就绪', run: '执行', block: '活动阻塞', readyS: '静止就绪', blockS: '静止阻塞', end: '终止' };
export const STATES = Object.keys(NAME) as State[];

export interface Move {
    from: State;
    to: State;
    /** What the arrow is called. */
    name: string;
    /** What happened, put in a few ways. */
    says: string[];
    why: string;
}
export const MOVES: Move[] = [
    { from: 'new', to: 'ready', name: '许可', says: ['内存容量充足，系统接纳了该进程。'], why: '该进程已经获得必要的资源，只缺少 CPU，因此进入就绪队列。' },
    { from: 'new', to: 'readyS', name: '许可', says: ['内存容量不足，系统把该进程安置在外存。'], why: '该进程位于外存，暂时不参与调度，因此处于静止就绪状态。' },
    { from: 'ready', to: 'run', name: '调度', says: ['CPU 空闲，调度程序选中了该进程。', '系统把 CPU 分配给该进程。'], why: '该进程只缺少 CPU，它获得 CPU 之后立即开始执行。' },
    { from: 'run', to: 'ready', name: '时间片完', says: ['该进程用完了分配给它的时间片。', '一个更紧急的进程抢占了 CPU。'], why: '该进程没有等待任何事件，它只是让出 CPU，因此回到就绪队列。' },
    { from: 'run', to: 'block', name: '请求 I/O', says: ['该进程请求从磁盘读取一块数据。', '该进程申请缓冲区，系统没有空闲的缓冲区。'], why: '该进程在事件发生之前不能继续执行，因此让出 CPU 并等待。' },
    { from: 'block', to: 'ready', name: 'I/O 完成', says: ['磁盘读入了该进程所需的数据。', '另一个进程归还了它所等待的缓冲区。'], why: '该进程等到了事件，但 CPU 仍被占用，因此先进入就绪队列。' },
    { from: 'run', to: 'readyS', name: '挂起', says: ['用户发现异常，挂起了该进程。'], why: '该进程没有等待事件，因此转入静止就绪，而不是静止阻塞。' },
    { from: 'ready', to: 'readyS', name: '挂起', says: ['系统负荷过重，挂起了该进程。', '父进程需要检查该进程，因此将它挂起。'], why: '该进程仍然只缺少 CPU，但它在激活之前不参与调度。' },
    { from: 'readyS', to: 'ready', name: '激活', says: ['系统负荷减轻，激活了该进程。', '父进程检查完毕，激活了该进程。'], why: '该进程恢复了接受调度的资格，因此回到就绪队列。' },
    { from: 'block', to: 'blockS', name: '挂起', says: ['系统负荷过重，挂起了该进程。', '用户发现异常，挂起了该进程。'], why: '该进程仍在等待事件，同时又被挂起，因此转入静止阻塞。' },
    { from: 'blockS', to: 'block', name: '激活', says: ['系统负荷减轻，激活了该进程。', '用户检查完毕，激活了该进程。'], why: '激活只解除挂起。该进程等待的事件尚未发生，它仍然阻塞。' },
    { from: 'blockS', to: 'readyS', name: 'I/O 完成', says: ['磁盘读入了该进程所需的数据。'], why: '该进程不再等待事件，但它仍被挂起，因此转入静止就绪。' },
    { from: 'run', to: 'end', name: '完成', says: ['该进程执行完了全部指令。', '该进程执行了以零为除数的除法。'], why: '该进程不会再次执行，它等待系统完成善后处理。' },
];
/** What leaves it where it is. */
export const STAYS: Move[] = [
    { from: 'readyS', to: 'readyS', name: '', says: ['CPU 空闲，调度程序正在选择进程。'], why: '被挂起的进程不参与调度，CPU 空闲时系统也不会选中它。' },
    { from: 'block', to: 'block', name: '', says: ['CPU 空闲，调度程序正在选择进程。'], why: '该进程缺少的是数据而不是 CPU，因此继续等待。' },
    { from: 'blockS', to: 'blockS', name: '', says: ['CPU 空闲，调度程序正在选择进程。'], why: '该进程既在等待事件，又被挂起，因此不可能被选中。' },
    { from: 'ready', to: 'ready', name: '', says: ['磁盘读入了另一个进程所需的数据。', '正在执行的进程尚未用完时间片。'], why: '这一事件与该进程无关，它继续在就绪队列中等待。' },
];
export const FIRST: Move = { from: 'end', to: 'new', name: '', says: ['系统又开始创建一个进程。'], why: '系统已经为该进程申请了 PCB，但尚未分配它所需的资源。' };

export const key = (m: Move) => `${m.from}>${m.to}`;
export const from = (s: State) => MOVES.filter(m => m.from === s);

/** How many steps it is from each state to one with an arrow still missing. */
function far(drawn: ReadonlySet<string>): Record<State, number> {
    const d = Object.fromEntries(STATES.map(s => [s, from(s).some(m => !drawn.has(key(m))) ? 0 : 99])) as Record<State, number>;
    for (let i = 0; i < STATES.length; i++) for (const m of [...MOVES, FIRST]) d[m.from] = Math.min(d[m.from], d[m.to] + 1);
    return d;
}

/** The next thing to happen to it: as a rule, what leads soonest to an arrow that isn't there yet. */
export function next(at: State | null, drawn: ReadonlySet<string>, r: Rand): { move: Move; say: string } {
    if (at === null || at === 'end') return { move: FIRST, say: at === null ? '系统开始创建一个进程。' : FIRST.says[0] };
    const still = STAYS.filter(m => m.from === at);
    const d = far(drawn);
    const cost = (m: Move) => (drawn.has(key(m)) ? 1 + d[m.to] : 0);
    const least = Math.min(...from(at).map(cost));
    const list = still.length && r() < 0.18 ? still : from(at).filter(m => cost(m) === least || r() < 0.1);
    const move = oneOf(r, list);
    return { move, say: oneOf(r, move.says) };
}

/** The fewest steps from being made to being over that go by every state. */
export function fewest(): State[] {
    const ways: State[][] = [['new']];
    for (const way of ways) {
        const at = way[way.length - 1];
        if (at === 'end') {
            if (new Set(way).size === STATES.length) return way;
            continue;
        }
        if (way.length < 12) for (const m of from(at)) ways.push([...way, m.to]);
    }
    return [];
}
