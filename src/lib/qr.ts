/* Reads the QR code in a picture: an iPhone's browser has nothing of its own
   for it. Dark is told from light, the three corner squares are found, the
   grid is laid between them and pulled straight along the small squares it
   has all over, and what was still misread is mended by the code's own check
   bytes. Only the ordinary kind is read: dark on light, and not mirrored. */

export interface Picture {
    /** Four bytes a pixel, as a canvas gives them. */
    data: Uint8ClampedArray;
    width: number;
    height: number;
}
/** A pixel covers from its number to the next, so its middle is at a half. */
interface Point {
    x: number;
    y: number;
}
const plus = (p: Point, u: Point, a: number, v: Point = u, b = 0): Point => ({ x: p.x + u.x * a + v.x * b, y: p.y + u.y * a + v.y * b });
const from = (a: Point, b: Point): Point => ({ x: b.x - a.x, y: b.y - a.y });
const far = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/* ── dark and light ── */

interface Shades {
    w: number;
    h: number;
    grey: Uint8Array;
    /** 1 where it's darker than what's around it. */
    dark: Uint8Array;
    /** What counts as dark there, a value for each eight pixels square. */
    line: Uint8Array;
    lines: number;
}
const CELL = 8;
/** Used again for every picture of the same size: a camera has thirty a second. */
let kept: (Shades & { sum: Uint32Array }) | null = null;

/** `reach`: how far around itself a point is compared with, as a share of the picture. */
function shadesOf({ data, width: w, height: h }: Picture, reach: number): Shades {
    const lines = Math.ceil(w / CELL);
    if (kept?.w !== w || kept.h !== h) kept = { w, h, lines, grey: new Uint8Array(w * h), dark: new Uint8Array(w * h), line: new Uint8Array(lines * Math.ceil(h / CELL)), sum: new Uint32Array((w + 1) * (h + 1)) };
    const { grey, dark, line, sum } = kept;
    const s = w + 1;
    for (let y = 0, i = 0; y < h; y++) {
        let row = 0;
        for (let x = 0; x < w; x++, i++) {
            const g = (data[i * 4] * 77 + data[i * 4 + 1] * 151 + data[i * 4 + 2] * 28) >> 8;
            grey[i] = g;
            row += g;
            sum[(y + 1) * s + x + 1] = sum[y * s + x + 1] + row;
        }
    }
    const r = Math.max(CELL, Math.round(Math.min(w, h) * reach));
    for (let cy = 0; cy * CELL < h; cy++)
        for (let cx = 0; cx < lines; cx++) {
            const [mx, my] = [cx * CELL + CELL / 2, cy * CELL + CELL / 2];
            const [x0, x1, y0, y1] = [Math.max(0, mx - r), Math.min(w, mx + r), Math.max(0, my - r), Math.min(h, my + r)];
            const mean = (sum[y1 * s + x1] - sum[y0 * s + x1] - sum[y1 * s + x0] + sum[y0 * s + x0]) / ((x1 - x0) * (y1 - y0));
            // A little under the mean, or an even white would be all specks.
            const limit = Math.max(0, mean * 0.97 - 2);
            line[cy * lines + cx] = limit;
            for (let y = cy * CELL; y < Math.min(h, (cy + 1) * CELL); y++)
                for (let x = cx * CELL, i = y * w + x; x < Math.min(w, (cx + 1) * CELL); x++, i++) dark[i] = grey[i] < limit ? 1 : 0;
        }
    return kept;
}

/* ── the corner squares ── */

interface Corner extends Point {
    /** How wide one square of the code is here, measured level, and how tall. */
    unit: number;
    tall: number;
    seen: number;
}

/** Five runs that are 1 : 1 : 3 : 1 : 1 wide, as they are through the middle of
 *  a corner square whichever way it's crossed: how wide a 1 is, or 0. */
function unitOf(r: number[]): number {
    const unit = (r[0] + r[1] + r[2] + r[3] + r[4]) / 7;
    const near = (n: number, want: number) => Math.abs(n - want * unit) < want * unit * 0.5 + 0.35;
    return unit >= 1 && near(r[0], 1) && near(r[1], 1) && near(r[2], 3) && near(r[3], 1) && near(r[4], 1) ? unit : 0;
}

