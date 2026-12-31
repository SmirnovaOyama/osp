import type { Must } from '../../../../scripts/learn.ts';
import keys from './seven-states.key.ts';
import { can, first, follow, gaps, inside, LEVELS, over, pieces, ROOM, state, step, type Frame } from './seven-states.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    /** How it ends when the rest of the time is let go by. */
    const play = (level: number, orders: string) => {
        const r = follow(level, orders.padEnd(LEVELS[level].limit, '.'));
        return { ...r, end: r.frames.length - 1 };
    };
    const says = (level: number, orders: string) => play(level, orders).says;
    const three = LEVELS[1];

    /* the answers shown to whoever asks, each gone along to its very end */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => [follow(i, lay[i] ?? '').won, lay[i]?.length === follow(i, lay[i] ?? '').frames.length - 1, lay[i]?.length]), [[true, true, 11], [true, true, 15], [true, true, 14]]);

    /* the ways through that are meant */
    const one = play(0, '...1....1');
    is('第一关的转换', [one.won, one.walked], [true, ['new>ready', 'ready>run', 'run>block', 'block>blockS', 'blockS>readyS', 'readyS>ready', 'ready>run', 'run>end']]);
    is('第二关', [play(1, '...13.....1').won, play(1, '...13.....1').end], [true, 15]);
    is('第三关', [play(2, '...13...313').won, play(2, '....13..31.3').won, play(2, '...13...313').end], [true, true, 14]);

    /* and those that aren't */
    is('第一关从不挂起', says(0, ''), '进程已经终止，但是它没有经过「静止就绪」和「静止阻塞」状态。');
    is('第一关过早激活', says(0, '...11'), '进程已经终止，但是它没有经过「静止就绪」状态。');
    is('第一关从外存开始', says(0, '11..1...1'), '进程经过了全部七种状态，但是它转换了 9 次。');
    is('第一关不激活', says(0, '1'), '时间已到 16 ms，进程仍未终止。');
    is('从不挂起', says(1, ''), 'CPU 从 12 ms 空闲到 15 ms。起初，P3 未被激活。');
    is('两个进程占满内存', says(1, '..........3'), 'CPU 从 6 ms 空闲到 8 ms。起初，P1、P2 在内存中等待，P3 未被激活。');
    is('第二关的解法进入第三关', says(2, '...13.....1'), 'CPU 从 10 ms 空闲到 11 ms。起初，P1 正在调入内存，P3 在内存中等待。');

    /* everything the reader can do, ms by ms: states that are alike are gone on with once */
    type Seen = { f: Frame; ways: number; luck: number };
    const key = (f: Frame) => JSON.stringify([f.procs.map(p => [p.stage, p.left, p.inside]), f.queue, f.running]);
    const moves = (f: Frame) => f.procs.flatMap((_, i) => (can(f, i) ? [i] : []));
    /** When all can be done by at the soonest, in how many ways, and how likely by chance. */
    const search = (may: (f: Frame, i: number) => boolean = () => true) => {
        let now = new Map<string, Seen>([['', { f: first(three), ways: 1, luck: 1 }]]);
        const ends: [number, number, number][] = [];
        for (let t = 0; t <= 21 && ends.length < 2; t++) {
            const won = [...now.values()].filter(s => over(s.f));
            if (won.length) ends.push([t, won.reduce((n, s) => n + s.ways, 0), won.reduce((n, s) => n + s.luck, 0)]);
            const next = new Map<string, Seen>();
            for (const { f, ways, luck } of now.values()) {
                if (over(f)) continue;
                const all = [undefined, ...moves(f)];
                for (const i of all) {
                    if (i !== undefined && !may(f, i)) continue;
                    const g = step(three, f, i);
                    if (inside(g) > ROOM) is('内存中的进程', inside(g), ROOM);
                    if (g.did.filter(d => d === 'run').length > 1) is('CPU 上的进程', g.did, 1);
                    const k = key(g);
                    const s = next.get(k);
                    if (s) {
                        s.ways += ways;
                        s.luck += luck / all.length;
                    } else next.set(k, { f: g, ways, luck: luck / all.length });
                }
            }
            now = next;
        }
        return ends;
    };
    const all = search();
    is('最短的时间', all[0].slice(0, 2), [LEVELS[2].limit, 84]);
    is('第二关的过关率低于万分之二', all[0][2] + all[1][2] < 0.0002, true);
    is('从不挂起的用时', search((f, i) => !f.procs[i].inside && f.procs[i].stage > 0)[0][0], 20);
    is('不挂起阻塞进程的用时', search((f, i) => state(f, i) !== 'block')[0][0], 17);
    is('不激活阻塞进程的用时', search((f, i) => state(f, i) !== 'blockS')[0][0], LEVELS[1].limit);

    /* whatever is done, it ends, and what's said of it fits */
    let r = 7;
    const chance = (n: number) => Math.floor(((r = (r * 48271) % 2147483647) / 2147483647) * n);
    const won = [0, 0, 0];
    const N = 4000;
    LEVELS.forEach((l, level) => {
        for (let n = 0; n < N; n++) {
            let f = first(l);
            let orders = '';
            while (!over(f) && orders.length < l.limit) {
                const m = [undefined, ...moves(f)];
                const i = m[chance(m.length)];
                orders += i === undefined ? '.' : i + 1;
                f = step(l, f, i);
            }
            const run = follow(level, orders);
            if (run.won) won[level]++;
            const t = run.frames.length - 1;
            if (!run.over || !run.says || run.says.length > 57 || t !== orders.length) is(`第 ${level + 1} 关 ${orders} 的结尾`, [run.over, run.says, t], 0);
            if (run.won && level && t !== l.jobs.flatMap(j => [j[0], j[2]]).reduce((a, b) => a + b, 1) + gaps(run.frames).reduce((a, g) => a + g.to - g.from, 0)) is(`${orders} 的空闲`, gaps(run.frames), 0);
            l.jobs.forEach((job, i) => {
                const p = pieces(l, run.frames, i);
                const sum = (io: boolean) => p.filter(x => x.io === io).reduce((a, x) => a + x.to - x.from, 0);
                if (sum(true) !== job[1] || sum(false) !== job[0] + job[2] || p.some((x, n) => n && x.from < p[n - 1].to)) is(`${orders} 中 P${i + 1} 的各段`, p, job);
            });
        }
    });
    is('随机操作的过关率', [won[0] / N < 0.05, won[1], won[2]], [true, 0, 0]);
    is('说明与提示的长度', LEVELS.flatMap(l => [l.learnt, ...l.hints]).filter(x => x.length > 57), []);
    is('错误的存档', follow(1, '3x9').frames.length, 2);
}
