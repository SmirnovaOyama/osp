/* Three mailboxes that have lost their labels, and processes to try them with.
   Nothing is settled beforehand: every answer leaves the reader as many ways
   as it can for the labels to have been, so that a guess is never right, and
   what has been proved always is. */

export const WHO = ['甲', '乙', '丙', '丁'] as const;
export const BOXES = [0, 1, 2] as const;
/** Kinds go by number: its owner's own, open to those approved, shared by two. */
export const KINDS = ['私用', '公用', '共享'] as const;
const OWN = 0;
const OPEN = 1;

export interface Level {
    /** Who the private box may belong to. */
    owners: readonly number[];
    /** Messages in every box at first. */
    mail: number;
    /** Who can be ended. */
    ends: readonly number[];
    tries: number;
    /** Nobody may be left waiting. */
    free: boolean;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        owners: [0],
        mail: 3,
        ends: [],
        tries: 3,
        free: false,
        learnt: '信箱的类型决定进程的权限。只有答复因类型而异的操作才提供信息，读者由此辨认三个信箱的类型。',
        hints: ['有些操作在三种信箱上得到相同的答复，这样的试探没有提供信息。', '如果读者由前两次的答复便能推出第三次的答复，第三次试探就没有意义。', '甲、乙、丁各有一项操作，它只在一种信箱上得到不同的答复。'],
    },
    {
        owners: [0],
        mail: 0,
        ends: [],
        tries: 3,
        free: true,
        learnt: '阻塞的进程有权访问信箱，只是信箱中还没有消息；遭到拒绝的进程才无权访问。发送在前，接收便不会阻塞。',
        hints: ['进程有权接收消息而信箱为空，该进程便阻塞，直到信箱中出现消息。', '信箱中已有消息时，有权接收的进程不会阻塞。', '一次发送既能检验信箱的类型，又能为随后的接收者留下消息。'],
    },
    {
        owners: [0],
        mail: 0,
        ends: [0, 3],
        tries: 2,
        free: false,
        learnt: '私用信箱是拥有者的一部分，它随拥有者终止而消失；公用信箱和共享信箱不属于甲，因此继续存在。',
        hints: ['发送和接收各有两种答复，两次试探至多区分四种配置，而配置共有六种。', '有一项操作不指定信箱，它的结果却与三个信箱都有关系。', '三种信箱的存在期限不同，其中一种信箱只与一个进程共存。'],
    },
    {
        owners: [0, 3],
        mail: 0,
        ends: [0, 3],
        tries: 3,
        free: false,
        learnt: '只有私用信箱随拥有者终止而消失。读者先由接收权限缩小范围，再选定应当终止的进程，两种结果便都成为证据。',
        hints: ['读者如果首先终止一个进程，而三个信箱全部保留，其余两次操作便不足以区分剩余的配置。', '第一次操作应当把十二种配置分成数目相等的两半。', '甲能否接收某个信箱的消息，关系到读者随后应当终止哪一个进程。'],
    },
];

/** One way for the labels to have been: the box of each kind, and whose the private one is. */
export interface Labels {
    at: readonly number[];
    owner: number;
}
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
export const ways = (l: Level): Labels[] => l.owners.flatMap(owner => ORDERS.map(at => ({ at, owner })));
export const alike = (a: Labels, b: Labels) => a.owner === b.owner && a.at.every((x, i) => x === b.at[i]);

export type Op = { do: 'send' | 'take'; who: number; box: number } | { do: 'end'; who: number };
/** Who may do what is all that the kind of a box decides. */
export function may(c: Labels, op: Exclude<Op, { do: 'end' }>): boolean {
    const kind = c.at.indexOf(op.box);
    if (kind === OPEN) return op.who !== 3;
    return op.do === 'send' || (kind === OWN ? op.who === c.owner : op.who === 1 || op.who === 2);
}