function cornersIn({ w, h, dark }: Shades): Corner[] {
    /** The five runs through a pixel, along one way, and how far from it the middle one's middle is. */
    const across = (x: number, y: number, dx: number, dy: number) => {
        const runs = [0, 0, 0, 0, 0];
        const walk = (way: 1 | -1) => {
            let [px, py] = way < 0 ? [x, y] : [x + dx, y + dy];
            for (let k = 2; k >= 0 && k <= 4; k += way) while (px >= 0 && py >= 0 && px < w && py < h && dark[py * w + px] === (k + 1) % 2) (runs[k]++, (px += way * dx), (py += way * dy));
        };
        walk(-1);
        const back = runs[2];
        walk(1);
        return { unit: unitOf(runs), off: (runs[2] - back - back + 1) / 2 };
    };
    const found: Corner[] = [];
    const meet = (x: number, y: number) => {
        const down = across(Math.floor(x), y, 0, 1);
        if (!down.unit) return;
        const cy = y + 0.5 + down.off;
        const level = across(Math.floor(x), Math.floor(cy), 1, 0);
        if (!level.unit || level.unit > down.unit * 2.2 || down.unit > level.unit * 2.2) return;
        const cx = Math.floor(x) + 0.5 + level.off;
        if (!across(Math.floor(cx), Math.floor(cy), 1, 1).unit && !across(Math.floor(cx), Math.floor(cy), 1, -1).unit) return;
        const old = found.find(f => Math.abs(f.x - cx) < f.unit * 2 && Math.abs(f.y - cy) < f.unit * 2);
        if (!old) return void found.push({ x: cx, y: cy, unit: level.unit, tall: down.unit, seen: 1 });
        const n = old.seen + 1;
        old.x += (cx - old.x) / n;
        old.y += (cy - old.y) / n;
        old.unit += (level.unit - old.unit) / n;
        old.tall += (down.unit - old.tall) / n;
        old.seen = n;
    };
    const step = Math.max(1, Math.floor(Math.min(w, h) / 360));
    for (let y = step >> 1; y < h; y += step) {
        let [a, b, c, d, e, was] = [0, 0, 0, 0, 0, 0];
        for (let x = 0, i = y * w; x <= w; x++, i++) {
            const now = x < w ? dark[i] : 1 - was;
            if (now === was) {
                e++;
                continue;
            }
            if (was && a && unitOf([a, b, c, d, e])) meet(x - e - d - c / 2, y);
            [a, b, c, d, e, was] = [b, c, d, e, 1, now];
        }
    }
    return found.sort((p, q) => q.seen - p.seen).slice(0, 12);
}

/** Three corners as they sit in a code, the likeliest first: the one between
 *  the others, the one to its right, the one below it. */
function threes(all: Corner[]): [Corner, Corner, Corner][] {
    const out: { three: [Corner, Corner, Corner]; odd: number }[] = [];
    for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++)
            for (let k = j + 1; k < all.length; k++) {
                const three = [all[i], all[j], all[k]];
                const [a, b, c] = three.map((p, m) => ({ p, across: far(three[(m + 1) % 3], three[(m + 2) % 3]) })).sort((p, q) => q.across - p.across);
                const [long, p, q] = [a.across, b.across, c.across];
                const units = three.map(t => t.unit);
                const odd = Math.abs(p - q) / p + Math.abs(long * long - p * p - q * q) / (long * long) + (Math.max(...units) / Math.min(...units) - 1) / 2;
                if (odd > 1 || q < Math.max(...units) * 9) continue;
                const [u, v] = [from(a.p, b.p), from(a.p, c.p)];
                out.push({ three: u.x * v.y - u.y * v.x > 0 ? [a.p, b.p, c.p] : [a.p, c.p, b.p], odd });
            }
    return out.sort((a, b) => a.odd - b.odd).slice(0, 5).map(o => o.three);
}

/* ── the grid ── */

/** Where each point of the code is in the picture. */
type Grid = (x: number, y: number) => Point;

