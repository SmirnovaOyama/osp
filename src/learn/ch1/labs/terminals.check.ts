import type { Must } from '../../../../scripts/learn.ts';
import answers from './terminals.key.ts';
import { judge, LEVELS, START, waitedFor } from './terminals.sim.ts';

/** How wide it is set, in Chinese characters. */
const wide = (t: string) => [...t.replace(/`/g, '')].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const tried = (level: number, code: string) => {
        const r = judge(level, code);
        must(wide(r.says) <= 57 && r.frames.length <= 240, `关 ${level + 1}：说明过长，或者帧数过多：${r.says}`);
        return r;
    };

    const round = 'return (cur + 1) % n;';
    const slices = (q: number) => `if (used < ${q}) return cur;\n${round}`;
    /** On to the next that has work. `stay`: whether the one that has the CPU keeps it. */
    const search = (stay: string) => `if (${stay}) return cur;\nfor (int i = 1; i <= n; i++)\n  if (want[(cur + i) % n]) return (cur + i) % n;\nreturn -1;`;
    const keys = 'for (int i = 0; i < n; i++)\n  if (key[i]) return i;\n';
    const marked = (q: number, stay = ' && want[cur]') => `${keys}if (used < ${q}${stay}) return cur;\nfor (int i = 1; i <= n; i++)\n  if (want[(mark + i) % n]) return mark = (mark + i) % n;\nreturn -1;`;
    const good = search('used < 18 && want[cur]');

    /* the answers shown to whoever asks, and the longest wait their reasons speak of */
    const shown = answers.map((k, i) => tried(i, k.lay.pick));
    is('答案', shown.map(r => r.won), [true, true, true, true]);
    is('解析所说的最长等待', shown.slice(0, 3).map(({ frames }) => frames[frames.length - 1].worst), [63, 1982, 82]);
    is('解析所引的代码都在答案或者最初的程序中', answers.flatMap(k => [...k.why.join('').matchAll(/`([^`]+)`/g)].map(c => c[1]).filter(c => !`${START}\n${k.lay.pick}`.includes(c))), []);

    /* what solves each level: the last program solves them all */
    is('关 1：逐一轮转', tried(0, round).won, true);
    is('关 1：时间片不超过 31 ms', [31, 32].map(q => tried(0, slices(q)).won), [true, false]);
    is('关 2：唯一的时间片', Array.from({ length: 40 }, (_, i) => i + 1).filter(q => tried(1, slices(q)).won), [18]);
    is('关 3：越过空闲的终端', tried(2, good).won, true);
    is('关 4：记住轮转的位置', tried(3, marked(18)).won, true);
    is('最后的程序适用于各关', LEVELS.map((_, i) => tried(i, marked(18)).won), [true, true, true, true]);
    is('另一种写法', tried(2, 'int i = cur;\nif (used < 18 && want[i]) return i;\ndo {\n  i = (i + 1) % n;\n} while (!want[i] && i != cur);\nreturn want[i] ? i : -1;').won, true);

    /* what held in one level fails in the next */
    is('上一关的程序', [judge(1, round).won, judge(2, slices(18)).won, judge(3, good).won], [false, false, false]);

    const WRONG: [number, string, string][] = [
        [0, START, 'CPU 始终停留在 23 号终端，它的程序没有结束，其余终端再也没有得到响应。'],
        [0, 'return cur;', 'CPU 始终停留在 0 号终端，其余终端再也没有得到响应。'],
        [0, 'return cur + 1;', '`cur` 为 63 时，`pick()` 选定 64 号终端，而终端的编号只有 0 至 63。'],
        [0, 'if (used < 5) return cur;', '`pick()` 执行到末尾，没有选定占用 CPU 的终端。'],
        [0, 'while (1);', '第 2 行的重复没有结束，操作系统自身陷入了死循环。'],
        [1, round, 'CPU 更换终端 1400 次，每次耗费 2 ms，有效时间只有 33.3%。'],
        [1, slices(17), 'CPU 更换终端 221 次，每次耗费 2 ms，有效时间只有 89.4%。'],
        [1, slices(19), '0 号终端等待 2.08 秒才得到响应，期限是 2 秒。'],
        [1, slices(50), '58 号终端等待 3.00 秒仍未得到响应，期限是 2 秒。'],
        [1, 'return 1 - cur;', 'CPU 始终往返于 0 至 1 号终端之间，2 号终端等待 3.00 秒仍未得到响应。'],
        [1, START, 'CPU 始终停留在 0 号终端，它的程序没有结束，其余终端再也没有得到响应。'],
        [2, slices(18), 'CPU 更换终端 11 次，其中 10 次换到没有工作的终端，31 号终端等待 0.24 秒仍未得到响应。'],
        [2, `if (used < 18 && want[cur]) return cur;\n${round}`, 'CPU 更换终端 59 次，其中 56 次换到没有工作的终端，68 号终端等待 0.23 秒仍未得到响应。'],
        [2, good.replace('return -1;', round).replace('<= n', '< n'), 'CPU 更换终端 48 次，其中 11 次换到没有工作的终端，有效时间只有 84.8%。'],
        [2, good.replace('int i = 1', 'int i = 0'), '90 号终端等待 0.27 秒才得到响应，其间 31 号终端连续执行了 90 ms，期限是 0.1 秒。'],
        [2, search('used < 18'), 'CPU 在没有工作的终端上停留了 66 ms，有效时间只有 83.6%。'],
        [2, good.replace('<= n', '< n'), '`pick()` 使 CPU 空闲了 352 ms，90 号终端却有工作，它等待 0.39 秒才得到响应。'],
        [2, 'if (used < 18 && want[cur]) return cur;\nint i = (cur + 1) % n;\nwhile (!want[i]) i = (i + 1) % n;\nreturn i;', '全部终端都已空闲，第 4 行的重复永远不会停止，操作系统自身陷入了死循环。'],
        [3, good, '40 号终端的用户键入字符之后，等待 0.68 秒才得到响应，期限是 0.05 秒。'],
        [3, keys + good, 'CPU 始终往返于 40 至 53 号终端之间，7 号终端等待 3.50 秒仍未得到响应。'],
        [3, marked(18, ''), 'CPU 在没有工作的终端上停留了 320 ms，有效时间只有 83.2%。'],
    ];
    for (const [i, code, says] of WRONG) is(`关 ${i + 1}：${code}`, [tried(i, code).won, tried(i, code).says], [false, says]);
    /* a wait that's told of is the one that stands under the room */
    for (const [i, code, says] of WRONG) {
        const { frames } = judge(i, code);
        const [L, last, told] = [LEVELS[i], frames[frames.length - 1], /等待 ([\d.]+) 秒/.exec(says)?.[1]];
        const shown = says.includes('键入字符') ? waitedFor(last.keyWorst, L.keyLimit!) : waitedFor(last.worst, L.limit);
        if (told) is(`关 ${i + 1}：说明中的等待时间与读数一致`, told, shown);
    }
    is('刚刚超过期限的等待写到毫秒', [waitedFor(2001, 2000), waitedFor(2081, 2000), waitedFor(1982, 2000)], ['2.001', '2.08', '1.98']);

    /* frames go forward, and what they show is what was judged */
    for (const [i, code] of [[0, round], [1, slices(18)], [2, good], [3, marked(18)]] as const) {
        const { frames } = judge(i, code);
        const [L, last] = [LEVELS[i], frames[frames.length - 1]];
        is(`关 ${i + 1}：时间向前`, frames.every((f, k) => !k || f.t > frames[k - 1].t) && last.t >= L.till, true);
        is(`关 ${i + 1}：等待没有超过期限`, frames.every(f => f.worst <= L.limit && f.waits.every(w => w <= f.worst || w <= f.keyWorst)), true);
    }

    /* put together at random, hardly anything solves a level */
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (list: readonly string[]) => list[Math.floor(next() * list.length)];
    const TEST = () => pick(['used < ', 'used > ', 'cur < ', 'want[cur] && used < ', 'key[cur] && used < ']) + Math.floor(next() * 41);
    const LINES = [
        () => 'return cur;',
        () => round,
        () => `if (${TEST()}) return ${pick(['cur', '(cur + 1) % n', 'mark', '-1'])};`,
        () => `if (${pick(['want', 'key'])}[${pick(['cur', '(cur + 1) % n', 'mark'])}]) return ${pick(['cur', '(cur + 1) % n', 'mark'])};`,
        () => `for (int i = ${pick(['0', '1'])}; i < n; i++) if (${pick(['want', 'key'])}[${pick(['i', '(cur + i) % n', '(mark + i) % n'])}]) return ${pick(['i', '(cur + i) % n', '(mark + i) % n'])};`,
        () => `mark = ${pick(['cur', 'mark + 1', '(cur + 1) % n'])};`,
    ];
    // A run of the third level is a fifth as long as the others, so more can be tried there.
    const luck = [[1, 120], [2, 600], [3, 80]].map(([i, many]) => {
        const codes = new Set<string>();
        while (codes.size < many) codes.add(Array.from({ length: 1 + Math.floor(next() * 4) }, () => LINES[Math.floor(next() * LINES.length)]()).join('\n'));
        return ([...codes].filter(code => judge(i, code).won).length * 100) / many;
    });
    must(luck.every(x => x < 1), `随机拼出的程序的过关率为 ${luck.join('%、')}%`);
}
