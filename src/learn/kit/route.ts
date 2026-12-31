/* Where a wire runs. It hangs loosely from one socket to the other. If a part
   lies in its way it goes round by the corners, the shortest way there is, so
   that no name is crossed out and every wire can be followed by eye. */

export type Dot = { x: number; y: number };
/** A socket: where it is, and which way it faces. */
export interface Plug extends Dot {
    dx: number;
    dy: number;
}
export interface Box {
    l: number;
    t: number;
    r: number;
    b: number;
}
/** What to draw, the same as points a few pixels apart, and where on it a word can stand. */
export interface Way {
    d: string;
    dots: Dot[];
    word: Dot;
}
type Bend = readonly [Dot, Dot, Dot, Dot];

const far = (a: Dot, b: Dot) => Math.hypot(b.x - a.x, b.y - a.y);
const pull = (a: Dot, b: Dot) => Math.min(90, Math.max(22, far(a, b) * 0.45));
const off = (p: Dot, dx: number, dy: number, by: number): Dot => ({ x: p.x + dx * by, y: p.y + dy * by });

/** A wire leaves its socket straight and comes in straight, and hangs a little between. */
const hang = (a: Plug, b: Plug, slack = 1): Bend => {
    const c = pull(a, b) * slack;
    return [a, off(a, a.dx, a.dy, c), off(b, b.dx, b.dy, c), b];
};
const at = ([p, q, r, s]: Bend, t: number): Dot => {
    const u = 1 - t;
    const mix = (k: 'x' | 'y') => u ** 3 * p[k] + 3 * u * u * t * q[k] + 3 * u * t * t * r[k] + t ** 3 * s[k];
    return { x: mix('x'), y: mix('y') };
};
const dotted = (bends: readonly Bend[]) =>
    bends.flatMap((b, i) => {
        const n = Math.max(6, Math.ceil(far(b[0], b[3]) / 4));
        return Array.from({ length: n + (i ? 0 : 1) }, (_, j) => at(b, (j + (i ? 1 : 0)) / n));
    });
const drawn = (bends: readonly Bend[]) => {
    const f = (p: Dot) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    return `M${f(bends[0][0])}${bends.map(b => `C${f(b[1])} ${f(b[2])} ${f(b[3])}`).join('')}`;
};
export const sag = (a: Plug, b: Plug) => drawn([hang(a, b)]);

const within = (p: Dot, o: Box, m: number) => p.x > o.l - m && p.x < o.r + m && p.y > o.t - m && p.y < o.b + m;
/** How much of it lies on parts. By its own sockets it touches them, and that's as it should be. */
const buried = (dots: readonly Dot[], a: Dot, b: Dot, boxes: readonly Box[]) => dots.filter(p => far(p, a) > 7 && far(p, b) > 7 && boxes.some(o => within(p, o, 2))).length;

/** Whether a straight line runs through a box and its margin. */
function through(p: Dot, q: Dot, o: Box, m: number) {
    let [from, to] = [0, 1];
    for (const [s, d, low, high] of [
        [p.x, q.x - p.x, o.l - m, o.r + m],
        [p.y, q.y - p.y, o.t - m, o.b + m],
    ]) {
        if (Math.abs(d) < 1e-6) {
            if (s <= low || s >= high) return false;
            continue;
        }
        const [i, j] = [(low - s) / d, (high - s) / d];
        from = Math.max(from, Math.min(i, j));
        to = Math.min(to, Math.max(i, j));
    }
    return from < to - 1e-6;
}