/** The one way of seeing a flat thing at an angle that puts four of its points where they're seen. */
function seen(at: Point[], as: Point[]): Grid | null {
    const m = at.flatMap(({ x, y }, i) => [
        [x, y, 1, 0, 0, 0, -x * as[i].x, -y * as[i].x, as[i].x],
        [0, 0, 0, x, y, 1, -x * as[i].y, -y * as[i].y, as[i].y],
    ]);
    for (let c = 0; c < 8; c++) {
        let top = c;
        for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[top][c])) top = r;
        if (Math.abs(m[top][c]) < 1e-9) return null;
        [m[c], m[top]] = [m[top], m[c]];
        for (let r = 0; r < 8; r++) {
            const f = r === c ? 0 : m[r][c] / m[c][c];
            if (f) for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
        }
    }
    const [a, b, c, d, e, f, g, i] = m.map((r, k) => r[8] / r[k]);
    return (x, y) => {
        const z = g * x + i * y + 1;
        return { x: (a * x + b * y + c) / z, y: (d * x + e * y + f) / z };
    };
}

const versionOf = (n: number) => (n - 17) / 4;
/** Along either side, where the small squares have their middles. */
function middles(n: number): number[] {
    const v = versionOf(n);
    if (v < 2) return [];
    const many = Math.floor(v / 7) + 2;
    const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (many * 2 - 2)) * 2;
    return [6, ...Array.from({ length: many - 1 }, (_, i) => n - 7 - step * (many - 2 - i))];
}

function gridsOf({ w, h, dark }: Shades, [a, b, c]: [Corner, Corner, Corner]): { n: number; at: Grid }[] {
    const isDark = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < w && p.y < h && dark[Math.floor(p.y) * w + Math.floor(p.x)] === 1;

    /** How many squares a side. A line of them, light and dark in turn, runs from
     *  corner to corner: counted, it can't be thrown by the angle it's seen at. */
    const sizes = () => {
        const votes = new Map<number, number>();
        // Seven squares wide seen level, whatever the turn; along its own side it's less by that turn.
        const along = (p: Corner, q: Point) => (p.unit * Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y))) / far(p, q);
        for (const [to, side] of [
            [b, c],
            [c, b],
        ])
            for (const off of [2.8, 3, 3.2]) {
                const way = from(a, side);
                const long = Math.hypot(way.x, way.y);
                const [p, q] = [a, to].map(end => plus(end, way, (off * along(end, plus(end, way, 1))) / long));
                const steps = Math.ceil(far(p, q) * 2);
                let [lights, was] = [0, true];
                for (let i = 0; i <= steps; i++) {
                    const now = isDark(plus(p, from(p, q), i / steps));
                    if (was && !now) lights++;
                    was = now;
                }
                votes.set(lights * 2 + 13, (votes.get(lights * 2 + 13) ?? 0) + 1);
            }
        const guess = (far(a, b) / ((along(a, b) + along(b, a)) / 2) + far(a, c) / ((along(a, c) + along(c, a)) / 2)) / 2 + 7;
        const near = Math.round((guess - 17) / 4) * 4 + 17;
        const counted = [...votes].filter(([n]) => n % 4 === 1 && Math.abs(n - guess) < guess * 0.25 + 4).sort((p, q) => q[1] - p[1]).map(([n]) => n);
        return [...new Set([...counted, near, near - 4, near + 4])].filter(n => n >= 21 && n <= 177).slice(0, 5);
    };

    /** How like a small square it is around a point: 25 when it's one. */
    const like = (p: Point, u: Point, v: Point) => {
        let n = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (isDark(plus(p, u, i, v, j)) === (Math.max(Math.abs(i), Math.abs(j)) !== 1)) n++;
        return n;
    };
    /** The small square nearest a point, no further from it than so many squares. */
    const small = (p: Point, u: Point, v: Point, within: number): Point | null => {
        let [best, score] = [p, 0];
        const look = (round: Point, reach: number, step: number) => {
            const same: Point[] = [];
            let top = 0;
            for (let j = -reach; j <= reach + 1e-9; j += step)
                for (let i = -reach; i <= reach + 1e-9; i += step) {
                    const q = plus(round, u, i, v, j);
                    const s = like(q, u, v) - Math.hypot(i, j) * 0.02;
                    if (Math.floor(s + 0.9) > top) (same.splice(0), (top = Math.floor(s + 0.9)));
                    if (Math.floor(s + 0.9) === top) same.push(q);
                    if (s > score) [best, score] = [q, s];
                }
            return same;
        };
        look(p, within, 0.5);
        if (score < 20) return null;
        // Its very middle: the middle of everywhere it fits as well.
        const same = look(best, 0.6, 0.15);
        return { x: same.reduce((s, q) => s + q.x, 0) / same.length, y: same.reduce((s, q) => s + q.y, 0) / same.length };
    };

    // The further off a corner is the smaller it looks, its area by the cube of that.
    const [za, zb, zc] = [a, b, c].map(p => 1 / Math.cbrt(p.unit * p.tall));
    return sizes().flatMap(n => {
        const roughly: Grid = (x, y) => {
            const [s, t] = [(x - 3.5) / (n - 7), (y - 3.5) / (n - 7)];
            const [ka, kb, kc] = [za * (1 - s - t), zb * s, zc * t];
            const z = ka + kb + kc;
            return { x: (ka * a.x + kb * b.x + kc * c.x) / z, y: (ka * a.y + kb * b.y + kc * c.y) / z };
        };
        const near = roughly(n - 6.5, n - 6.5);
        const fourth = n > 21 ? small(near, from(near, roughly(n - 5.5, n - 6.5)), from(near, roughly(n - 6.5, n - 5.5)), 2 + n * 0.06) : null;
        const last = fourth ? n - 6.5 : n - 3.5;
        const flat = seen(
            [
                { x: 3.5, y: 3.5 },
                { x: n - 3.5, y: 3.5 },
                { x: 3.5, y: n - 3.5 },
                { x: last, y: last },
            ],
            [a, b, c, fourth ?? roughly(last, last)],
        );
        if (!flat) return [];
        const mids = middles(n);
        if (mids.length < 3) return [{ n, at: flat }];

        // A lens bends it a little: how far off each small square is, and between them a share of each.
        const off = mids.map(y =>
            mids.map(x => {
                const p = flat(x + 0.5, y + 0.5);
                const inCorner = (x === 6 && (y === 6 || y === n - 7)) || (x === n - 7 && y === 6);
                const at = inCorner ? null : small(p, from(p, flat(x + 1.5, y + 0.5)), from(p, flat(x + 0.5, y + 1.5)), 1.5);
                return at ? from(p, at) : { x: 0, y: 0 };
            }),
        );
        const place = (t: number) => {
            const k = Math.min(mids.length - 2, Math.max(0, mids.findIndex(m => m + 0.5 > t) - 1));
            const i = t >= mids[mids.length - 1] + 0.5 ? mids.length - 2 : k;
            return { i, share: Math.min(1, Math.max(0, (t - mids[i] - 0.5) / (mids[i + 1] - mids[i]))) };
        };
        const at: Grid = (x, y) => {
            const [p, h, k] = [flat(x, y), place(x), place(y)];
            const top = plus(off[k.i][h.i], from(off[k.i][h.i], off[k.i][h.i + 1]), h.share);
            const low = plus(off[k.i + 1][h.i], from(off[k.i + 1][h.i], off[k.i + 1][h.i + 1]), h.share);
            return plus(p, plus(top, from(top, low), k.share), 1);
        };
        return [
            { n, at },
            { n, at: flat },
        ];
    });
}

