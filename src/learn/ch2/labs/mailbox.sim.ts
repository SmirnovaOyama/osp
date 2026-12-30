/* Three mailboxes and four processes. Who may do what depends on who made the
   box; whoever may go on and can't, waits at the box until somebody else makes
   it possible. The reader says what will come of each request before it runs. */

export type Who = '甲' | '乙' | '丙' | '丁';
export type Kind = 'own' | 'open' | 'share';
export const WHO: readonly Who[] = ['甲', '乙', '丙', '丁'];
export const KINDS: readonly Kind[] = ['own', 'open', 'share'];
export const NAME: Record<Kind, string> = { own: '私用信箱', open: '公用信箱', share: '共享信箱' };
/** Whom a message in it can be for. */
export const FOR: Record<Kind, readonly Who[]> = { own: ['甲'], open: ['甲', '乙', '丙'], share: ['乙', '丙'] };
export const OWNER: Who = '甲';
export const SLOTS = 3;

export interface Msg {
    id: number;
    from: Who;
    to: Who;
}
/** With a message it's a sender that found no room; without, a receiver that found nothing. */
export interface Wait {
    who: Who;
    msg?: Msg;
    /** The reader said it would come to this. */
    foreseen: boolean;
}
export interface Box {
    cells: readonly (Msg | null)[];
    wait: readonly Wait[];
}
export type Ask = { op: 'send'; box: Kind; to: Who } | { op: 'take'; box: Kind } | { op: 'end' };
export type Result = 'done' | 'block' | 'refuse';
export type Fate = 'stay' | 'own' | 'gone';

export interface Post {
    /** The owner's own box is null once the owner is over. */
    boxes: Readonly<Record<Kind, Box | null>>;
    ids: number;
    who: Who | null;
    ask: Ask | null;
    /** Refusals the reader foresaw, with no mistake in between. */
    refused: Readonly<Partial<Record<Kind, string>>>;
    met: readonly [boolean, boolean, boolean];
    told?: string;
    tone?: 'good' | 'bad';
}

const box = (...put: Msg[]): Box => ({ cells: Array.from({ length: SLOTS }, (_, i) => put[i] ?? null), wait: [] });
export const START: Post = {
    boxes: {
        own: box({ id: 1, from: '乙', to: '甲' }, { id: 2, from: '丙', to: '甲' }),
        open: box({ id: 3, from: '乙', to: '甲' }),
        share: box({ id: 4, from: '丁', to: '乙' }),
    },
    ids: 5,
    who: '丁',
    ask: null,
    refused: {},
    met: [false, false, false],
};

export const over = (g: Post, w: Who) => w === OWNER && !g.boxes.own;
export const blocked = (g: Post, w: Who) => KINDS.some(k => g.boxes[k]?.wait.some(x => x.who === w));
export const able = (g: Post, w: Who) => !over(g, w) && !blocked(g, w);
export const room = (b: Box) => b.cells.filter(c => !c).length;

export function may(kind: Kind, w: Who, op: 'send' | 'take'): boolean {
    if (kind === 'open') return w !== '丁';
    return op === 'send' || FOR[kind].includes(w);
}
const oldest = (b: Box, w: Who) => b.cells.reduce<Msg | null>((a, c) => (c?.to === w && (!a || c.id < a.id) ? c : a), null);

export function outcome(g: Post, ask: Exclude<Ask, { op: 'end' }>): Result {
    const b = g.boxes[ask.box]!;
    if (!may(ask.box, g.who!, ask.op)) return 'refuse';
    return (ask.op === 'send' ? room(b) > 0 : oldest(b, g.who!)) ? 'done' : 'block';
}

const put = (b: Box, m: Msg): Box => {
    const at = b.cells.indexOf(null);
    return { ...b, cells: b.cells.map((c, i) => (i === at ? m : c)) };
};
const drop = (b: Box, m: Msg): Box => ({ ...b, cells: b.cells.map(c => (c === m ? null : c)) });

/** Wakes whoever can go on now; one that does may let the next one go. */
function settle(b: Box): { box: Box; woken: Wait[] } {
    const woken: Wait[] = [];
    for (;;) {
        const next = b.wait.find(w => (w.msg ? room(b) > 0 : oldest(b, w.who)));
        if (!next) return { box: b, woken };
        woken.push(next);
        b = { ...b, wait: b.wait.filter(w => w !== next) };
        b = next.msg ? put(b, next.msg) : drop(b, oldest(b, next.who)!);
    }
}

const names = (list: readonly Wait[]) => list.map(w => w.who).join('、');
function wakes(woken: readonly Wait[]): string {
    const [send, take] = [woken.filter(w => w.msg), woken.filter(w => !w.msg)];
    if (!woken.length) return '';
    if (!take.length) return `系统随后唤醒${names(send)}，并投入其消息。`;
    if (!send.length) return `系统随后唤醒${names(take)}，${names(take)}取走这条消息。`;
    return `系统唤醒${names(send)}并投入其消息，又唤醒${names(take)}取走消息。`;
}
const WHY: Record<Kind, string> = {
    own: '私用信箱属于甲，只有拥有者甲有权读取其中的消息。',
    open: '公用信箱只供核准的进程使用，丁没有得到核准。',
    share: '只有拥有者乙和共享者丙有权从共享信箱中取走消息。',
};
/** Said when nobody is left to wake anybody. */
const locked = (g: Post) => (WHO.some(w => able(g, w)) ? '' : `${over(g, OWNER) ? '其余' : '四个'}进程均已阻塞，系统陷入死锁。`);
const WRONG = '这一判断有误。';

