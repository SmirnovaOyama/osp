import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import { APART, CALLS, FAMILY, N, START, TOGETHER, arrange, burden, circle, move, type Groups } from './regroup.sim.ts';

/** Every way to share out the nine, each once. */
function* all(g: number[] = []): Generator<Groups> {
    if (g.length === N) {
        yield g;
        return;
    }
    for (let id = 0; id <= Math.max(-1, ...g) + 1; id++) yield* all([...g, id]);
}

export default function check(must: Must) {
    must(CALLS.length === 12 && CALLS.filter(([a, b]) => FAMILY[a] === FAMILY[b]).length === 9, '同类函数之间应当有 9 条调用，三类函数之间应当有 3 条调用');
    must(burden(TOGETHER).total === 36 && burden(TOGETHER).links === 0, `九个函数合为一个模块时，总负担是 ${burden(TOGETHER).total}`);
    must(burden(APART).total === 36 && burden(APART).inside === 0, `九个函数拆为九个模块时，总负担是 ${burden(APART).total}`);
    must(burden(START).total === 45, `初始划分的总负担是 ${burden(START).total}`);
    const own = burden(FAMILY);
    must(own.inside === 9 && own.links === 3 && own.total === 18, `按类别划分时，总负担是 ${own.inside} + 3 × ${own.links}`);

    let count = 0;
    let most = 0;
    const least: Groups[] = [];
    for (const g of all()) {
        count++;
        const { total } = burden(g);
        most = Math.max(most, total);
        if (total <= 18) least.push(g);
    }
    must(count === 21147, `九个函数的划分方法有 ${count} 种`);
    must(least.length === 1 && least[0].join() === FAMILY.join(), `总负担不超过 18 的划分方法有 ${least.length} 种`);
    must(most === 45, `最大的总负担是 ${most}`);

    // Moved about at random, they never leave the drawing or lie over one another.
    for (const w of [300, 400]) {
        const r = rand(w);
        let g: Groups = START;
        let at = circle([0, 4, 2, 5, 1, 3, 7, 8, 6], w, 300);
        let bad = '';
        for (let n = 0; n < 1500 && !bad; n++) {
            const i = Math.floor(r() * N);
            if (n % 60 === 59) g = n % 120 === 59 ? TOGETHER : APART;
            else {
                g = move(g, i, r() < 0.35 ? null : oneOf(r, g));
                at = at.map((p, k) => (k === i ? { x: r() * w, y: r() * 300 } : p));
            }
            const { spots, rings } = arrange(g, at, w, 300);
            const full = rings.filter(c => c.r);
            if (full.some((a, k) => full.slice(k + 1).some(b => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 1))) bad = `两个模块互相重叠：${g}`;
            if (spots.some(p => !(p.x > 21 && p.x < w - 21 && p.y > 21 && p.y < 279))) bad = `函数的位置超出了画面：${g}`;
            if (spots.some((p, k) => spots.slice(k + 1).some(q => Math.hypot(p.x - q.x, p.y - q.y) < 45))) bad = `两个函数互相重叠：${g}`;
            const again = arrange(g, spots, w, 300).spots;
            if (again.some((p, k) => Math.hypot(p.x - spots[k].x, p.y - spots[k].y) > 2)) bad = `函数在没有操作时改变了位置：${g}`;
            at = spots;
        }
        must(!bad, `画面宽度为 ${w} 时，${bad}`);
    }
}
