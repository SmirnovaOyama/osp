/* Four primitives, put together by the reader out of a few cards, and a day's
   events that call them. No card can ask anything: what tells one process
   from another is only what its PCB says. On the last level an interrupt
   comes between two cards, and what it calls is one of the same primitives,
   which finds the PCB just as the other one has left it. */

export type Pid = 1 | 2 | 3 | 4;
export const PIDS: readonly Pid[] = [1, 2, 3, 4];
export const PRIORITY: Record<Pid, number> = { 1: 4, 2: 3, 3: 2, 4: 1 };
export type Queue = 'ready' | 'block' | 'readyS' | 'blockS';
/** `hand`: taken off by a primitive and not put anywhere yet. */
export type Place = Queue | 'cpu' | 'hand';
export const NAME: Record<Place, string> = { cpu: ' CPU', ready: '就绪队列', block: '阻塞队列', readyS: '静止就绪队列', blockS: '静止阻塞队列', hand: '已取下' };
export interface Flags {
    block: boolean;
    hold: boolean;
}
export type Prim = 'block' | 'wake' | 'hold' | 'free';
export const PRIMS: readonly Prim[] = ['block', 'wake', 'hold', 'free'];
export const CALLED: Record<Prim, string> = { block: '阻塞', wake: '唤醒', hold: '挂起', free: '激活' };

export interface Op {
    op: 'take' | 'write' | 'put' | 'pick' | 'mask' | 'open';
    /** For `write`, the flag and its value; for `put`, a queue, or whichever the flags say. */
    arg?: string;
}
export type Tracks = Record<Prim, readonly Op[]>;
export interface Event {
    prim: Prim;
    who: Pid;
}
export interface Frame {
    at: Record<Pid, Place>;
    pcb: Record<Pid, Flags>;
    event: Event;
    /** Its number among the day's events. */
    n: number;
    /** What is being carried out, and by which of the primitives. */
    prim: Prim;
    card?: number;
    op?: Op['op'];
    masked: boolean;
    /** An interrupt: how many cards it has been kept waiting, and whether it's being served. */
    irq?: Event & { waited: number; served: boolean };
    /** Whose place or PCB is wrong; the CPU's, when it's idle and shouldn't be. */
    bad?: Pid | 'cpu';
}
export type Verdict = 'ok' | 'twice' | 'nowhere' | 'differ' | 'wrong' | 'idle' | 'low' | 'missed' | 'late' | 'shut';
export interface Run {
    frames: Frame[];
    verdict: Verdict;
    says: string;
    /** The card it came of, if it came of one. */
    fault?: { prim: Prim; card: number };
}
/** How many cards a device can be kept waiting for before it writes over what it has. */
export const PATIENCE = 3;

const P = (p: Pid) => `P${p}`;
export const said = ({ prim, who }: Event) => ({ block: `${P(who)} 请求读取磁盘`, wake: `磁盘读入了 ${P(who)} 的数据`, hold: `用户要求挂起 ${P(who)}`, free: `用户要求激活 ${P(who)}` })[prim];
const device = (e: Event) => (e.prim === 'wake' ? '磁盘中断' : '键盘中断');

interface System {
    at: Record<Pid, Place>;
    pcb: Record<Pid, Flags>;
}
/** The queue that a PCB's flags stand for. */
export const queueOf = (f: Flags): Queue => (f.block ? (f.hold ? 'blockS' : 'block') : f.hold ? 'readyS' : 'ready');
export const agrees = (s: System, p: Pid) => s.at[p] === 'hand' || (s.at[p] === 'cpu' ? 'ready' : s.at[p]) === queueOf(s.pcb[p]);
export const runs = (s: System) => PIDS.find(p => s.at[p] === 'cpu');
/** The first in the ready queue; one whose flags say otherwise isn't chosen. */
const first = (s: System) => PIDS.find(p => s.at[p] === 'ready' && agrees(s, p));
function pick(s: System): System {
    const [now, best] = [runs(s), first(s)];
    if (!best || (now && PRIORITY[now] > PRIORITY[best])) return s;
    return { ...s, at: { ...s.at, ...(now && { [now]: 'ready' }), [best]: 'cpu' } };
}
/** Where each of the primitives looks for a process. */
const LOOKS: Record<Prim, readonly Place[]> = { block: ['cpu'], wake: ['block', 'blockS'], hold: ['cpu', 'ready', 'block'], free: ['readyS', 'blockS'] };
const finds = (s: System, { prim, who }: Event) => LOOKS[prim].includes(s.at[who]) && agrees(s, who);