/** How light each square of the code is, below nought where dark: its middle
 *  weighed with what's beside it, not one pixel taken at its word. */
function squares({ w, h, grey, line, lines }: Shades, n: number, at: Grid): Float32Array {
    const over = (p: Point) => {
        const [x, y] = [Math.min(w - 1.001, Math.max(0, p.x - 0.5)), Math.min(h - 1.001, Math.max(0, p.y - 0.5))];
        const [x0, y0] = [Math.floor(x), Math.floor(y)];
        const [fx, fy, i] = [x - x0, y - y0, y0 * w + x0];
        const g = (grey[i] * (1 - fx) + grey[i + 1] * fx) * (1 - fy) + (grey[i + w] * (1 - fx) + grey[i + w + 1] * fx) * fy;
        return g - line[Math.floor(y0 / CELL) * lines + Math.floor(x0 / CELL)];
    };
    const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
            const [cx, cy, d] = [x + 0.5, y + 0.5, 0.22];
            out[y * n + x] = 2 * over(at(cx, cy)) + over(at(cx - d, cy)) + over(at(cx + d, cy)) + over(at(cx, cy - d)) + over(at(cx, cy + d));
        }
    return out;
}

/** 1 where dark. In a blurred picture a square by itself is lost in the ones
 *  around it: `sharp` takes that much of each of the four beside it away again. */
