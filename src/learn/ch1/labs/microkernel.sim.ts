/* Five services, each in the kernel or in a process outside it, alone there or
   together with others. A client reads a file of eight blocks from them while
   some of them crash. Whoever stands in the same place calls one another
   directly; everybody else sends messages, and a message goes through the core. */

export interface Service {
    name: string;
    /** As it's written on its tile. */
    lines: readonly [string, string];
    /** In thousands of lines of code. */
    size: number;
    k: number;
}
export const SERVICES: readonly Service[] = [
    { name: '文件服务', lines: ['文件', '服务'], size: 10, k: 1 },
    { name: '磁盘驱动', lines: ['磁盘', '驱动'], size: 14, k: 2 },
    { name: '网络协议', lines: ['网络', '协议'], size: 20, k: 3 },
    { name: '虚拟存储器', lines: ['虚拟', '存储器'], size: 6, k: 5 },
    { name: '调度策略', lines: ['调度', '策略'], size: 4, k: 6 },
];
export const [FILE, DISK, NET, STORE, SCHED] = [0, 1, 2, 3, 4];
/** What can't be moved out, in thousands of lines. */
export const CORE = 8;
export const ALL = SERVICES.reduce((sum, s) => sum + s.size, CORE);
export const BLOCKS = 8;
/** The blocks the file service has room for. */
export const ROOM = 4;

/* ── where they are ── */

/** One digit for each service: 0 is the kernel, any other the number of its process. */
export type Plan = string;
export const START: Plan = '00000';
/** The processes numbered in the order they first come up, so that no two plans say the same. */
export function tidy(plan: Plan): Plan {
    const seen: string[] = [];
    return [...plan].map(c => (c === '0' ? '0' : String((seen.includes(c) ? seen.indexOf(c) : seen.push(c) - 1) + 1))).join('');
}
export const isPlan = (text: string) => /^[0-5]{5}$/.test(text) && tidy(text) === text;
export const mates = (plan: Plan, i: number) => SERVICES.flatMap((_, n) => (plan[n] === plan[i] ? [n] : []));
/** Moves a service into the kernel, into a process of its own, or in with another one. */
export const move = (plan: Plan, i: number, to: 'kernel' | 'alone' | number) => tidy([...plan].map((c, n) => (n !== i ? c : to === 'kernel' ? '0' : to === 'alone' ? '9' : plan[to])).join(''));
export const kernelSize = (plan: Plan) => SERVICES.reduce((sum, s, i) => sum + (plan[i] === '0' ? s.size : 0), CORE);
/** Which column each stands in: those of one process side by side, whatever else there is between them. */
export function columns(plan: Plan): number[] {
    const order: number[] = [];
    SERVICES.forEach((_, i) => {
        if (!order.includes(i)) order.push(...(plan[i] === '0' ? [i] : mates(plan, i)));
    });
    return SERVICES.map((_, i) => order.indexOf(i));
}

/* ── a run ── */

export type Stop = 'client' | 'core' | 'file' | 'disk';
export interface Frame {
    /** The client's request that's under way: where it goes, and how many stops of that it has made. */
    ask: number;
    path: readonly Stop[];
    upto: number;
    /** Crossings between a process and the kernel, since the run began. */
    crossed: number;
    /** Blocks the client has, and those the disk has been asked for so far. */
    got: number;
    fetched: number;
    /** What the file service holds. */
    held: readonly number[];
    /** The block that was written over one still waited for. */
    spilt?: number;
    /** Those that are down just now. */
    dead: readonly number[];
    halted?: boolean;
    /** The request comes to nothing. */
    failed?: boolean;
}
export interface Run {
    frames: Frame[];
    won: boolean;
    says: string;
}

export interface Level {
    /** The most the kernel may have, in thousands of lines, and the crossings a block may take. */
    size: number;
    cost: number;
    /** Who crashes, once the client has so many blocks. */
    crashes: readonly { who: number; after: number }[];
    /** The reader says how many blocks go with a request. */
    groups?: boolean;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        size: 18,
        cost: 4,
        crashes: [{ who: DISK, after: 4 }],
        learnt: '内核中的错误足以使整个系统停止，进程中的错误只终止这个进程。内核因此只应留下使用最频繁的服务。',
        hints: ['磁盘驱动在内核中崩溃，便会破坏内核的内存。', '客户请求内核中的服务，只需切换 2 次。', '内核除去固有的 8 千行，只剩 10 千行。每次读取都经过的服务最值得占用它。'],
    },
    {
        size: 8,
        cost: 4,
        crashes: [
            { who: NET, after: 2 },
            { who: STORE, after: 4 },
            { who: SCHED, after: 6 },
        ],
        learnt: '切换发生在进程与内核之间。两项服务合为一个进程，彼此直接调用，一半的切换便不再发生。',
        hints: ['网络协议、虚拟存储器、调度策略将先后崩溃，而内核已经容不下任何一项服务。', '8 次切换之中，有 4 次来自文件服务与磁盘驱动之间的消息。', '两项服务如果位于同一个进程，它们的消息便不必经过内核。'],
    },
    {
        size: 8,
        cost: 2,
        crashes: [{ who: DISK, after: 4 }],
        groups: true,
        learnt: '切换的次数取决于消息的条数，而不取决于数据的多少。消息成批传送，微内核便兼有隔离与效率。',
        hints: ['文件服务保存着已打开文件的记录，它不应与磁盘驱动一同终止。', '一条消息无论携带几块数据，它引起的切换次数都相同。', '每块数据要经过两段路程：从磁盘驱动到文件服务，再从文件服务到客户。'],
    },
];

