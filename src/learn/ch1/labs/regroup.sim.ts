/* Ten functions and who calls whom, shared out among modules. Inside a module
   any two may get tangled; a call that leaves its module needs an interface.
   A division is then put to the test from the ground up: a module's turn comes
   when every module it calls has passed, so modules that wait for one another
   in a ring never have theirs. */

export const NAMES = ['创建进程', '分配内存', '查找目录', '选择进程', '回收内存', '读取文件', '切换现场', '检查越界', '驱动磁盘', '终止进程'] as const;
export const N = NAMES.length;

/** Whose family each one is: processes, memory, files. The reader isn't told. */
export const FAMILY = [0, 1, 2, 0, 1, 2, 0, 1, 2, 0];

/** From the one that calls to the one it calls. */
export type Call = readonly [from: number, to: number];
const CALLS: readonly Call[] = [
    [0, 3],
    [3, 6],
    [0, 6],
    [1, 4],
    [1, 7],
    [4, 7],
    [2, 5],
    [5, 8],
    [2, 8],
    // A new process needs memory, and its program read in; memory that's short sends pages to disk.
    [0, 1],
    [0, 5],
    [4, 8],
    // One that ends gives its memory back, and the CPU goes to another.
    [9, 4],
    [9, 3],
    [9, 6],
];

/** What one call across modules weighs, against 1 for each two that share a module. */
export const WEIGHT = 3;
/** No division weighs more, on any level. */
export const MOST = 63;

export interface Level {
    calls: readonly Call[];
    limit: number;
    /** How things stand, before anything has been tried. */
    opens: string;
    learnt: string;
    hints: readonly string[];
}
/** Whoever waits for the disk gives the CPU away. */
const YIELD: Call = [8, 3];
/** A transfer needs a buffer. */
const BUFFER: Call = [8, 1];
export const LEVELS: readonly Level[] = [
    {
        calls: CALLS,
        limit: 24,
        opens: '同一模块的每两个函数计 1，跨越模块的每条调用计 3。一个模块所调用的模块全部通过验收，它才能接受验收。',
        learnt: '互相调用的函数归入同一模块，模块之间只剩四条调用。内部联系紧密，外部联系稀疏，模块因此具有独立性。',
        hints: ['十个函数合为一个模块，总负担为 45；十个函数各成一个模块，总负担也是 45。', '一条调用留在模块内部只计 1，跨越模块则计 3。', '没有调用关系的两个函数如果位于同一模块，它们只会增加负担。'],
    },
    {
        calls: [...CALLS, YIELD],
        limit: 35,
        opens: '进程等待磁盘时必须让出 CPU，因此「驱动磁盘」现在还要调用「选择进程」。',
        learnt: '进程管理必须一分为二。进程的调度沉到最底层，进程的控制位于上层，所有的调用一律向下，系统便能逐层得到验证。',
        hints: ['几个模块的调用如果首尾相接，它们便互相等待，没有一个模块能够先通过验收。', '「驱动磁盘」需要「选择进程」，却从不需要「创建进程」和「终止进程」。', '环路消失之后，负担如果仍然过重，原因只有两种：互相调用的函数被分开，或者没有调用关系的函数被合并。'],
    },
    {
        calls: [...CALLS, YIELD, BUFFER],
        limit: 39,
        opens: '驱动程序需要内存作为缓冲区，因此「驱动磁盘」现在还要调用「分配内存」。',
        learnt: '三个函数首尾相接地互相调用，任何拆分都不能消除这条环路。它们只能归入同一模块，作为一个整体接受验证。',
        hints: ['内存不足时，「回收内存」要把页面写入磁盘，而写入磁盘又需要内存。', '函数本身首尾相接时，模块拆得越细，环路反而越长。', '环路如果全部位于一个模块之内，模块之间便没有环路。'],
    },
];

/** The module each function is in, by number. */
export type Groups = readonly number[];

/** All wrong: hardly two of a family together. */
export const START: Groups = [0, 1, 0, 1, 0, 1, 2, 2, 2, 2];
export const pack = (g: Groups) => g.join('');
export const unpack = (text: string): Groups => (/^\d{10}$/.test(text) ? [...text].map(Number) : START);