const told = (f: Flags, { prim }: Event): Flags => (prim === 'block' || prim === 'wake' ? { ...f, block: prim === 'block' } : { ...f, hold: prim === 'hold' });
/** What an event ought to come to. */
export function ideal(s: System, e: Event): System {
    const f = told(s.pcb[e.who], e);
    return pick({ pcb: { ...s.pcb, [e.who]: f }, at: { ...s.at, [e.who]: queueOf(f) } });
}

export const START: System = {
    at: { 1: 'cpu', 2: 'ready', 3: 'ready', 4: 'ready' },
    pcb: { 1: { block: false, hold: false }, 2: { block: false, hold: false }, 3: { block: false, hold: false }, 4: { block: false, hold: false } },
};
const events = (text: string) => text.split(' ').map((x): Event => ({ prim: ({ b: 'block', w: 'wake', h: 'hold', f: 'free' } as const)[x[0] as 'b'], who: Number(x[1]) as Pid }));
/** The day of the first level, and that of the others: every state is met with by each primitive that can meet it. */
export const DAYS = [events('b1 b2 w1 w2 b1 w1'), events('h4 b1 h1 w1 f1 h1 b2 h2 f2 w2 f4 f1')] as const;

/** How a sentence says what a process ought to be. */
const isIn = (p: Pid, f: Flags) => `${P(p)} ${f.block ? '正在等待磁盘' : '不必等待磁盘'}，${f.hold ? (f.block ? '并且' : '但是') : f.block ? '但是没有' : '也没有'}被用户挂起`;
const LOST: Record<Place, string> = { cpu: '它不应当继续执行', ready: '调度程序不会选中它', block: '唤醒原语不会找到它', readyS: '激活原语不会找到它', blockS: '激活原语不会找到它', hand: '' };

