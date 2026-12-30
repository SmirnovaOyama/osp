/* Nine functions and who calls whom, shared out among modules. Inside a module
   any two may get tangled; a call that leaves its module needs an interface. */

export const NAMES = ['创建进程', '分配内存', '查找目录', '选择进程', '回收内存', '读取文件', '切换现场', '检查越界', '分配盘块'] as const;
export const N = NAMES.length;

/** Whose family each one is: processes, memory, files. The reader isn't told. */
export const FAMILY = [0, 1, 2, 0, 1, 2, 0, 1, 2];

export const CALLS: readonly (readonly [number, number])[] = [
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
];

/** What one call across modules weighs, against 1 for each two that share a module. */
export const WEIGHT = 3;

/** The module each function is in, by number. */
export type Groups = readonly number[];

/** Three by three and all wrong: no two of a family together. */
export const START: Groups = [0, 1, 0, 1, 0, 1, 2, 2, 2];
export const TOGETHER: Groups = NAMES.map(() => 0);
export const APART: Groups = NAMES.map((_, i) => i);

export const isCall = (a: number, b: number) => CALLS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

export function burden(g: Groups) {
    let inside = 0;
    for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) if (g[a] === g[b]) inside++;
    const links = CALLS.filter(([a, b]) => g[a] !== g[b]).length;
    return { inside, links, total: inside + links * WEIGHT, modules: new Set(g).size };
}

/** `i` goes to module `to`, or to a new one of its own. */
export function move(g: Groups, i: number, to: number | null): Groups {
    const others = g.filter((_, n) => n !== i);
    const free = g.findIndex((_, id) => !others.includes(id));
    return g.map((id, n) => (n === i ? (to ?? free) : id));
}

/* ── where they stand ── */

export interface Spot {
    x: number;
    y: number;
}
export interface Ring extends Spot {
    r: number;
}
/** How far from the middle of its module a function stands, by how many share it. */
const REACH = [0, 0, 30, 38, 44, 50, 60, 72, 84, 112];
const RIM = 29;

/** Each module's functions in a ring, as near as can be to where they are, and
 *  no module over another. Rings are listed by module; an empty one has r = 0. */
export function arrange(g: Groups, at: readonly Spot[], w: number, h: number): { spots: Spot[]; rings: Ring[] } {
    const rings: Ring[] = g.map((_, id) => {
        const mine = at.filter((_, i) => g[i] === id);
        const mean = (k: 'x' | 'y') => mine.reduce((sum, p) => sum + p[k], 0) / Math.max(1, mine.length);
        return { x: mean('x'), y: mean('y'), r: mine.length && REACH[mine.length] + RIM };
    });
    const full = rings.filter(c => c.r);
    const keep = (c: Ring) => {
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
    return { spots, rings };
}

/** All nine in one ring, in the order given. */
export const circle = (order: readonly number[], w: number, h: number): Spot[] =>
    NAMES.map((_, i) => {
        const t = (order.indexOf(i) / N) * 2 * Math.PI - Math.PI / 2;
        return { x: w / 2 + Math.cos(t) * REACH[N], y: h / 2 + Math.sin(t) * REACH[N] };
    });