export function burden(l: Level, g: Groups) {
    let inside = 0;
    for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) if (g[a] === g[b]) inside++;
    const links = l.calls.filter(([a, b]) => g[a] !== g[b]).length;
    return { inside, links, total: inside + links * WEIGHT };
}

/** `i` goes to module `to`, or to a new one of its own. */
export function move(g: Groups, i: number, to: number | null): Groups {
    const others = g.filter((_, n) => n !== i);
    const free = g.findIndex((_, id) => !others.includes(id));
    return g.map((id, n) => (n === i ? (to ?? free) : id));
}
/** Whether two divisions are one and the same, whatever the numbers. */
export const same = (a: Groups, b: Groups) => a.every((x, i) => a.every((y, k) => (x === y) === (b[i] === b[k])));

/* ── the test ── */

export interface Run {
    /** The modules that pass, layer upon layer, the lowest first. */
    layers: number[][];
    /** The same, one after another. */
    order: number[];
    /** The modules that wait for each other in a ring, and all calls that make it one. */
    ring: number[];
    loop: Call[];
    won: boolean;
    says: string;
}

export function judge(l: Level, g: Groups): Run {
    const waits = (a: number, b: number) => a !== b && l.calls.some(([x, y]) => g[x] === a && g[y] === b);
    let left = [...new Set(g)].sort((a, b) => a - b);
    const layers: number[][] = [];
    for (;;) {
        const next = left.filter(a => !left.some(b => waits(a, b)));
        if (!next.length) break;
        layers.push(next);
        left = left.filter(a => !next.includes(a));
    }
    const ring = shortest(left, waits);
    const across = (k: number) => l.calls.filter(([a, b]) => g[a] === ring[k] && g[b] === ring[(k + 1) % ring.length]);
    const won = !left.length && burden(l, g).total <= l.limit;
    return { layers, order: layers.flat(), ring, loop: ring.flatMap((_, k) => across(k)), won, says: won ? l.learnt : left.length ? stuck(ring.map((_, k) => across(k).at(-1)!)) : heavy(l, g) };
}

/** The shortest way from a module back to itself. */
function shortest(among: readonly number[], waits: (a: number, b: number) => boolean): number[] {
    let ways = among.map(a => [a]);
    while (ways.length) {
        const closed = ways.find(w => waits(w.at(-1)!, w[0]));
        if (closed) return closed;
        ways = ways.flatMap(w => among.filter(b => !w.includes(b) && waits(w.at(-1)!, b)).map(b => [...w, b]));
    }
    return [];
}

const stuck = (calls: readonly Call[]) => {
    const [[a, b], [c, d]] = calls;
    return calls.length === 2
        ? `两个模块互相等待：「${NAMES[a]}」调用「${NAMES[b]}」，「${NAMES[c]}」又调用「${NAMES[d]}」，二者都不能先行验收。`
        : `${' 一二三四五六七八九十'[calls.length]}个模块的调用首尾相接，每个模块都在等待下一个模块通过验收，因此验收无法继续。`;
};
function heavy(l: Level, g: Groups) {
    const { inside, links, total } = burden(l, g);
    return `系统逐层通过了验收，然而模块内部${inside ? `有 ${inside} 对牵连` : '没有牵连'}，模块之间${links ? `有 ${links} 条调用` : '没有调用'}，总负担为 ${total}，超过了 ${l.limit}。`;
}

/* ── where they stand ── */

export interface Spot {
    x: number;
    y: number;
}
/** A module as it's drawn, from its middle. One without functions has no width. */
export interface Box extends Spot {
    w: number;
    h: number;
    r: number;
}
export interface Shown {
    spots: Spot[];
    /** By module. */
    boxes: Box[];
    /** How tall a function is: they're all as wide as CHIP. */
    tall: number;
}
export const CHIP = 44;
/** How tall the drawing is, and where in it the bare machine begins, which the lowest layer stands on. */
export const H = 320;
export const GROUND = 292;
/** How far from the middle of its module a function stands, by how many share it. */
const REACH = [0, 0, 30, 38, 44, 50, 60, 72, 84, 98, 110];
const RIM = 29;

/** Each module's functions in a ring, as near as can be to where they are, and
 *  no module over another. */
