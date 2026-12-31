import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import keys from './regroup.key.ts';
import { arrange, burden, CHIP, circle, FAMILY, GROUND, H, judge, LEVELS, MOST, move, N, NAMES, pack, same, stack, START, unpack, type Groups } from './regroup.sim.ts';

/** Every way to share out the ten, each once. */
function* all(g: number[] = []): Generator<Groups> {
    if (g.length === N) {
        yield g;
        return;
    }
    for (let id = 0; id <= Math.max(-1, ...g) + 1; id++) yield* all([...g, id]);
}
/** '创建 切换 / 读取', by the first two characters; whoever isn't named keeps together with nobody. */
const parts = (text: string): Groups => {
    const sets = text.split(' / ').map(s => s.split(' '));
    return NAMES.map((name, i) => {
        const at = sets.findIndex(s => s.includes(name.slice(0, 2)));
        return at < 0 ? N + i : at;
    });
};

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const TOGETHER = NAMES.map(() => 0);
    const APART = NAMES.map((_, i) => i);
    const [one, two, three] = LEVELS;

    is('两个极端', [burden(one, TOGETHER), burden(one, APART), burden(one, START).total], [{ inside: 45, links: 0, total: 45 }, { inside: 0, links: 15, total: 45 }, 54]);
    is('按类别划分', LEVELS.map(l => burden(l, FAMILY).total), [24, 27, 30]);

    /* all the ways that solve each level */
    const FILES = '查找 读取 驱动';
    const MEMORY = '分配 回收 检查';
    const SCHEDULE = '选择 切换';
    const LOOP = '分配 回收 检查 驱动';
    const answers = [
        [`创建 终止 选择 切换 / ${MEMORY} / ${FILES}`],
        [`创建 终止 / ${MEMORY} / ${FILES} / ${SCHEDULE}`, `创建 / 终止 / ${MEMORY} / ${FILES} / ${SCHEDULE}`, `创建 ${MEMORY} / 终止 / ${FILES} / ${SCHEDULE}`, `创建 / 终止 ${MEMORY} / ${FILES} / ${SCHEDULE}`, `创建 终止 ${MEMORY} / ${FILES} / ${SCHEDULE}`, `创建 分配 / 终止 回收 检查 / ${FILES} / ${SCHEDULE}`],
        [
            `创建 终止 / ${LOOP} / 查找 读取 / ${SCHEDULE}`,
            `创建 / 终止 / ${LOOP} / 查找 读取 / ${SCHEDULE}`,
            `创建 查找 读取 / 终止 / ${LOOP} / ${SCHEDULE}`,
            `创建 查找 读取 / 终止 ${LOOP} / ${SCHEDULE}`,
        ],
    ];
    const every = [...all()];
    is('划分方法的数目', every.length, 115975);
    let most = 0;
    let words = 0;
    let passed = 0;
    LEVELS.forEach((l, n) => {
        const found: Groups[] = [];
        for (const g of every) {
            const r = judge(l, g);
            most = Math.max(most, burden(l, g).total);
            words = Math.max(words, r.says.length);
            if (r.won) found.push(g);
            // In layers or in a ring, and never both.
            const level = (id: number) => r.layers.findIndex(x => x.includes(id));
            const calls = l.calls.filter(([a, b]) => g[a] !== g[b]);
            if (r.ring.length) {
                if (r.order.length + r.ring.length > new Set(g).size || r.ring.some(id => level(id) >= 0) || r.loop.length < r.ring.length || r.loop.some(([a, b]) => g[a] === g[b])) is(`环路 ${pack(g)}`, r, 0);
            } else if (r.order.length !== new Set(g).size || calls.some(([a, b]) => level(g[a]) <= level(g[b]))) is(`层次 ${pack(g)}`, r, 0);
            else if (n === 0) passed++;
        }
        is(`第 ${n + 1} 关的解法数目`, found.length, [1, 6, 12][n]);
        for (const a of answers[n]) must(found.some(g => same(g, parts(a))), `第 ${n + 1} 关：「${a}」应当过关`);
        must(!judge(l, START).won && [l.opens, l.learnt, ...l.hints].every(x => x.length <= 57), `第 ${n + 1} 关的开始或文字`);
    });
    is('最大的总负担、最长的说明、第一关能够逐层验收的划分', [most, words <= 57, passed], [MOST, true, 16871]);
    answers.slice(0, 2).forEach((list, n) => list.forEach(a => must(!judge(LEVELS[n + 1], parts(a)).won, `第 ${n + 1} 关的「${a}」不应当在下一关过关`)));

    /* what the likely mistakes come to */
    const says = (l: (typeof LEVELS)[number], text: string) => {
        const g = parts(text);
        return [burden(l, g).total, judge(l, g).ring.length, judge(l, g).says];
    };
    const wait = (a: string, b: string, c: string, d: string) => `两个模块互相等待：「${a}」调用「${b}」，「${c}」又调用「${d}」，二者都不能先行验收。`;
    is('第二关沿用三大类', says(two, answers[0][0]), [27, 2, wait('创建进程', '读取文件', '驱动磁盘', '选择进程')]);
    is('驱动移入进程模块', says(two, `创建 终止 选择 切换 驱动 / ${MEMORY} / 查找 读取`).slice(0, 2), [32, 2]);
    is('只移出选择进程', says(two, `创建 终止 切换 / ${MEMORY} / ${FILES} / 选择`), [33, 2, wait('终止进程', '选择进程', '选择进程', '切换现场')]);
    is('只移出创建进程', says(two, `创建 / 终止 ${SCHEDULE} / ${MEMORY} / ${FILES}`).slice(0, 2), [30, 3]);
    is('合为一个模块', says(two, NAMES.map(x => x.slice(0, 2)).join(' ')), [45, 0, '系统逐层通过了验收，然而模块内部有 45 对牵连，模块之间没有调用，总负担为 45，超过了 35。']);
    is('第三关沿用第二关', says(three, answers[1][0]), [38, 2, wait('回收内存', '驱动磁盘', '驱动磁盘', '分配内存')]);
    is('第三关把驱动移出', says(three, `创建 终止 / ${MEMORY} / 查找 读取 / 驱动 / ${SCHEDULE}`)[1], 2);
    is('第三关把环路拆成三个模块', says(three, `创建 终止 / 分配 / 回收 检查 / 查找 读取 / 驱动 / ${SCHEDULE}`)[2], '三个模块的调用首尾相接，每个模块都在等待下一个模块通过验收，因此验收无法继续。');

    is('存档', [unpack(pack(START)), unpack('9'), unpack('0123456789')], [START, START, APART]);

    /* the answers shown to whoever asks, and what they say of them and of others */
    const [first, second, third] = keys.map((k: { lay: Record<string, string> }, i) => unpack(k.lay[String(i)]));
    is('答案', [judge(one, first).won, judge(two, second).won, judge(three, third).won], [true, true, true]);
    is('答案的划分', [first, second, third].map((g, i) => same(g, parts(answers[i][0]))), [true, true, true]);
    is('解析：三种划分的负担', [burden(one, first), burden(two, second), burden(three, third)], [{ inside: 12, links: 4, total: 24 }, { inside: 8, links: 9, total: 35 }, { inside: 9, links: 10, total: 39 }]);
    is('解析：最初有 14 条调用跨越模块', burden(one, START).links, 14);
    is('解析：第二关沿用第一关，验收无法开始', judge(two, first).layers, []);
    const inOrder = (l: (typeof LEVELS)[number], g: Groups) => judge(l, g).layers.map(x => x.map(id => NAMES[g.indexOf(id)]).join());
    is('解析：各模块通过的次序', [inOrder(two, second), inOrder(three, third)], [['选择进程', '查找目录', '分配内存', '创建进程'], ['选择进程', '分配内存', '查找目录', '创建进程']]);
    is('解析：驱动磁盘单独组成一个模块', judge(three, move(second, 8, null)).ring.length, 2);
    is('解析：查找目录与读取文件一同移入', burden(three, move(move(third, 2, third[8]), 5, third[8])), { inside: 17, links: 8, total: 41 });

    // Moved about at random, they never leave the drawing or lie over one another.
    for (const w of [328, 343, 640]) {
        const r = rand(w);
        let g: Groups = START;
        let at = circle([0, 4, 2, 5, 1, 3, 7, 8, 6, 9], w, H);
        let bad = '';
        for (let n = 0; n < 1000 && !bad; n++) {
            const i = Math.floor(r() * N);
            if (n % 60 === 59) g = n % 120 === 59 ? TOGETHER : APART;
            else {
                g = move(g, i, r() < 0.35 ? null : oneOf(r, g));
                at = at.map((p, k) => (k === i ? { x: r() * w, y: r() * H } : p));
            }
            const { spots, boxes } = arrange(g, at, w, H);
            const full = boxes.filter(c => c.r);
            if (full.some((a, k) => full.slice(k + 1).some(b => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 1))) bad = `两个模块互相重叠：${g}`;
            if (spots.some(p => !(p.x > 21 && p.x < w - 21 && p.y > 21 && p.y < H - 21))) bad = `函数的位置超出了画面：${g}`;
            if (spots.some((p, k) => spots.slice(k + 1).some(q => Math.hypot(p.x - q.x, p.y - q.y) < CHIP))) bad = `两个函数互相重叠：${g}`;
            if (arrange(g, spots, w, H).spots.some((p, k) => Math.hypot(p.x - spots[k].x, p.y - spots[k].y) > 2)) bad = `函数在没有操作时改变了位置：${g}`;
            at = spots;
        }
        must(!bad, `画面宽度为 ${w} 时，${bad}`);
        // A sample of the towers, and those of the answers, the first of which has no call behind another function.
        for (const [n, l] of LEVELS.entries())
            for (const [k, x] of [...answers[n].map(parts), ...every.filter((_, i) => i % 211 === 0)].entries()) {
                const run = judge(l, x);
                if (run.ring.length) continue;
                const { spots, boxes, tall } = stack(l, x, run.layers, w, GROUND);
                const inside = boxes.every(b => b.x - b.w / 2 > -0.5 && b.x + b.w / 2 < w + 0.5 && b.y - b.h / 2 > -0.5 && b.y + b.h / 2 < GROUND + 0.5);
                const apart = spots.every((p, i) => spots.every((q, j) => i === j || Math.abs(p.x - q.x) >= CHIP || Math.abs(p.y - q.y) >= tall));
                const down = l.calls.every(([a, b]) => x[a] === x[b] || spots[a].y < spots[b].y);
                if (!(inside && apart && down && tall >= 32)) is(`宽度 ${w} 的塔 ${pack(x)}`, [inside, apart, down, tall], 0);
                const behind = l.calls.filter(([a, b]) => x[a] !== x[b] && spots.some((c, i) => i !== a && i !== b && (c.y - spots[a].y) * (c.y - spots[b].y) < 0 && Math.abs(spots[a].x + ((spots[b].x - spots[a].x) * (c.y - spots[a].y)) / (spots[b].y - spots[a].y) - c.x) < CHIP / 2)).length;
                if (k < answers[n].length && behind > (k ? 2 : 0)) is(`宽度 ${w}，第 ${n + 1} 关的第 ${k + 1} 种解法中被函数遮住的调用`, behind, 0);
            }
    }
}