const apart = (plan: Plan) => plan[FILE] !== plan[DISK];
/** The crossings one request takes: the client's to the file service, and that one's to the disk. */
export const perAsk = (plan: Plan) => (plan[FILE] === '0' ? 2 : 4);
export const perFetch = (plan: Plan) => (apart(plan) ? (plan[FILE] === '0' ? 0 : 2) + (plan[DISK] === '0' ? 0 : 2) : 0);
const names = (all: readonly number[]) => all.map(i => SERVICES[i].name).join('、');
const tell = (x: number) => String(Number(x.toFixed(2)));

export function run(level: number, plan: Plan, ask = 1, ahead = 1): Run {
    const l = LEVELS[level];
    if (!l.groups) [ask, ahead] = [1, 1];
    const frames: Frame[] = [];
    let now: Frame = { ask: 0, path: ['client'], upto: 0, crossed: 0, got: 0, fetched: 0, held: [], dead: [] };
    const show = (change: Partial<Frame> = {}) => {
        now = { ...now, ...change };
        frames.push(now);
    };
    const outside = (s: Stop) => s === 'client' || (s === 'file' && plan[FILE] !== '0') || (s === 'disk' && plan[DISK] !== '0');
    const step = (change: Partial<Frame> = {}) => {
        const [a, b] = [now.path[now.upto], now.path[now.upto + 1]];
        show({ upto: now.upto + 1, crossed: now.crossed + Number(outside(a) !== outside(b)), ...change });
    };
    const lose = (says: string): Run => ({ frames, won: false, says });
    const [go, back]: Stop[][] = apart(plan) ? [['core', 'disk'], ['core', 'file']] : [['disk'], ['file']];

    let dragged: string | undefined;
    let asks = 0;
    let fetches = 0;
    const due = [...l.crashes];
    show();
    while (now.got < BLOCKS) {
        while (due.length && due[0].after <= now.got) {
            const { who } = due.shift()!;
            if (plan[who] === '0') {
                show({ dead: [who], halted: true, path: ['client'], upto: 0 });
                return lose(`${SERVICES[who].name}在内核中崩溃，破坏了内核的内存，整个系统停止运行，客户只读到 ${now.got} 块。`);
            }
            const dead = mates(plan, who);
            show({ dead, path: ['client'], upto: 0, held: dead.includes(FILE) ? [] : now.held });
            show({ dead: [] });
            if (dead.includes(FILE)) {
                show({ ask: now.ask + 1, path: ['client', 'core', 'file', 'core', 'client'] });
                for (let n = 0; n < 4; n++) step({ failed: n > 1 });
                return lose(`${SERVICES[who].name}崩溃，同一进程中的文件服务也随之终止，丢失了已打开文件的记录，客户只读到 ${now.got} 块。`);
            }
            if (dead.length > 1) dragged ??= `${SERVICES[who].name}崩溃，同一进程中的${names(dead.filter(i => i !== who))}也随之终止。`;
        }
        const upto = Math.min(BLOCKS, now.got + ask);
        const trips = Math.ceil(Math.max(0, upto - now.fetched) / ahead);
        const path: Stop[] = ['client', 'core', 'file', ...Array.from({ length: trips }, () => [...go, ...back]).flat(), 'core', 'client'];
        show({ ask: now.ask + 1, path, upto: 0 });
        asks++;
        step();
        step();
        for (let t = 0; t < trips; t++) {
            fetches++;
            for (const _ of go) step();
            const all = Array.from({ length: Math.min(ahead, BLOCKS - now.fetched) }, (_, i) => now.fetched + i + 1);
            for (const _ of back.slice(1)) step();
            const over = now.held.length + all.length - ROOM;
            if (over > 0) {
                // The first that has no room goes where the oldest one was.
                const fits = [...now.held, ...all];
                const [lost, spilt] = [fits[0], fits[ROOM]];
                step({ fetched: now.fetched + all.length, held: [spilt, ...fits.slice(1, ROOM)], spilt, failed: true });
                return lose(`缓冲区只有 ${ROOM} 格。第 ${spilt} 块覆盖了第 ${lost} 块，而客户尚未取得第 ${lost} 块，读取因此失败。`);
            }
            step({ fetched: now.fetched + all.length, held: [...now.held, ...all] });
        }
        step();
        step({ got: upto, held: now.held.filter(b => b > upto) });
    }

    const each = now.crossed / BLOCKS;
    const size = kernelSize(plan);
    if (dragged) return lose(dragged);
    if (each > l.cost) return lose(`客户请求 ${asks} 次，每次切换 ${perAsk(plan)} 次；文件服务请求磁盘 ${fetches} 次，每次切换 ${perFetch(plan)} 次。平均每块切换 ${tell(each)} 次。`);
    if (size > l.size) return lose(`每块只切换 ${tell(each)} 次，然而内核有 ${size} 千行，超过了 ${l.size} 千行的限度。`);
    return { frames, won: true, says: l.learnt };
}