export function arrange(g: Groups, at: readonly Spot[], w: number, h: number): Shown {
    const rings = g.map((_, id) => {
        const mine = at.filter((_, i) => g[i] === id);
        const mean = (k: 'x' | 'y') => mine.reduce((sum, p) => sum + p[k], 0) / Math.max(1, mine.length);
        return { x: mean('x'), y: mean('y'), r: mine.length && REACH[mine.length] + RIM };
    });
    const full = rings.filter(c => c.r);
    const keep = (c: Box | (typeof rings)[number]) => {
        c.x = Math.min(w - c.r, Math.max(c.r, c.x));
        c.y = Math.min(h - c.r, Math.max(c.r, c.y));
    };
    full.forEach(keep);
    for (let round = 0; round < 3000; round++) {
        let moved = false;
        full.forEach((a, i) =>
            full.slice(i + 1).forEach((b, n) => {
                const d = Math.hypot(b.x - a.x, b.y - a.y);
                const over = a.r + b.r + 4 - d;
                if (over <= 0.5) return;
                moved = true;
                // A little to one side, so that two against a wall get round each other.
                const turn = Math.atan2(b.y - a.y, b.x - a.x) + (d < 1 ? n + 1 : 0.12);
                // The smaller of the two gives way.
                const part = b.r / (a.r + b.r);
                a.x -= Math.cos(turn) * over * part;
                a.y -= Math.sin(turn) * over * part;
                b.x += Math.cos(turn) * over * (1 - part);
                b.y += Math.sin(turn) * over * (1 - part);
                keep(a);
                keep(b);
            }),
        );
        if (!moved) break;
    }
    const spots = at.map(p => ({ ...p }));
    rings.forEach((c, id) => {
        const old = { x: 0, y: 0 };
        const mine = g.flatMap((m, i) => (m === id ? [i] : []));
        for (const i of mine) {
            old.x += at[i].x / mine.length;
            old.y += at[i].y / mine.length;
        }
        const angle = (i: number) => Math.atan2(at[i].y - old.y, at[i].x - old.x);
        mine.sort((a, b) => angle(a) - angle(b) || a - b);
        const step = (2 * Math.PI) / mine.length;
        const off = mine.map((i, n) => angle(i) - n * step);
        const base = Math.atan2(
            off.reduce((sum, t) => sum + Math.sin(t), 0),
            off.reduce((sum, t) => sum + Math.cos(t), 0),
        );
        mine.forEach((i, n) => {
            spots[i] = { x: c.x + Math.cos(base + n * step) * REACH[mine.length], y: c.y + Math.sin(base + n * step) * REACH[mine.length] };
        });
    });
    return { spots, boxes: rings.map(c => ({ ...c, w: c.r * 2, h: c.r * 2 })), tall: CHIP };
}

/** All of them in one ring, in the order given. */
export const circle = (order: readonly number[], w: number, h: number): Spot[] =>
    NAMES.map((_, i) => {
        const t = (order.indexOf(i) / N) * 2 * Math.PI - Math.PI / 2;
        return { x: w / 2 + Math.cos(t) * REACH[N], y: h / 2 + Math.sin(t) * REACH[N] };
    });

const GAP = 6;
/** The layers one on another, with every call going down and, as far as can
 *  be, past the functions it isn't meant for. */
