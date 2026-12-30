/* Five services, each in the kernel or outside it, and the way one read of a
   file takes: from the client to the file service, on to the disk, and back.
   Every message goes through the kernel, so whoever stands outside costs a
   crossing in and one out each time they're spoken to. */

export const SERVICES = [
    { name: ['文件', '服务'], size: 10, k: 1 },
    { name: ['磁盘', '驱动'], size: 14, k: 2 },
    { name: ['网络', '协议'], size: 20, k: 3 },
    { name: ['虚拟', '存储器'], size: 6, k: 5 },
    { name: ['调度', '策略'], size: 4, k: 6 },
] as const;
export const [FILE, DISK] = [0, 1];
/** What can't be moved out, in thousands of lines. */
export const CORE = 8;
export const ALL = SERVICES.reduce((sum, s) => sum + s.size, CORE);

export const kernelSize = (out: readonly boolean[]) => SERVICES.reduce((sum, s, i) => sum + (out[i] ? 0 : s.size), CORE);

/* ── the way it goes, on the drawing ── */

export interface Spot {
    x: number;
    y: number;
}
/** Down the drawing in px: boxes above the line and below it, the line, and the
 *  two tracks in the core, for asking and for answering. */
export const Y = { up: 26, line: 116, down: 146, box: 60, core: 218, ask: 230, answer: 242, h: 308 };

/** `x` is the middle of the client's, the file service's and the disk's column. */
export function trail(out: readonly boolean[], dead: readonly boolean[], x: readonly [number, number, number]): Spot[] {
    // In a box the thread goes over from one side to the other, out of sight.
    const inside = (up: boolean) => (up ? Y.up : Y.down) + Y.box - 20;
    const [c, f, d] = x;
    const way: Spot[] = [];
    const to = (px: number, py: number) => way.push({ x: px, y: py });
    to(c + 9, inside(true));
    to(c + 9, Y.ask);
    to(f - 17, Y.ask);
    if (dead[FILE]) to(f - 17, Y.answer);
    else {
        const file = inside(out[FILE]);
        to(f - 17, file);
        to(f + 17, file);
        to(f + 17, Y.ask);
        to(d - 9, Y.ask);
        if (dead[DISK]) to(d - 9, Y.answer);
        else {
            const disk = inside(out[DISK]);
            to(d - 9, disk);
            to(d + 9, disk);
            to(d + 9, Y.answer);
        }
        to(f + 6, Y.answer);
        to(f + 6, file);
        to(f - 6, file);
        to(f - 6, Y.answer);
    }
    to(c - 9, Y.answer);
    to(c - 9, inside(true));
    return way;
}

export interface Trip {
    way: Spot[];
    /** How long the thread is, and how far along it each crossing comes. */
    length: number;
    crossings: { x: number; at: number }[];
    ok: boolean;
    ms: number;
}
/** Px in a ms, and what each crossing holds it up. */
const SPEED = 0.8;
const HOLD = 120;

export function trip(out: readonly boolean[], dead: readonly boolean[], x: readonly [number, number, number]): Trip {
    const way = trail(out, dead, x);
    const crossings: Trip['crossings'] = [];
    let length = 0;
    for (let i = 1; i < way.length; i++) {
        const [a, b] = [way[i - 1], way[i]];
        if (a.y < Y.line !== b.y < Y.line) crossings.push({ x: a.x, at: length + Math.abs(Y.line - a.y) });
        length += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    }
    return { way, length, crossings, ok: !dead[FILE] && !dead[DISK], ms: length / SPEED + crossings.length * HOLD };
}

/** How much of the thread there is after `ms`: it stops for a moment at the line. */
export function reached(t: Trip, ms: number): number {
    let held = 0;
    for (const c of t.crossings) {
        const come = c.at / SPEED + held;
        if (ms <= come) break;
        if (ms <= come + HOLD) return c.at;
        held += HOLD;
    }
    return Math.min(t.length, (ms - held) * SPEED);
}