/** The corners to pass, in order. `worn` counts the wires already round each: the next one goes a little further out. */
function round(a: Plug, b: Plug, boxes: readonly Box[], wide: number, high: number, clear: number, worn: Map<string, number>) {
    const dots: { p: Dot; key: string }[] = [
        { p: off(a, a.dx, a.dy, clear), key: 'a' },
        { p: off(b, b.dx, b.dy, clear), key: 'b' },
    ];
    boxes.forEach((o, i) => {
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            const key = `${i} ${sx} ${sy}`;
            const m = clear + 5 * (worn.get(key) ?? 0);
            const p = { x: sx < 0 ? o.l - m : o.r + m, y: sy < 0 ? o.t - m : o.b + m };
            if (p.x < 2 || p.x > wide - 2 || p.y < 2 || p.y > high - 2) continue;
            if (!boxes.some(x => within(p, x, clear - 1))) dots.push({ p, key });
        }
    });
    const cost = dots.map((_, i) => (i ? Infinity : 0));
    const came: number[] = [];
    const left = new Set(dots.keys());
    while (left.size) {
        const i = [...left].reduce((x, y) => (cost[y] < cost[x] ? y : x));
        left.delete(i);
        if (i === 1 || cost[i] === Infinity) break;
        for (const j of left) {
            // A turn costs something too: of two ways as long, the plainer.
            const c = cost[i] + far(dots[i].p, dots[j].p) + 12;
            if (c < cost[j] && !boxes.some(o => through(dots[i].p, dots[j].p, o, clear - 1))) [cost[j], came[j]] = [c, i];
        }
    }
    if (cost[1] === Infinity) return;
    const by: { p: Dot; key: string }[] = [];
    for (let i = came[1]; i; i = came[i]) by.unshift(dots[i]);
    return by;
}
/** A line drawn in one stroke through all of them. */
function stroke(a: Plug, b: Plug, by: readonly Dot[]): Bend[] {
    const all = [a, ...by, b];
    const lean = all.map((_, i) => {
        if (i === 0) return { x: a.dx, y: a.dy };
        if (i === all.length - 1) return { x: -b.dx, y: -b.dy };
        const n = far(all[i - 1], all[i + 1]) || 1;
        return { x: (all[i + 1].x - all[i - 1].x) / n, y: (all[i + 1].y - all[i - 1].y) / n };
    });
    return all.slice(1).map((q, i) => {
        const c = Math.min(48, far(all[i], q) * 0.38);
        return [all[i], off(all[i], lean[i].x, lean[i].y, c), off(q, lean[i + 1].x, lean[i + 1].y, -c), q];
    });
}

/** All the wires of a board, by `from>to`. */
export function lay(wires: readonly { from: string; to: string }[], plugs: ReadonlyMap<string, Plug>, boxes: readonly Box[], wide: number, high: number) {
    const ways = new Map<string, Way>();
    const worn = new Map<string, number>();
    const words: Dot[] = [];
    for (const w of wires) {
        const [a, b] = [plugs.get(w.from), plugs.get(w.to)];
        if (!a || !b) continue;
        let best: Bend[] = [hang(a, b)];
        let least = buried(dotted(best), a, b, boxes);
        const tryOut = (bends: Bend[]) => {
            const n = buried(dotted(bends), a, b, boxes);
            if (n >= least) return false;
            [best, least] = [bends, n];
            return true;
        };
        for (const slack of [0.6, 0.35]) if (least) tryOut([hang(a, b, slack)]);
        for (const clear of [10, 6]) {
            if (!least) break;
            const by = round(a, b, boxes, wide, high, clear, worn);
            if (by?.length && tryOut(stroke(a, b, by.map(x => x.p)))) for (const { key } of by) worn.set(key, (worn.get(key) ?? 0) + 1);
        }
        const dots = dotted(best);
        ways.set(`${w.from}>${w.to}`, { d: drawn(best), dots, word: a });
    }
    // Its word stands nearer to where it comes from, since many may end at one
    // place, but clear of the socket, of every part and of the other words.
    for (const way of ways.values()) {
        let run = 0;
        const long = way.dots.slice(1).reduce((n, p, i) => n + far(way.dots[i], p), 0);
        const first = Math.min(long / 2, Math.max(26, long * 0.3));
        const fair = way.dots.filter((p, i) => {
            run += i ? far(way.dots[i - 1], p) : 0;
            return run >= first - 2 && run <= Math.max(first, long - 24);
        });
        const free = (p: Dot) => !boxes.some(o => within(p, o, 9)) && !words.some(o => Math.abs(o.x - p.x) < 22 && Math.abs(o.y - p.y) < 18);
        way.word = fair.find(free) ?? fair[0] ?? way.dots[Math.floor(way.dots.length / 2)];
        words.push(way.word);
    }
    return ways;
}