export function stack(l: Level, g: Groups, layers: readonly number[][], w: number, h: number): Shown {
    const wide = (n: number) => n * CHIP + (n + 1) * GAP;
    // On a wide page it doesn't go from wall to wall.
    const span = Math.min(w, 400);
    const per = Math.floor((span - GAP) / (CHIP + GAP));
    // A row holds whole modules; one too wide for a row has two to itself.
    const rows: { modules: number[][]; lean: number }[] = [];
    for (const layer of layers) {
        let room = 0;
        for (const id of layer) {
            const mine = g.flatMap((m, i) => (m === id ? [i] : []));
            const need = wide(mine.length) + GAP * 2;
            if (need - GAP * 2 > room) {
                rows.push({ modules: [], lean: 0 });
                room = mine.length > per ? 0 : span;
            }
            rows.at(-1)!.modules.push(mine);
            room -= need;
        }
    }
    const deep = (row: (typeof rows)[number]) => (row.modules[0].length > per ? 2 : 1);
    const lines = rows.reduce((n, row) => n + deep(row), 0);
    const tall = Math.min(CHIP, Math.floor(h / lines) - 4);
    const pad = Math.min(GAP, Math.max(1, (h / lines - tall) / 2 - 4));
    const air = rows.length > 1 ? Math.min(52, (h - lines * (tall + pad) - rows.length * pad) / (rows.length - 1)) : 0;

    const place = (): Shown => {
        const spots: Spot[] = [];
        const boxes = g.map((): Box => ({ x: w / 2, y: h, w: 0, h: 0, r: 0 }));
        let foot = h;
        for (const row of rows) {
            const size = deep(row) * (tall + pad) + pad;
            const cols = (m: readonly number[]) => Math.ceil(m.length / deep(row));
            const all = row.modules.reduce((sum, m) => sum + wide(cols(m)), 0) + (row.modules.length - 1) * GAP * 2;
            let x = (w - span) / 2 + ((span - all) / 2) * (1 + row.lean);
            for (const m of row.modules) {
                const own = wide(cols(m));
                boxes[g[m[0]]] = { x: x + own / 2, y: foot - size / 2, w: own, h: size, r: 14 };
                m.forEach((i, n) => {
                    spots[i] = { x: x + GAP + CHIP / 2 + (n % cols(m)) * (CHIP + GAP), y: foot - size + pad + tall / 2 + Math.floor(n / cols(m)) * (tall + pad) };
                });
                x += own + GAP * 2;
            }
            foot -= size + air;
        }
        return { spots, boxes, tall };
    };
    const crossed = ({ spots }: Shown) =>
        l.calls.reduce((sum, [a, b]) => {
            if (g[a] === g[b]) return sum;
            const [p, q] = [spots[a], spots[b]];
            const across = (y: number) => p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y);
            const over = spots.reduce((n, c, i) => {
                const [from, to] = [Math.max(p.y, c.y - tall / 2), Math.min(q.y, c.y + tall / 2)];
                const x = [across(from), across(to)];
                const behind = i !== a && i !== b && from < to && Math.min(...x) < c.x + CHIP / 2 + 3 && Math.max(...x) > c.x - CHIP / 2 - 3;
                // Behind a neighbour of either end it's still plain where it goes.
                return n + (behind ? (c.y === p.y || c.y === q.y ? 100 : 1000) : 0);
            }, 0);
            return sum + over + Math.abs(p.x - q.x);
        }, rows.reduce((sum, row) => sum + Math.abs(row.lean) * 60, 0));
    let best = 0;
    /** Keeps what `there` does if it's for the better. */
    const attempt = (there: () => void, back: () => void) => {
        there();
        const now = crossed(place());
        if (now < best - 0.01) best = now;
        else back();
    };
    const swap = <T>(a: T[], i: number, k: number) => () => void ([a[i], a[k]] = [a[k], a[i]]);
    const leans = [-1, 0, 1];
    let least = Infinity;
    let shown = place();
    // It only ever goes downhill, so it sets out from several places.
    for (let start = 0; start < 6; start++) {
        for (const row of rows) {
            row.lean = 0;
            if (start % 2) row.modules.reverse();
            for (const m of row.modules) m.push(...m.splice(0, 1 + (start % 3)).reverse());
        }
        best = crossed(place());
        for (let before = Infinity; best < before - 0.01; ) {
            before = best;
            // To let a call pass by, several rows may have to make way at once.
            if (rows.length < 6)
                for (let n = 0; n < 3 ** rows.length; n++) {
                    const was = rows.map(row => row.lean);
                    attempt(
                        () => rows.forEach((row, i) => (row.lean = leans[Math.floor(n / 3 ** i) % 3])),
                        () => rows.forEach((row, i) => (row.lean = was[i])),
                    );
                }
            for (const row of rows) for (const list of [row.modules, ...row.modules] as unknown[][]) for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) attempt(swap(list, i, k), swap(list, i, k));
        }
        if (best >= least) continue;
        least = best;
        shown = place();
    }
    return shown;
}