function marks(s: Float32Array, n: number, sharp: number): Uint8Array {
    const next = (x: number, y: number) => s[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))];
    return Uint8Array.from(s, (v, i) => {
        const [x, y] = [i % n, Math.floor(i / n)];
        return v * (1 + 4 * sharp) - sharp * (next(x - 1, y) + next(x + 1, y) + next(x, y - 1) + next(x, y + 1)) < 0 ? 1 : 0;
    });
}

/* ── the words ── */

/** Check bytes a block, and blocks, for each size from 1 to 40, at each level of care. */
const CHECKS = {
    L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};
const BLOCKS = {
    L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};
type Level = keyof typeof CHECKS;
export const TABLES = { CHECKS, BLOCKS };

const MASKS: ((x: number, y: number) => boolean)[] = [
    (x, y) => (x + y) % 2 === 0,
    (_, y) => y % 2 === 0,
    x => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** The level and mask, written twice beside the corners: whichever of the 32 there are is nearest to either. */
function formatOf(on: (x: number, y: number) => number, n: number): { level: Level; mask: number } | null {
    let [one, two] = [0, 0];
    for (let i = 0; i < 15; i++) {
        one |= (i < 6 ? on(8, i) : i < 8 ? on(8, i + 1) : i === 8 ? on(7, 8) : on(14 - i, 8)) << i;
        two |= (i < 8 ? on(n - 1 - i, 8) : on(8, n - 15 + i)) << i;
    }
    let [best, off] = [0, 99];
    for (let f = 0; f < 32; f++) {
        let rest = f;
        for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
        const word = ((f << 10) | rest) ^ 0x5412;
        for (const read of [one, two]) {
            let [x, wrong] = [word ^ read, 0];
            for (; x; x &= x - 1) wrong++;
            if (wrong < off) [best, off] = [f, wrong];
        }
    }
    return off > 3 ? null : { level: (['M', 'L', 'H', 'Q'] as const)[best >> 3], mask: best & 7 };
}

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = EXP[i + 255] = x;
    LOG[x] = i;
    x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const times = (a: number, b: number) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
const over = (a: number, b: number) => (a ? EXP[LOG[a] + 255 - LOG[b]] : 0);
/** A polynomial, its lowest power first, at a point. */
const value = (p: ArrayLike<number>, x: number) => {
    let v = 0;
    for (let i = p.length - 1; i >= 0; i--) v = times(v, x) ^ p[i];
    return v;
};

/** Reed–Solomon: puts a block's misread bytes right, if there aren't more than half its check bytes. */
function mend(block: Uint8Array, checks: number): boolean {
    const n = block.length;
    const signs = Array.from({ length: checks }, (_, i) => block.reduce((v, b) => times(v, EXP[i]) ^ b, 0));
    if (signs.every(s => !s)) return true;
    // Berlekamp–Massey: the shortest rule the signs follow; where the errors are is in its roots.
    let [rule, old, wrong, gap, lag] = [[1], [1], 0, 1, 1];
    for (let i = 0; i < checks; i++) {
        let d = signs[i];
        for (let k = 1; k <= wrong; k++) d ^= times(rule[k] ?? 0, signs[i - k]);
        if (!d) {
            lag++;
            continue;
        }
        const next = rule.slice();
        const f = over(d, gap);
        old.forEach((b, k) => (next[k + lag] = (next[k + lag] ?? 0) ^ times(f, b)));
        for (let k = 0; k < next.length; k++) next[k] ??= 0;
        if (wrong * 2 <= i) [old, wrong, gap, lag] = [rule, i + 1 - wrong, d, 1];
        else lag++;
        rule = next;
    }
    if (wrong * 2 > checks) return false;
    const where = Array.from({ length: n }, (_, i) => i).filter(i => !value(rule, EXP[255 - i]));
    if (where.length !== wrong) return false;
    // Forney: how far off each of them is.
    const much = signs.map((_, i) => rule.slice(0, i + 1).reduce((v, r, k) => v ^ times(r, signs[i - k]), 0));
    const slope = rule.map((r, k) => (k % 2 ? r : 0)).slice(1);
    for (const i of where) {
        const x = EXP[255 - i];
        const s = value(slope, x);
        if (!s) return false;
        block[n - 1 - i] ^= times(EXP[i], over(value(much, x), s));
    }
    return true;
}

function bytesOf(m: Uint8Array, n: number): Uint8Array | null {
    const on = (x: number, y: number) => m[y * n + x];
    const f = formatOf(on, n);
    if (!f) return null;
    const v = versionOf(n);
    const mids = middles(n);
    const last = mids.length - 1;
    /** Not data: the corners with what's written beside them, the two lines, the small squares, and from size 7 its number. */
    const fixed = (x: number, y: number) =>
        x === 6 ||
        y === 6 ||
        (x < 9 && y < 9) ||
        (x < 9 && y >= n - 8) ||
        (x >= n - 8 && y < 9) ||
        (v >= 7 && ((x < 6 && y >= n - 11) || (y < 6 && x >= n - 11))) ||
        mids.some((my, j) => Math.abs(y - my) < 3 && mids.some((mx, i) => Math.abs(x - mx) < 3 && !((!i && !j) || (!i && j === last) || (i === last && !j))));

    const [blocks, checks] = [BLOCKS[f.level][v - 1], CHECKS[f.level][v - 1]];
    const words: number[] = [];
    const mask = MASKS[f.mask];
    let [word, bits] = [0, 0];
    for (let right = n - 1; right > 0; right -= 2) {
        if (right === 6) right = 5;
        for (let k = 0; k < n; k++)
            for (const x of [right, right - 1]) {
                const y = (right + 1) & 2 ? k : n - 1 - k;
                if (fixed(x, y)) continue;
                word = (word << 1) | (on(x, y) ^ (mask(x, y) ? 1 : 0));
                if (++bits === 8) (words.push(word), ([word, bits] = [0, 0]));
            }
    }
    // The blocks are dealt out like cards, their data first and their checks after.
    const short = Math.floor(words.length / blocks) - checks;
    const longer = words.length % blocks;
    const all = Array.from({ length: blocks }, (_, b) => new Uint8Array(short + checks + (b >= blocks - longer ? 1 : 0)));
    let k = 0;
    for (let i = 0; i <= short; i++) for (const b of all) if (i < b.length - checks) b[i] = words[k++];
    for (let i = 0; i < checks; i++) for (const b of all) b[b.length - checks + i] = words[k++];
    if (!all.every(b => mend(b, checks))) return null;
    return Uint8Array.from(all.flatMap(b => [...b.subarray(0, b.length - checks)]));
}

const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

function textOf(bytes: Uint8Array, version: number): string | null {
    let at = 0;
    const left = () => bytes.length * 8 - at;
    const take = (n: number) => {
        let v = 0;
        for (; n > 0; n--, at++) v = v * 2 + ((bytes[at >> 3] >> (7 - (at & 7))) & 1);
        return v;
    };
    const band = version < 10 ? 0 : version < 27 ? 1 : 2;
    let text = '';
    while (left() >= 4) {
        const kind = take(4);
        if (!kind) break;
        const long = { 1: [10, 12, 14], 2: [9, 11, 13], 4: [8, 16, 16] }[kind];
        if (!long || left() < long[band]) return null;
        let n = take(long[band]);
        if (kind === 1) {
            for (; n > 0; n -= 3) {
                const k = Math.min(3, n);
                if (left() < k * 3 + 1) return null;
                text += String(take(k * 3 + 1)).padStart(k, '0');
            }
        } else if (kind === 2) {
            for (; n > 1; n -= 2) {
                const two = take(11);
                text += (SIGNS[Math.floor(two / 45)] ?? '') + SIGNS[two % 45];
            }
            if (n) text += SIGNS[take(6)] ?? '';
        } else {
            if (left() < n * 8) return null;
            text += new TextDecoder().decode(Uint8Array.from({ length: n }, () => take(8)));
        }
    }
    return text || null;
}

/* ── all of it ── */

/** How far around itself a point is compared with: one after another till the code is read. */
export const REACHES = [0.1, 0.03, 0.2];

/** What the QR code in a picture says; null when there's none, or none that can be read. */
export function readQr(p: Picture, reaches: readonly number[] = REACHES): string | null {
    for (const reach of reaches) {
        const shades = shadesOf(p, reach);
        for (const three of threes(cornersIn(shades)))
            for (const { n, at } of gridsOf(shades, three)) {
                const light = squares(shades, n, at);
                for (const sharp of [0, 0.25]) {
                    const bytes = bytesOf(marks(light, n, sharp), n);
                    const text = bytes && textOf(bytes, versionOf(n));
                    if (text) return text;
                }
            }
    }
    return null;
}
