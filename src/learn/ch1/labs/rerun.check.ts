import type { Must } from '../../../../scripts/learn.ts';
import { END, LEAST, LEVELS, MOST, START, lane, moved, orders, result, same, slip, spell, spelt, timed, times, tried, unspell, values, waits, type Arrow } from './rerun.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const short = (says: string) => must(says.length > 0 && says.replace(/`/g, '').length <= 57, `说明过长（${says.length} 字）：${says}`);
    LEVELS.forEach(l => [l.learnt, ...l.hints].forEach(short));

    /* the orders, counted without the arrows' own code */
    const p = LEVELS[1].program;
    const all = orders(p);
    is('次序的种数', [all.length, new Set(all.map(o => result(p, o))).size], [35, 24]);
    is('x 等于 22 的次序', all.filter(o => result(p, o) === 22).map(o => o.join('')), ['0010101']);
    is('x 等于 32 的次序', all.filter(o => result(p, o) === 32).length, 1);
    is('x 的变化', values(p, [0, 0, 1, 0, 1, 0, 1]), [1, 2, 4, 5, 10, 11, 22]);
    is('最后一关的次序', [orders(LEVELS[3].program).length, orders(LEVELS[3].program).filter(o => result(LEVELS[3].program, o) === 16).length], [35, 6]);

    /* the speeds */
    is('最初的速度', [timed(waits(START)).won, timed(waits(START)).order.join(''), result(p, timed(waits(START)).order)], [false, '1010100', 8]);
    is('一种正确的速度', [timed(waits('3333733')).won, timed(waits('3333733')).order.join('')], [true, '0010101']);
    is('保存的等待时间', [waits(''), waits('9999999'), waits('3333733')], [waits(START), waits(START), [3, 3, 3, 3, 7, 3, 3]]);
    is('移动一条语句', [moved(waits(START), 1, 13), moved(waits(START), 0, 40), moved(waits(START), 4, 0)], [[7, 6, 7, 7, 5, 5, 5], [8, 7, 7, 7, 5, 5, 5], [7, 7, 7, 7, 3, 5, 5]]);
    const span = MOST - LEAST + 1;
    let [good, n] = [0, 0];
    for (let c = 0; c < span ** 7; c++) {
        const w = Array.from({ length: 7 }, (_, i) => LEAST + (Math.floor(c / span ** i) % span));
        const t = timed(w);
        n++;
        if (t.won) good++;
        if (c % 97 === 0) {
            short(t.says);
            must(t.won === (result(p, t.order) === 22) && t.end <= END && Math.max(...times(w)) === t.end, `等待时间 ${w.join('')} 的结论有误`);
        }
    }
    must(good / n < 0.05, `随意设置等待时间，过关率为 ${((good / n) * 100).toFixed(1)}%`);

    /* the arrows: every set of them that's small enough */
    const between = (i: number) => {
        const [a, b] = [lane(LEVELS[i].program, 0), lane(LEVELS[i].program, 1)];
        return a.flatMap(s => b.flatMap((t): Arrow[] => [{ from: s.id, to: t.id }, { from: t.id, to: s.id }]));
    };
    /** Sets of exactly `size` arrows between the two that leave only what's wanted. */
    const solve = (level: number, size: number) => {
        const l = LEVELS[level];
        const free = orders(l.program);
        const pool = between(level);
        const seat = free.map(o => new Map(spelt(l.program, o).map((s, i) => [s.id, i])));
        const holds = pool.map(a => seat.reduce((m, at, i) => (at.get(a.from)! < at.get(a.to)! ? m | (1n << BigInt(i)) : m), 0n));
        const wrong = free.reduce((m, o, i) => (result(l.program, o) !== l.want ? m | (1n << BigInt(i)) : m), 0n);
        const out: string[] = [];
        let sets = 0;
        const go = (from: number, left: number, mask: bigint, took: Arrow[]) => {
            if (!left) {
                sets++;
                if (mask && !(mask & wrong)) out.push(spell(took));
                return;
            }
            for (let i = from; i <= pool.length - left; i++) go(i + 1, left - 1, mask & holds[i], [...took, pool[i]]);
        };
        go(0, size, (1n << BigInt(free.length)) - 1n, []);
        return { out, sets };
    };
    is('第二关的解法', solve(1, 1), { out: ['a4>b1'], sets: 24 });
    is('第三关用四支箭头', solve(2, 4).out, []);
    const sort = (s: string) => s.split(' ').sort().join(' ');
    is('第三关的解法', solve(2, 5).out.map(sort), [sort('a2>b1 b1>a3 a3>b2 b2>a4 a4>b3')]);
    is('第四关用两支箭头', solve(3, 2).out, []);
    is('第四关的解法', solve(3, 3).out.map(sort).sort(), [sort('b1>a1 a2>b2 b2>a3'), sort('b1>a1 a2>b2 b3>a3')].sort());

    /* what's said of each */
    const run = (level: number, text: string) => tried(level, unspell(text));
    is('正确的箭头', [run(1, 'a4>b1').won, run(2, 'a2>b1 b1>a3 a3>b2 b2>a4 a4>b3').won, run(3, 'b1>a1 a2>b2 b2>a3').won], [true, true, true]);
    is('上一关的箭头', [run(2, 'a4>b1').won, run(2, 'a4>b1').values], [false, [32]]);
    is('没有箭头', [run(1, '').values.length, run(1, '').slip, result(p, run(1, '').order)], [24, 0, 4]);
    is('箭头不足', [run(1, 'a3>b1').won, run(1, 'a3>b1').values], [false, [25, 26, 28, 32]]);
    is('环路', [run(2, 'a4>b1 b1>a3').stuck, run(2, 'a4>b1 b1>a3').order.length], [true, 2]);
    is('进程内部的环路', [run(2, 'a3>a1').stuck, run(2, 'a3>a1').order.length], [true, 3]);
    is('进程内部已有的次序', run(1, 'a1>a3').values.length, 24);
    is('次序有误', [run(2, 'a2>b1 b1>a3 a3>b2 b2>a4 a4>b3 a3>b1').stuck, run(2, 'a1>b1 b1>a2 a3>b2 b2>a4 a4>b3').values], [true, [18]]);
    is('箭头过多', [run(1, 'a4>b1 a1>b1').won, run(3, 'b1>a1 a1>b2 b2>a3 a2>b3').won, run(3, 'b1>a1 a1>b2 b2>a3 a2>b3').left], [false, false, 6]);
    // Every place where the order changes hands, as the level before had it: one order is left of six.
    is('最后一关沿用上一关的办法', [run(3, 'b1>a1 a2>b2 b2>a3 a4>b3').won, run(3, 'b1>a1 a2>b2 b2>a3 a4>b3').says], [false, 'x 始终等于 16，箭头却多于三支。箭头只允许 1 种次序，而得到 16 的次序共有 6 种。']);
    is('保存的箭头', [spell(unspell('a4>b1 b1>a3')), unspell('a5>b1 a1>a1 x'), same({ from: 'a1', to: 'b1' }, { from: 'a1', to: 'b1' })], ['a4>b1 b1>a3', [], true]);

    /* anything drawn at random comes to an end, and rarely to the right one */
    let seed = 7;
    const next = (m: number) => (seed = (seed * 48271) % 2147483647) % m;
    for (const level of [1, 2, 3]) {
        const l = LEVELS[level];
        const ids = l.program.map(s => s.id);
        let [won, rounds] = [0, 1500];
        for (let t = 0; t < rounds; t++) {
            const arrows: Arrow[] = [];
            for (let i = 1 + next(l.most + 1); i; i--) {
                const a = { from: ids[next(7)], to: ids[next(7)] };
                if (a.from !== a.to && !arrows.some(b => same(a, b))) arrows.push(a);
            }
            const r = tried(level, arrows);
            short(r.says);
            if (r.won) won++;
            must(r.stuck === !r.values.length && (r.stuck || r.order.length === 7), `箭头 ${spell(arrows)} 的执行没有结束`);
            must(r.won === (r.values.join() === String(l.want) && arrows.length <= l.most), `箭头 ${spell(arrows)} 的结论有误`);
            must(r.won || r.stuck || r.slip === undefined || slip(level, r.order) === r.slip, `箭头 ${spell(arrows)} 所指的位置有误`);
        }
        must(won / rounds < 0.05, `第 ${level + 1} 关随意画箭头，过关率为 ${((won / rounds) * 100).toFixed(1)}%`);
    }
}
