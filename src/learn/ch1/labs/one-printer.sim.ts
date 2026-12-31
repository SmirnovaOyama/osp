/* Documents, a printer that prints whatever comes in, and the reader's wires
   between them. Who goes on next is nobody's to say, so every order is gone
   through: the first that spoils a sheet, or leaves a document unprinted, is
   the one that's shown. The orders are tried from the most telling on. */

export interface Link {
    from: string;
    to: string;
}
export const DOCS = [
    { name: '甲', title: '《关雎》', lines: ['关关雎鸠', '在河之洲', '窈窕淑女', '君子好逑'] },
    { name: '乙', title: '《蒹葭》', lines: ['蒹葭苍苍', '白露为霜', '所谓伊人', '在水一方'] },
    { name: '丙', title: '《采薇》', lines: ['昔我往矣', '杨柳依依', '今我来思', '雨雪霏霏'] },
] as const;
export const PAGE = 4;
/** After how many lines 甲 comes to a stop. */
const STOP = 2;

/* ── the parts ── */

/** What each is called, with its ways in and its ways out. */
type Kit = Record<string, { name: string; in?: Record<string, string>; out?: Record<string, string> }>;
const WRITER = { text: '内容', ask: '申请', done: '写完' };
const FIRST: Kit = {
    a: { name: '进程甲', out: WRITER },
    b: { name: '进程乙', out: WRITER },
    lock: { name: '锁', in: { take: '占用', free: '释放' } },
    p1: { name: '打印机', in: { in: '入' } },
};
export const KITS: readonly Kit[] = [
    FIRST,
    {
        ...FIRST,
        f1: { name: '文件一', in: { in: '入' }, out: { out: '出' } },
        f2: { name: '文件二', in: { in: '入' }, out: { out: '出' } },
        queue: { name: '队列', in: { in: '入' }, out: { out: '出' } },
        w1: { name: '打印进程', in: { take: '取', read: '读' }, out: { out: '出' } },
    },
    {
        disk: { name: '磁盘', in: { drop: '删除' }, out: { text: '内容' } },
        queue: { name: '队列', in: { in: '入' }, out: { out: '出' } },
        w1: { name: '打印进程一', in: { take: '取', read: '读' }, out: { out: '出', got: '读完' } },
        w2: { name: '打印进程二', in: { take: '取', read: '读' }, out: { out: '出', got: '读完' } },
        p1: { name: '打印机一', in: { in: '入' }, out: { done: '印完', fail: '故障' } },
        p2: { name: '打印机二', in: { in: '入' }, out: { done: '印完', fail: '故障' } },
    },
];
/** A way in, by its own name where its part has several: they don't all take the same. */
const port = (kit: Kit, key: string) => {
    const [id, pin] = key.split('.');
    const { name, in: ways = {} } = kit[id];
    return Object.keys(ways).length > 1 ? `${name}的「${ways[pin]}」` : name;
};
export const pins = (level: number, way: 'in' | 'out') => Object.entries(KITS[level]).flatMap(([id, p]) => Object.keys(p[way] ?? {}).map(pin => `${id}.${pin}`));
/** How many wires a socket takes: what comes out of a process goes to one place, but whoever asks a disk or a queue is given something. */
export const most = (level: number, key: string) => (/^w\d\.take$/.test(key) ? (level === 1 ? 2 : 1) : key === 'disk.text' || key === 'queue.out' || pins(level, 'in').includes(key) ? 6 : 1);

export const spell = (all: readonly Link[]) => all.map(l => `${l.from}>${l.to}`).join(' ');
export const unspell = (text: string): Link[] => text.split(' ').flatMap(x => (/^\w+\.\w+>\w+\.\w+$/.test(x) ? [{ from: x.split('>')[0], to: x.split('>')[1] }] : []));
/** The second level begins with the wires of the first. */
export const START = ['a.text>p1.in b.text>p1.in', '', 'queue.out>w1.take disk.text>w1.read w1.out>p1.in'] as const;

/* ── all the orders ── */

interface Line {
    d: number;
    n: number;
}
export interface Sheet {
    by: number;
    lines: readonly Line[];
    /** It has come out: whole, or torn off by the printer breaking down. */
    out?: 'whole' | 'torn';
}
export interface Shot<S> {
    s: S;
    hop?: Link & { word: string; k?: number };
    /** The wire is used for the first time. */
    first?: boolean;
    bad?: string;
}
export interface Run<S> {
    frames: Shot<S>[];
    won: boolean;
    says: string;
}