/** A day from `from` on, with the reader's four primitives. `hit`: an interrupt, after which card of the first event's. */
export function live(tracks: Tracks, from: System, day: readonly Event[], n0 = 0, hit?: { after: number; irq: Event }): Run {
    let s = from;
    let masked = false;
    /** What the flags ought to be, whoever has seen to it. */
    let truth = from.pcb;
    let irq: Frame['irq'];
    let event = day[0];
    let n = n0;
    const frames: Frame[] = [];
    const lastPut: Partial<Record<Pid, { prim: Prim; card: number }>> = {};
    const show = (prim: Prim, more: Partial<Frame> = {}) => frames.push({ at: s.at, pcb: s.pcb, event, n, prim, masked, irq, ...more });
    const fail = (verdict: Verdict, says: string, prim: Prim, bad?: Frame['bad'], fault?: Run['fault']): Run => {
        show(prim, { bad });
        return { frames, verdict, says, fault };
    };
    let missed: { says: string; card: number; call: Event } | undefined;

    const carry = (e: Event, outer: boolean): Run | undefined => {
        const { prim, who } = e;
        for (const [card, c] of tracks[prim].entries()) {
            const place = s.at[who];
            const move = (to: Place) => (s = { ...s, at: { ...s.at, [who]: to } });
            if (c.op === 'take') move('hand');
            else if (c.op === 'write') s = { ...s, pcb: { ...s.pcb, [who]: { ...s.pcb[who], [c.arg!.slice(0, -1)]: c.arg!.endsWith('1') } } };
            else if (c.op === 'pick') s = pick(s);
            else if (c.op === 'mask') masked = true;
            else if (c.op === 'open') masked = false;
            else {
                const to = c.arg === 'flags' ? queueOf(s.pcb[who]) : (c.arg as Queue);
                if (place !== 'hand') {
                    show(prim, { card, op: c.op });
                    const still = place === 'cpu' ? `${P(who)} 仍在 CPU 上执行，系统却把它的 PCB 放入${NAME[to]}，既没有停止它，也没有保存它的现场。` : `${P(who)} 尚未离开${NAME[place]}，系统又把它放入${NAME[to]}。一个 PCB 不能同时登记在两处。`;
                    return fail('twice', still, prim, who, { prim, card });
                }
                move(to);
                lastPut[who] = { prim, card };
            }
            if (outer && irq && !irq.served && masked) irq = { ...irq, waited: irq.waited + 1 };
            show(prim, { card, op: c.op });
            if (irq && !irq.served && irq.waited > PATIENCE) return fail('late', `${device(irq)}已经等候了 ${irq.waited} 步，设备用新的数据覆盖了旧的数据，${irq.prim === 'wake' ? `${P(irq.who)} 所需的内容从此丢失` : '用户的命令从此丢失'}。`, prim, irq.who, { prim, card });
            if (outer && hit?.after === card && event === day[0]) {
                irq = { ...hit.irq, waited: 0, served: false };
                truth = { ...truth, [irq.who]: told(truth[irq.who], irq) };
                show(prim, { card, op: c.op });
            }
            if (irq && !irq.served && !masked) {
                const call = irq;
                irq = { ...call, served: true };
                show(call.prim);
                if (finds(s, call)) {
                    const stuck = carry(call, false);
                    if (stuck) return stuck;
                } else
                    missed = {
                        card,
                        call,
                        says:
                            s.at[call.who] === 'hand'
                                ? `${device(call)}到来时，${P(call.who)} 不在任何队列中，${CALLED[call.prim]}原语没有找到它。`
                                : `${device(call)}到来时，${P(call.who)} 的 PCB 只改了一半，${CALLED[call.prim]}原语没有识别它。`,
                    };
                irq = undefined;
            }
        }
        return undefined;
    };
    /** What's wrong once a primitive has come to its end. */
    const check = ({ prim, who }: Event): Run | undefined => {
        if (missed) {
            const place = s.at[missed.call.who];
            const end = missed.call.prim !== 'wake' ? '用户的命令没有生效。' : place === 'block' || place === 'blockS' ? `它随后进入${NAME[place]}，从此无人唤醒它。` : '';
            return fail('missed', missed.says + end, prim, who, { prim, card: missed.card });
        }
        if (masked) return fail('shut', `${CALLED[prim]}原语屏蔽了中断，却始终没有开放中断。此后的事件都不能到达，系统停在原处。`, prim);
        const all = [who, ...PIDS.filter(p => p !== who)];
        const hand = all.find(p => s.at[p] === 'hand');
        if (hand) return fail('nowhere', `${CALLED[prim]}原语取下了 ${P(hand)} 的 PCB，却没有把它放入任何队列，系统从此找不到 ${P(hand)}。`, prim, hand);
        const off = all.find(p => !agrees(s, p));
        if (off) {
            const f = s.pcb[off];
            return fail('differ', `${P(off)} 位于${NAME[s.at[off]]}，标志却是「阻塞 ${Number(f.block)}，挂起 ${Number(f.hold)}」，${LOST[s.at[off]]}。`, prim, off, lastPut[off]);
        }
        const wrong = all.find(p => queueOf(s.pcb[p]) !== queueOf(truth[p]));
        if (wrong) return fail('wrong', `${isIn(wrong, truth[wrong])}，${CALLED[prim]}原语却使它${s.at[wrong] === 'cpu' ? '占用 CPU' : `留在${NAME[s.at[wrong]]}`}。`, prim, wrong, lastPut[wrong]);
        const [now, best] = [runs(s), first(s)];
        if (best && !now) return fail('idle', `CPU 已经空闲，就绪队列中的 ${PIDS.filter(p => s.at[p] === 'ready').map(P).join('、')} 却没有得到调度。`, prim, 'cpu');
        if (best && now && PRIORITY[best] > PRIORITY[now]) return fail('low', `${P(best)} 的优先级高于 ${P(now)}，它却在就绪队列中等候，${P(now)} 仍然占用 CPU。`, prim, best);
        return undefined;
    };
    for (const e of day) {
        event = e;
        truth = { ...truth, [e.who]: told(truth[e.who], e) };
        show(e.prim);
        const stuck = carry(e, true) ?? check(e);
        if (stuck) return stuck;
        n++;
    }
    return { frames, verdict: 'ok', says: '' };
}