export interface World {
    mail: readonly number[];
    /** Who waits at each box, the first to come first. */
    wait: readonly (readonly number[])[];
    over: readonly number[];
    gone?: number;
    /** Whoever was at a box last, and what came of it. */
    last?: { who: number; box: number; word: string };
}
export const begin = (l: Level): World => ({ mail: BOXES.map(() => l.mail), wait: BOXES.map(() => []), over: [] });
export const waits = (w: World, who: number) => w.wait.findIndex(x => x.includes(who));
export const can = (l: Level, w: World, op: Op) => !w.over.includes(op.who) && (op.do === 'end' ? l.ends.includes(op.who) : waits(w, op.who) < 0 && op.box !== w.gone);
export const moves = (l: Level, w: World): Op[] =>
    WHO.flatMap((_, who): Op[] => [...BOXES.flatMap((box): Op[] => [{ do: 'send', who, box }, { do: 'take', who, box }]), { do: 'end', who }]).filter(op => can(l, w, op));

/** What a reader gets to see of it. */
export interface After {
    word: string;
    world: World;
}
const put = <T>(list: readonly T[], i: number, x: T) => list.map((y, n) => (n === i ? x : y));
export function act(w: World, op: Op, c: Labels): After {
    if (op.do === 'end') {
        const world: World = { ...w, wait: w.wait.map(x => x.filter(p => p !== op.who)), over: [...w.over, op.who], last: undefined };
        if (op.who !== c.owner) return { word: '信箱均在', world };
        const gone = c.at[OWN];
        return { word: `${gone + 1} 号消失`, world: { ...world, gone, mail: put(w.mail, gone, 0), wait: put(world.wait, gone, []) } };
    }
    const { who, box } = op;
    const then = (word: string, more?: Partial<World>, short = word): After => ({ word, world: { ...w, ...more, last: { who, box, word: short } } });
    if (!may(c, op)) return then('拒绝');
    const [first, ...rest] = w.wait[box];
    if (op.do === 'send') return first === undefined ? then('完成', { mail: put(w.mail, box, w.mail[box] + 1) }) : then(`完成，唤醒${WHO[first]}`, { wait: put(w.wait, box, rest) }, '完成');
    return w.mail[box] ? then('完成', { mail: put(w.mail, box, w.mail[box] - 1) }) : then('阻塞', { wait: put(w.wait, box, [...w.wait[box], who]) });
}

interface Part extends After {
    left: Labels[];
}
/** What can come of it, and what each answer would leave. */
function parts(w: World, left: readonly Labels[], op: Op): Part[] {
    const all = new Map<string, Part>();
    for (const c of left) {
        const a = act(w, op, c);
        const p = all.get(a.word);
        if (p) p.left.push(c);
        else all.set(a.word, { ...a, left: [c] });
    }
    return [...all.values()];
}
export const freed = (w: World) => w.wait.every(x => !x.length);

const known = LEVELS.map(() => new Map<string, boolean>());
/** Whether the labels can still be proved in `n` tries, whatever is answered. */
export function sure(level: number, w: World, left: readonly Labels[], n: number): boolean {
    const l = LEVELS[level];
    if (left.length === 1 && (!l.free || freed(w))) return true;
    if (!n) return false;
    const key = [n, w.mail, w.wait.join('/'), w.over, w.gone, left.map(c => `${c.at.join('')}${c.owner}`)].join('|');
    let is = known[level].get(key);
    if (is === undefined) {
        is = moves(l, w).some(op => parts(w, left, op).every(p => sure(level, p.world, p.left, n - 1)));
        known[level].set(key, is);
    }
    return is;
}

export interface Turn extends After {
    op: Op;
    left: Labels[];
}
/** The answers: where two of them tell the reader equally little, `round` decides. */
export function trace(level: number, ops: readonly Op[], round = 0): Turn[] {
    const l = LEVELS[level];
    const turns: Turn[] = [];
    let world = begin(l);
    let left = ways(l);
    for (const op of ops.slice(0, l.tries)) {
        if (!can(l, world, op)) break;
        const n = l.tries - turns.length - 1;
        const worth = (p: Part) => (sure(level, p.world, p.left, n) ? 0 : 100) + p.left.length;
        const all = parts(world, left, op);
        const most = Math.max(...all.map(worth));
        const same = all.filter(p => worth(p) === most);
        const p = same[(round >> turns.length) % same.length];
        turns.push({ op, ...p });
        ({ world, left } = p);
    }
    return turns;
}