/** Goes through every order; gives the first that fails, or else the very first. */
function explore<S>(first: S, moves: (s: S) => Shot<S>[][], end: (s: S) => string | undefined): { shots: Shot<S>[]; says?: string } {
    const fine = new Set<string>();
    const go = (s: S): { shots: Shot<S>[]; says?: string } => {
        const key = JSON.stringify(s);
        if (fine.has(key)) return { shots: [] };
        let kept: Shot<S>[] | undefined;
        for (const move of moves(s)) {
            const cut = move.findIndex(x => x.bad);
            const r = cut < 0 ? go(move[move.length - 1].s) : { shots: [], says: move[cut].bad };
            const shots = [...(cut < 0 ? move : move.slice(0, cut + 1)), ...r.shots];
            if (r.says) return { shots, says: r.says };
            kept ??= shots;
        }
        const says = kept ? undefined : end(s);
        if (!says) fine.add(key);
        return { shots: kept ?? [], says };
    };
    return go(first);
}
function film<S>(first: S, { shots, says }: { shots: Shot<S>[]; says?: string }, learnt: string): Run<S> {
    const used = new Set<string>();
    const frames = [{ s: first }, ...shots].map((x: Shot<S>): Shot<S> => {
        const wire = x.hop && spell([x.hop]);
        if (!wire || used.has(wire)) return x;
        used.add(wire);
        return { ...x, first: true };
    });
    return { frames: [...frames, { s: frames[frames.length - 1].s }], won: !says, says: says ?? learnt };
}

/* ── paper ── */

const open = (sheets: readonly Sheet[], by: number) => sheets.findIndex(x => x.by === by && !x.out);
const swap = <T>(list: readonly T[], i: number, v: T): T[] => list.map((x, j) => (j === i ? v : x));
/** A line more on the printer's paper, which is cut after the fourth. */
function onto(sheets: readonly Sheet[], by: number, line: Line): Sheet[] {
    const i = open(sheets, by);
    const lines = [...(sheets[i]?.lines ?? []), line];
    const sheet: Sheet = { by, lines, ...(lines.length === PAGE ? { out: 'whole' } : {}) };
    return i < 0 ? [...sheets, sheet] : swap(sheets, i, sheet);
}
export const mixed = (x: Sheet) => x.lines.some(l => l.d !== x.lines[0].d);
const good = (sheets: readonly Sheet[], d: number) => sheets.filter(x => x.out === 'whole' && x.lines.length === PAGE && !mixed(x) && x.lines[0].d === d).length;

/* ── the first two levels: two processes write ── */

export interface Writer {
    n: number;
    asked: boolean;
    told: boolean;
}
export interface Front {
    who: readonly Writer[];
    /** 甲 comes to a stop, and only goes on when nothing else can. */
    stops: boolean;
    lock?: number;
    files: readonly (readonly Line[])[];
    queue: readonly number[];
    at?: { d: number; has?: readonly Line[]; n: number };
    sheets: readonly Sheet[];
    /** Whose request came when nobody could take it. */
    lost?: number;
}
const AB = ['a', 'b'];
export const stopped = (s: Front, p: number) => s.stops && p === 0 && s.who[0].n === STOP;
export const ended = (w: Writer) => w.n === PAGE && w.told;