/** What the system is like before each event of a day, when all has gone well. */
export const before = (day: readonly Event[]) => day.reduce<System[]>((all, e) => [...all, ideal(all[all.length - 1], e)], [START]);

export interface Trial {
    n: number;
    after: number;
    irq: Event;
}
/** Every interrupt that can come between two cards of every primitive that the day calls. */
export function trials(tracks: Tracks): Trial[] {
    const day = DAYS[1];
    const was = before(day);
    const all = day.flatMap((e, n): Trial[] => {
        const f = { ...was[n].pcb, [e.who]: told(was[n].pcb[e.who], e) };
        const irqs = PIDS.flatMap((who): Event[] => [
            ...(f[who].block ? [{ prim: 'wake', who } as const] : []),
            // Two orders about the same thing: which of them is the later one can't be said.
            ...(who === e.who && (e.prim === 'hold' || e.prim === 'free') ? [] : [{ prim: f[who].hold ? 'free' : 'hold', who } as const]),
        ]);
        return irqs.flatMap(irq => Array.from({ length: Math.max(0, tracks[e.prim].length - 1) }, (_, after) => ({ n, after, irq })));
    });
    // The plainest first: about the very process that is being dealt with, and from the disk.
    const plain = ({ n, irq }: Trial) => PRIMS.indexOf(day[n].prim) * 4 + (irq.who === day[n].who ? 0 : 2) + (irq.prim === 'wake' ? 0 : 1);
    return all.sort((a, b) => plain(a) - plain(b) || a.after - b.after || a.n - b.n);
}
export const attempt = (tracks: Tracks, t: Trial) => live(tracks, before(DAYS[1])[t.n], [DAYS[1][t.n]], t.n, t);

export const LEVELS: readonly { learnt: string; hints: readonly string[] }[] = [
    {
        learnt: 'PCB 中的标志说明进程的状态，队列决定系统到何处寻找进程。原语必须同时改写二者，否则系统便会丢失这个进程。',
        hints: ['一个 PCB 在同一时刻只能登记在一处。', '标志和队列必须一致，系统才能再次找到这个进程。', '原语结束时，CPU 应当执行优先级最高的就绪进程。'],
    },
    {
        learnt: '阻塞与挂起是两个独立的标志。原语只改写其中一个，再由 PCB 自身的标志决定去向，因此它不必判断进程原来的状态。',
        hints: ['进程在等待磁盘的期间也可能被挂起。', '被唤醒的进程不一定能够进入就绪队列。', '同一张卡片用于不同的 PCB，可以产生不同的结果。'],
    },
    {
        learnt: '改写 PCB 和队列的几步不可分割，中断才不会遇到只改了一半的 PCB。系统先开放中断再调度，屏蔽的时间最短。',
        hints: ['中断到来时，它所调用的原语也要寻找同一个 PCB。', '设备只能等候三步，因此系统不能在整个原语中屏蔽中断。', 'PCB 一旦与队列重新一致，中断便不会造成危害。'],
    },
];

export interface Result extends Run {
    won: boolean;
}
/** What comes of the reader's primitives on a level, and the run that shows it. */
export function judge(level: number, tracks: Tracks): Result {
    const day = DAYS[Math.min(level, 1)];
    const plain = live(tracks, START, day);
    if (plain.verdict !== 'ok') return { ...plain, won: false };
    const { learnt } = LEVELS[level];
    if (level < 2) return { ...plain, says: learnt, won: true };
    const all = trials(tracks);
    for (const t of all) {
        const r = attempt(tracks, t);
        if (r.verdict !== 'ok') return { ...r, won: false };
    }
    // One for each primitive, come at the worst moment: when it has just begun.
    const seen = PRIMS.map(p => all.find(t => day[t.n].prim === p && t.after === 0)!);
    return { frames: seen.flatMap(t => attempt(tracks, t).frames), verdict: 'ok', says: learnt, won: true };
}