export const choose = (g: Post, who: Who): Post => ({ ...g, who, ask: null, told: undefined, tone: undefined });
export const request = (g: Post, ask: Ask): Post => ({ ...g, ask, told: undefined, tone: undefined });
/** The boxes as they were at first; what the reader has achieved stays. */
export const again = (g: Post): Post => ({ ...START, refused: g.refused, met: g.met });

export function judge(g: Post, said: Result): Post {
    const { ask, who } = g;
    if (!ask || ask.op === 'end' || !who) return g;
    const { box: kind } = ask;
    const is = outcome(g, ask);
    const right = said === is;
    let b = g.boxes[kind]!;
    let ids = g.ids;
    let refused = right ? g.refused : {};
    let met = g.met;
    let told: string;
    if (is === 'refuse') {
        const verb = ask.op === 'send' ? '发送' : '接收';
        told = `系统拒绝${who}${verb}消息。${WHY[kind]}`;
        if (right) refused = { ...refused, [kind]: `${who}不能${verb}` };
        met = [met[0], met[1] || KINDS.every(k => refused[k]), met[2]];
    } else if (is === 'block') {
        const msg = ask.op === 'send' ? { id: ids++, from: who, to: ask.to } : undefined;
        b = { ...b, wait: [...b.wait, { who, msg, foreseen: right }] };
        told = msg ? `${NAME[kind]}已满，进程${who}因此阻塞，它的消息暂时不能投入信箱。` : room(b) === SLOTS ? `${NAME[kind]}为空，进程${who}没有消息可取，因此阻塞。` : `${NAME[kind]}中没有发送给${who}的消息，进程${who}因此阻塞。`;
    } else {
        const m = ask.op === 'send' ? { id: ids++, from: who, to: ask.to } : oldest(b, who)!;
        const { box: after, woken } = settle(ask.op === 'send' ? put(b, m) : drop(b, m));
        b = after;
        told = `${ask.op === 'send' ? `${NAME[kind]}有空闲的信箱格，系统投入${who}的消息。` : `${who}取走${m.from}发来的消息，信箱空出一格。`}${wakes(woken)}`;
        const senders = woken.filter(w => w.msg);
        if (senders.some(w => w.foreseen)) met = [true, met[1], met[2]];
        else if (senders.length && !met[0]) told += '读者未预见该次阻塞，任务尚未完成。';
    }
    const next: Post = { ...g, boxes: { ...g.boxes, [kind]: b }, ids, ask: null, refused, met, tone: right ? 'good' : 'bad' };
    if (is === 'block') {
        next.who = null;
        told += locked(next);
    }
    if (!right) told = (Object.keys(g.refused).length && !g.met[1] ? '这一判断有误，拒绝记录清零。' : WRONG) + told;
    // Once the task is done its record stays as it is.
    if (g.met[1]) next.refused = g.refused;
    return { ...next, told };
}

export function finish(g: Post, said: Fate): Post {
    const own = g.boxes.own;
    if (g.ask?.op !== 'end' || !own) return g;
    const right = said === 'own';
    const lost = SLOTS - room(own);
    const left = own.wait.filter(w => w.who !== OWNER);
    const gone = (b: Box | null) => b && { ...b, wait: b.wait.filter(w => w.who !== OWNER) };
    const next: Post = {
        ...g,
        boxes: { own: null, open: gone(g.boxes.open), share: gone(g.boxes.share) },
        who: g.who === OWNER ? null : g.who,
        ask: null,
        met: [g.met[0], g.met[1], g.met[2] || right],
        tone: right ? 'good' : 'bad',
    };
    return {
        ...next,
        told: `${right ? '' : WRONG}私用信箱属于甲，它随甲终止而消失，${lost ? `${lost} 条消息一并丢失` : '其中没有消息'}。其余信箱不属于甲，因此继续存在。${left.length ? `系统唤醒${names(left)}，并告知发送失败。` : ''}${locked(next)}`,
    };
}

/** Everything the chosen process can ask for; nobody writes to themselves, or to one that's over. */
export function asks(g: Post): Ask[] {
    const list: Ask[] = [];
    if (g.who) for (const k of KINDS) if (g.boxes[k]) list.push(...FOR[k].filter(to => sendable(g, to)).map(to => ({ op: 'send' as const, box: k, to })), { op: 'take', box: k });
    if (g.boxes.own) list.push({ op: 'end' });
    return list;
}
export const sendable = (g: Post, to: Who) => !!g.who && to !== g.who && !over(g, to);