export function front(level: number, links: readonly Link[]): Run<Front> {
    const kit = KITS[level];
    const to = (from: string): string | undefined => links.find(l => l.from === from)?.to;
    const name = (key: string) => kit[key.split('.')[0]].name;
    const words = (l: Line) => DOCS[l.d].lines[l.n];
    const fileOf = (p: number) => ['f1.in', 'f2.in'].indexOf(to(`${AB[p]}.text`) ?? '');

    const judge = (s: Front): string | undefined => {
        const x = s.sheets[s.sheets.length - 1];
        if (!x?.out) return undefined;
        if (!x.lines.length) return '打印进程读取文件时，其中还没有任何文字，打印机因此送出一张白纸。';
        const [{ d }] = x.lines;
        if (mixed(x)) {
            if (fileOf(0) >= 0 && fileOf(0) === fileOf(1)) return '两个进程写入同一个文件，内容在磁盘上已经混杂，打印进程只能照原样印出。';
            if (s.lock !== undefined) return `${name(AB[s.lock])}占用着锁，${name(AB[1 - s.lock])}没有申请锁便送出文字，两份文档因此混杂。`;
            return `同一张纸上依次印着${x.lines.map(l => `「${words(l)}」`).join('')}，两份文档互相混杂。`;
        }
        if (x.lines.length < PAGE) return `纸上只有${name(AB[d])}的 ${x.lines.length} 行文字。打印进程读取文件时，${name(AB[d])}尚未写完。`;
        if (good(s.sheets, d) > 1) return `${name(AB[d])}先后发出两次请求，它的文档因此印出两份。`;
        return undefined;
    };
    /** A line of text comes in somewhere. */
    const text = (s: Front, line: Line, from: string, key: string): Shot<Front> => {
        const hop = { from, to: key, word: words(line), k: line.d + 1 };
        const f = ['f1.in', 'f2.in'].indexOf(key);
        if (f >= 0) return { s: { ...s, files: swap(s.files, f, [...s.files[f], line]) }, hop };
        if (key === 'p1.in') {
            const next = { ...s, sheets: onto(s.sheets, 0, line) };
            return { s: next, hop, bad: judge(next) };
        }
        return { s, hop, bad: key === 'w1.read' ? `打印进程只从文件中读取，${name(from)}直接送来的「${words(line)}」因此丢失。` : `${port(kit, key)}只接收信号，却收到了文字「${words(line)}」。` };
    };
    /** A signal does; nothing, if it has to wait. */
    const signal = (s: Front, p: number, pin: 'ask' | 'done', key: string): Shot<Front> | undefined => {
        const hop = { from: `${AB[p]}.${pin}`, to: key, word: WRITER[pin], k: p + 1 };
        const next = { ...s, who: swap(s.who, p, { ...s.who[p], ...(pin === 'ask' ? { asked: true } : { told: true }) }) };
        if (key === 'lock.take') return s.lock === undefined ? { s: { ...next, lock: p }, hop } : undefined;
        if (key === 'lock.free') return { s: { ...next, lock: undefined }, hop };
        if (key === 'queue.in') return { s: { ...next, queue: [...s.queue, p] }, hop };
        if (key === 'w1.take') return { s: s.at ? { ...next, lost: p } : { ...next, at: { d: p, n: 0 } }, hop };
        return { s, hop, bad: `${port(kit, key)}只接收文字，却收到了${name(hop.from)}的「${WRITER[pin]}」信号。` };
    };
    const write = (s: Front, p: number): Shot<Front> | undefined => {
        const w = s.who[p];
        if (!w.asked) return signal(s, p, 'ask', to(`${AB[p]}.ask`)!);
        if (stopped(s, p)) return undefined;
        if (w.n === PAGE) return w.told ? undefined : signal(s, p, 'done', to(`${AB[p]}.done`)!);
        const key = to(`${AB[p]}.text`);
        if (!key) return { s, bad: `${name(AB[p])}的「内容」没有接通，它的文档无处可去。` };
        return text({ ...s, who: swap(s.who, p, { ...w, n: w.n + 1 }) }, { d: p, n: w.n }, `${AB[p]}.text`, key);
    };
    const print = (s: Front): Shot<Front> | undefined => {
        const { at } = s;
        if (!at) {
            const key = to('queue.out');
            if (!s.queue.length || !key) return undefined;
            const hop = { from: 'queue.out', to: key, word: DOCS[s.queue[0]].name, k: s.queue[0] + 1 };
            if (key !== 'w1.take') return { s, hop, bad: '队列送出的只是一份请求，其中没有文档的内容。' };
            return { s: { ...s, queue: s.queue.slice(1), at: { d: s.queue[0], n: 0 } }, hop };
        }
        if (!at.has) {
            const f = fileOf(at.d);
            if (f < 0) return { s, bad: `磁盘上没有${name(AB[at.d])}的文件，打印进程无从读取。` };
            const from = `f${f + 1}.out`;
            if (to(from) !== 'w1.read') return { s, bad: `打印进程取得了${name(AB[at.d])}的请求，却没有线路读取${name(from)}。` };
            const has = s.files[f];
            const hop = { from, to: 'w1.read', word: `${has.length} 行`, k: at.d + 1 };
            if (has.length) return { s: { ...s, at: { ...at, has } }, hop };
            const next: Front = { ...s, at: undefined, sheets: [...s.sheets, { by: 0, lines: [], out: 'whole' }] };
            return { s: next, hop, bad: judge(next) };
        }
        const key = to('w1.out');
        if (!key) return { s, bad: '打印进程读出了文件，却没有线路通往打印机。' };
        const last = at.n + 1 === at.has.length;
        const x = text({ ...s, at: last ? undefined : { ...at, n: at.n + 1 } }, at.has[at.n], 'w1.out', key);
        const i = open(x.s.sheets, 0);
        // The sheet comes out with the end of the file, whole or not.
        if (x.bad || !last || key !== 'p1.in' || i < 0) return x;
        const next = { ...x.s, sheets: swap<Sheet>(x.s.sheets, i, { ...x.s.sheets[i], out: 'whole' }) };
        return { ...x, s: next, bad: judge(next) };
    };

    /** Why this process's document isn't on paper, now that nothing goes on. */
    const why = (s: Front, p: number): string => {
        const held = s.lock;
        if (held !== undefined && !stopped(s, p) && !ended(s.who[p])) {
            if (held === p) return `${name(AB[p])}已经占用着锁，它再次申请同一把锁，因此永远等待。`;
            if (stopped(s, held)) return `${name(AB[held])}停在第 2 行，仍然占用着锁。打印机空闲，${name(AB[p])}却只能等待。`;
            return `${name(AB[held])}已经写完，锁却没有被释放，${name(AB[p])}因此永远等待。`;
        }
        if (s.lost === p) return `${name(AB[p])}发出请求时，打印进程正在打印另一份文档。没有部件记下这个请求，它因此丢失。`;
        if (s.queue.length) return '队列中已经有请求，却没有进程取走它。';
        if (fileOf(p) >= 0) return `${name(AB[p])}写完了${name(`f${fileOf(p) + 1}`)}，却没有进程得知此事，文件一直留在磁盘上。`;
        return `${name(AB[p])}的文档没有印出。`;
    };
    const moves = (s: Front): Shot<Front>[][] => {
        const far = (p: number) => s.who[p].n + Number(s.who[p].asked);
        const all = [...(far(0) <= far(1) ? [0, 1] : [1, 0]).map(p => write(s, p)), level ? print(s) : undefined].flatMap(x => (x ? [[x]] : []));
        if (all.length || !stopped(s, 0)) return all;
        return [[good(s.sheets, 1) ? { s: { ...s, stops: false } } : { s, bad: why(s, 1) }]];
    };
    const end = (s: Front) => {
        const p = [1, 0].find(d => !ended(s.who[d])) ?? [0, 1].find(d => !good(s.sheets, d));
        return p === undefined ? undefined : why(s, p);
    };

    const begin = (stops: boolean): Front => ({ who: AB.map(id => ({ n: 0, asked: !to(`${id}.ask`), told: !to(`${id}.done`) })), stops, files: [[], []], queue: [], sheets: [] });
    const runs = (level ? [true, false] : [false]).map(stops => film(begin(stops), explore(begin(stops), moves, end), LEVELS[level].learnt));
    return runs.find(r => !r.won) ?? runs[0];
}

