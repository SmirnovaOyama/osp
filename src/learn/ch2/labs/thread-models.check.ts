import type { Must } from '../../../../scripts/learn.ts';
import keys from './thread-models.key.ts';
import { LEVELS, readPlan, run } from './thread-models.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const go = (level: number, text: string) => run(level, readPlan(text, LEVELS[level]));
    const says = (what: string, level: number, text: string, want: string) => is(what, go(level, text).says, want);

    /* the answers shown to whoever asks, and the times told there of the ways that fail */
    const times = (level: number, text: string) => {
        const { frames, turns, idle } = go(level, text);
        return [frames.length - 1, turns, idle];
    };
    const answers = keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => lay[i ? 'six' : 'three'] ?? '');
    is('答案', answers.map((t, i) => go(i, t).won), [true, true, true, true]);
    is('答案中两次读取的时刻', [1, 2].map(i => go(i, answers[i]).reads.flatMap(r => r.map(b => [b.from, b.to]))), [[[4, 6], [15, 21]], [[2, 4], [4, 10]]]);
    is('第二关中一个线程改接 K2 以后空闲的时刻', ['212211', '122211', '112221', '112212'].map(t => go(1, t).cpus[0].find(b => b.kind === 'idle')?.from), [22, 22, 20, 20]);
    is('第四关的用时、切换与空闲', ['123456', '111111', answers[3], '112311'].map(t => times(3, t)), [[36, 12, 0], [32, 0, 8], [30, 4, 2], [32, 8, 0]]);

    is('各关的解法', ['122', '112211', '112322', '111211'].map((t, i) => [go(i, t).won, go(i, t).frames.length - 1]), [[true, 10], [true, 24], [true, 12], [true, 30]]);
    is('上一关的解法', [go(2, '112211').won, go(3, '112211').won, go(3, '112322').won], [false, false, false]);

    says('全部接到一个内核支持线程', 0, '111', '第 2 ms，T1 正在读取磁盘，K1 阻塞。T2、T3 已经就绪，内核却看不见它们，CPU 空闲。');
    says('T2 与读取者同组', 0, '112', '第 5 ms，T1 正在读取磁盘，K1 阻塞。T2 已经就绪，内核却看不见它，CPU 空闲。');
    says('一个线程没有接线', 0, '120', 'T3 没有接到内核支持线程，内核看不见它，CPU 空闲。');
    says('六个线程同组', 1, '111111', '第 13 ms，T3 正在读取磁盘，K1 阻塞。T4、T5、T6 已经就绪，内核却看不见它们，CPU 空闲。');
    says('两个读取者分开', 1, '121222', '第 15 ms，T3、T4 正在读取磁盘，K1、K2 阻塞。T5、T6 已经就绪，内核却看不见它们，CPU 空闲。');
    says('沿用第二关的分组', 2, '112211', '第 2 ms，T3 正在读取磁盘，K1 上的 T1、T2、T5、T6 只能依次执行，另一个 CPU 空闲。');
    says('读取者排在最后', 2, '132233', '第 11 ms，其余线程都已完成，CPU 只能等待 T4 读完磁盘。');
    says('只有一个线程可以执行', 2, '332211', '第 9 ms，只有 T2 可以执行，T4 正在读取磁盘，另一个 CPU 空闲。');
    says('每个线程独占一个内核支持线程', 3, '123456', '六个线程在 36 ms 时才全部完成：计算占用 24 ms，内核切换占用 12 ms，CPU 空闲 0 ms。');
    says('只用一个内核支持线程', 3, '111111', '六个线程在 32 ms 时才全部完成：计算占用 24 ms，内核切换占用 0 ms，CPU 空闲 8 ms。');
    is('最快的接法有所空闲', [go(3, '111211').turns, go(3, '111211').idle], [4, 2]);

    /* every way there is of wiring them all; how the kernel threads are numbered makes no difference */
    const shape = (t: string) => [...t].map(c => [...new Set(t)].indexOf(c) + 1).join('');
    const wins = LEVELS.map((l, level) => {
        const n = l.work.length;
        const whole = l.work.map(([a, b = 0, c = 0]) => a + b + c);
        const load = l.work.reduce((s, [a, , c = 0]) => s + a + c, 0);
        const won: string[] = [];
        let first = Infinity;
        for (let i = 0; i < l.ksts ** n; i++) {
            const t = i.toString(l.ksts).padStart(n, '0').replace(/./g, d => String(Number(d) + 1));
            const r = go(level, t);
            const end = r.frames.length - 1;
            if (r.won) won.push(t);
            if (l.limit) first = Math.min(first, end);
            // All that was done is on the lanes, once, and the time adds up.
            const ran = r.cpus.flat().reduce((s, b) => s + (b.kind === 'runs' ? b.to - b.from : 0), 0);
            if (r.won || l.limit) must(ran === load && r.frames[end].past.every((x, j) => x === whole[j]), `第 ${level + 1} 关 ${t} 没有执行完毕`);
            if (ran + r.idle + r.turns * l.toll !== end * l.cpus || end > l.axis || r.says.length > 57) must(false, `第 ${level + 1} 关 ${t}：${end} ms，${r.says}`);
        }
        if (l.limit) is('最短的用时', first, l.limit);
        return [won.length, [...new Set(won.map(shape))].join(' ')];
    });
    is('全部接法中成功的接法', wins, [[2, '122'], [2, '112211'], [6, '112322'], [30, '111211']]);
    for (let i = 0; i < 4 ** 6; i++) {
        const t = i.toString(4).padStart(6, '0');
        const r = go(2, t);
        must(r.says.length <= 57 && r.frames.length - 1 <= LEVELS[2].axis && !(r.won && t.includes('0')), `没有接完的 ${t}：${r.says}`);
    }
    for (const l of LEVELS) for (const x of [l.learnt, ...l.hints]) must(x.length <= 57, `文字过长：${x}`);
}