export interface Kept {
    round: number;
    ops: readonly Op[];
    /** The reader's own labels, as far as they have got. */
    at: readonly (number | undefined)[];
    owner?: number;
}
const LETTER = { send: 's', take: 't', end: 'e' } as const;
export const pack = (k: Kept) => [k.round, k.ops.map(o => `${LETTER[o.do]}${o.who}${o.do === 'end' ? '' : o.box}`).join(' '), k.at.map(b => b ?? '-').join(''), k.owner ?? '-'].join('|');
export function unpack(text: string, l: Level): Kept {
    const [round = '', ops = '', at = '', owner = ''] = text.split('|');
    const one = (c: string | undefined, of: readonly number[]) => of.find(n => String(n) === c);
    const seen = KINDS.map((_, i) => one(at[i], BOXES));
    return {
        round: Number(round) || 0,
        ops: ops.split(' ').flatMap((o): Op[] => {
            const who = one(o[1], [0, 1, 2, 3]);
            const box = one(o[2], BOXES);
            if (who === undefined) return [];
            return o[0] === 'e' ? [{ do: 'end', who }] : box === undefined ? [] : [{ do: o[0] === 's' ? 'send' : 'take', who, box }];
        }),
        at: seen.map((b, i) => (seen.indexOf(b) === i ? b : undefined)),
        owner: l.owners.length > 1 ? one(owner, l.owners) : l.owners[0],
    };
}
/** Two kinds never have one box: the other gets what this one had. */
export const label = (k: Kept, kind: number, box: number): Kept => ({ ...k, at: k.at.map((b, i) => (i === kind ? (b === box ? undefined : box) : b === box ? k.at[kind] : b)) });
export const labels = (k: Kept): Labels | undefined => (k.owner === undefined || k.at.includes(undefined) ? undefined : { at: k.at as number[], owner: k.owner });

export const named = (op: Op) => (op.do === 'end' ? `终止${WHO[op.who]}` : `${WHO[op.who]}${op.do === 'send' ? '向' : '从'} ${op.box + 1} 号${op.do === 'send' ? '发送' : '接收'}`);

/** The same tries once more, now under labels that are there to be seen. */
export interface Run {
    shown: Labels;
    /** The labels aren't the reader's, and do as well. */
    other: boolean;
    /** A world for each frame. */
    frames: World[];
    /** The try at which the reader's labels would have been answered otherwise. */
    clash?: number;
    won: boolean;
    says: string;
}
export function judge(level: number, turns: readonly Turn[], mine: Labels): Run {
    const l = LEVELS[level];
    const left = turns.length ? turns[turns.length - 1].left : ways(l);
    const frames = [begin(l), ...turns.map(t => t.world)];
    const clash = turns.findIndex(t => !t.left.some(c => alike(c, mine)));
    if (clash >= 0) {
        const { op } = turns[clash];
        const is = act(frames[clash], op, mine);
        const should = op.do !== 'end' ? `${named(op)}消息应当${is.world.last!.word === '拒绝' ? '遭到拒绝' : is.world.last!.word}，而记录为「${turns[clash].world.last!.word}」` : `${WHO[op.who]}终止之后，${is.world.gone === undefined ? '三个信箱都应当保留' : `${is.world.gone + 1} 号信箱应当消失`}，而记录与此不同`;
        return { shown: mine, other: false, frames: [...frames.slice(0, clash + 1), is.world], clash, won: false, says: `标签与第 ${clash + 1} 条记录不符。按照标签，${should}。` };
    }
    const shown = left.find(c => !alike(c, mine));
    if (shown) return { shown, other: true, frames, won: false, says: turns.length ? `另一种配置也给出完全相同的答复，读者还不能排除它。符合全部记录的配置共有 ${left.length} 种。` : `读者还没有取得任何记录，${left.length} 种配置都有可能。` };
    const { wait } = frames[frames.length - 1];
    const won = !l.free || !wait.flat().length;
    const stuck = wait.flatMap((x, box) => (x.length ? [`${x.map(p => WHO[p]).join('、')}仍在等待 ${box + 1} 号信箱的消息`] : []));
    return { shown: mine, other: false, frames, won, says: won ? l.learnt : `读者已经查明三个信箱的类型，然而进程${stuck.join('，')}，不能继续执行。` };
}