/* ── the third: two processes print, and one printer breaks down ── */

export const ROOM = 2;
export interface Back {
    disk: readonly number[];
    /** The third document has found its place on the disk. */
    came: boolean;
    queue: readonly number[];
    at: readonly ({ d: number; has: boolean; n: number } | null)[];
    sheets: readonly Sheet[];
    broken?: number;
    /** What had a document deleted, and what had it queued again. */
    gone: Readonly<Record<number, string>>;
    again: Readonly<Record<number, string>>;
}

export function back(links: readonly Link[]): Run<Back> {
    const kit = KITS[2];
    const to = (from: string) => links.filter(l => l.from === from).map(l => l.to);
    const name = (key: string) => kit[key.split('.')[0]].name;
    const doc = (d: number) => `文档${DOCS[d].name}`;
    /** Where a printing process prints; it stops when that printer breaks down. */
    const prints = (w: number) => ['p1.in', 'p2.in'].indexOf(to(`w${w + 1}.out`)[0] ?? '');
    const dead = (s: Back, w: number) => s.broken !== undefined && prints(w) === s.broken;

    /** Something tells about a document, along all of its wires. */
    const tell = (s: Back, from: string, d: number, keys = to(from)): Shot<Back>[] => {
        const label = kit[from.split('.')[0]].out![from.split('.')[1]];
        const all: Shot<Back>[] = [];
        for (const key of keys) {
            const hop = { from, to: key, word: DOCS[d].name, k: d + 1 };
            const w = ['w1.take', 'w2.take'].indexOf(key);
            if (key === 'disk.drop') s = s.disk.includes(d) ? { ...s, disk: s.disk.filter(x => x !== d), gone: { ...s.gone, [d]: label } } : s;
            else if (key === 'queue.in') s = { ...s, queue: [...s.queue, d], again: { ...s.again, [d]: label } };
            else if (w >= 0) s = s.at[w] || dead(s, w) ? s : { ...s, at: swap(s.at, w, { d, has: false, n: 0 }) };
            else {
                all.push({ s, hop, bad: `${port(kit, key)}只接收文字，却收到了「${label}」信号。` });
                break;
            }
            all.push({ s, hop });
        }
        return all;
    };
    const missing = (d: number, s: Back, w: number): string => {
        const how = s.gone[d];
        if (how === '读完' && s.again[d] === '故障') return `打印进程刚刚读完${doc(d)}，磁盘便删除了它。${name(`p${s.broken! + 1}`)}损坏之后，${doc(d)}无从重印。`;
        if (how === '故障') return `${name(`p${s.broken! + 1}`)}发出「故障」信号，磁盘便删除了${doc(d)}，它因此无从重印。`;
        if (how === '出') return `请求一离开队列，磁盘便删除了${doc(d)}，${name(`w${w + 1}`)}没有内容可读。`;
        return `磁盘已经删除${doc(d)}，队列却再次送出它的请求。`;
    };
    const work = (s: Back, w: number): Shot<Back>[] | undefined => {
        const at = s.at[w];
        const id = `w${w + 1}`;
        if (dead(s, w)) return undefined;
        if (!at) {
            const [d] = s.queue;
            const keys = to('queue.out');
            if (d === undefined || !keys.includes(`${id}.take`)) return undefined;
            const [first] = tell({ ...s, queue: s.queue.slice(1) }, 'queue.out', d, [`${id}.take`]);
            return [first, ...tell(first.s, 'queue.out', d, keys.filter(k => !k.endsWith('.take')))];
        }
        if (!at.has) {
            if (!to('disk.text').includes(`${id}.read`)) return [{ s, bad: `${name(id)}取得了请求，却没有线路读取磁盘。` }];
            if (!s.disk.includes(at.d)) return [{ s, bad: missing(at.d, s, w) }];
            const next = { ...s, at: swap(s.at, w, { ...at, has: true }) };
            return [{ s: next, hop: { from: 'disk.text', to: `${id}.read`, word: doc(at.d), k: at.d + 1 } }, ...tell(next, `${id}.got`, at.d)];
        }
        const [key] = to(`${id}.out`);
        const line = { d: at.d, n: at.n };
        const hop = { from: `${id}.out`, to: key, word: DOCS[at.d].lines[at.n], k: at.d + 1 };
        if (!key) return [{ s, bad: `${name(id)}读出了文档，却没有线路通往打印机。` }];
        const by = prints(w);
        if (by < 0) return [{ s, hop, bad: `${name(key)}收到了文字「${hop.word}」，然而只有打印机能够印出它。` }];
        const last = at.n + 1 === PAGE;
        const next: Back = { ...s, at: swap(s.at, w, last ? null : { ...at, n: at.n + 1 }), sheets: onto(s.sheets, by, line) };
        const sheet = next.sheets[open(s.sheets, by) < 0 ? next.sheets.length - 1 : open(s.sheets, by)];
        let bad: string | undefined;
        if (mixed(sheet) && sheet.out) bad = `两个打印进程同时向${name(`p${by + 1}`)}送出文字，纸上的内容互相混杂。`;
        else if (sheet.out && good(next.sheets, at.d) > 1) bad = s.again[at.d] ? `「${s.again[at.d]}」信号使${doc(at.d)}再次进入队列，它因此印出两份。` : `${doc(at.d)}印出了两份。`;
        return [{ s: next, hop, bad }, ...(sheet.out && !bad ? tell(next, `p${by + 1}.done`, sheet.lines[0].d) : [])];
    };
    const breaks = (s: Back, by: number): Shot<Back>[] => {
        const i = open(s.sheets, by);
        const { d } = s.sheets[i].lines[0];
        const next: Back = { ...s, broken: by, sheets: swap<Sheet>(s.sheets, i, { ...s.sheets[i], out: 'torn' }), at: s.at.map((x, w) => (prints(w) === by ? null : x)) };
        return [{ s: next }, ...tell(next, `p${by + 1}.fail`, d)];
    };
    const moves = (s: Back): Shot<Back>[][] => {
        if (!s.came && s.disk.length < ROOM) return [[{ s: { ...s, came: true, disk: [...s.disk, 2], queue: [...s.queue, 2] } }]];
        const astray = to('queue.out').find(k => /\.(read|in)$/.test(k));
        if (s.queue.length && astray) return [[{ s, hop: { from: 'queue.out', to: astray, word: DOCS[s.queue[0]].name, k: s.queue[0] + 1 }, bad: '队列送出的只是一份请求，其中没有文档的内容。' }]];
        const far = (w: number) => (s.at[w] ? 1 + Number(s.at[w].has) + s.at[w].n : 0);
        const can = s.broken === undefined ? [0, 1].filter(by => open(s.sheets, by) >= 0) : [];
        const soon = can.filter(by => s.sheets[open(s.sheets, by)].lines.length === STOP);
        const works = (far(0) <= far(1) ? [0, 1] : [1, 0]).flatMap(w => {
            const move = work(s, w);
            return move ? [move] : [];
        });
        return [...soon.map(by => breaks(s, by)), ...works, ...can.filter(by => !soon.includes(by)).map(by => breaks(s, by))];
    };
    const end = (s: Back): string | undefined => {
        const lacks = DOCS.map((_, d) => d).filter(d => !good(s.sheets, d));
        if (!lacks.length) return undefined;
        const torn = s.sheets.find(x => x.out === 'torn');
        const printer = s.broken === undefined ? '' : name(`p${s.broken + 1}`);
        if (s.queue.length) return `${printer ? `${printer}损坏之后，` : ''}队列中仍有请求，却没有打印进程取走它们。`;
        if (torn && lacks.includes(torn.lines[0].d)) return `${printer}只印出${doc(torn.lines[0].d)}的 ${torn.lines.length} 行便告损坏。它的请求已经离开队列，因此没有进程重印它。`;
        if (!s.came) return `磁盘只能容纳 ${ROOM} 份文档。印完的文件没有删除，文档丙因此无处存放。`;
        return `${doc(lacks[0])}没有印出，它的请求没有送达任何可用的打印进程。`;
    };
    const begin: Back = { disk: [0, 1], came: false, queue: [0, 1], at: [null, null], sheets: [], gone: {}, again: {} };
    return film(begin, explore(begin, moves, end), LEVELS[2].learnt);
}

export interface Level {
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        learnt: '进程使用打印机之前先申请锁，使用之后释放锁，后来者在此期间等待。这种共享方式称为互斥共享。',
        hints: ['锁在同一时刻只归一个进程占用，其他进程的申请要等到锁被释放才能成功。', '进程在第一行之前发出「申请」，在最后一行之后发出「写完」。'],
    },
    {
        learnt: '进程只写磁盘，唯一的打印进程依次印出写完的文件。一台独占的打印机如同多台，这种技术称为假脱机。',
        hints: ['进程甲停下时，它占用的部件也随之停用。', '磁盘上有两个文件，进程占用其中一个，并不妨碍另一个进程。', '队列只记录请求，不检查文件。请求何时进入队列，决定了打印进程读到几行。'],
    },
    {
        learnt: '文档印完之后，磁盘才删除文件。设备随时可能损坏，只要磁盘上还有副本，系统就能重新完成这项工作。',
        hints: ['打印机损坏时，请求已经离开队列，然而打印机还能发出一个信号。', `磁盘只能容纳 ${ROOM} 份文档，有文件被删除，文档丙才能存入。`, '「读完」与「印完」之间相隔四行，打印机恰好可能在此期间损坏。'],
    },
];
