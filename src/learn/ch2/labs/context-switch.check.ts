import type { Must } from '../../../../scripts/learn.ts';
import keys from './context-switch.key.ts';
import { CODE, judge, LEVELS, REGS, run, trials, type Op, type Reg } from './context-switch.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    /** 's PC' puts by, 'l R1' brings back, 'n' goes over, 'b' returns. */
    const cards = (text: string): Op[] =>
        text
            .split(',')
            .map(x => x.trim())
            .filter(Boolean)
            .map(x => ({ op: ({ s: 'save', l: 'load', n: 'next', b: 'back' } as const)[x[0] as 's'], ...(x.length > 1 ? { reg: x.slice(2) as Reg } : null) }));
    const six = cards('s PC, s R1, n, l PC, l R1, b');
    const ten = cards('s PC, s PSW, s R1, s R2, n, l PC, l PSW, l R1, l R2, b');

    /* the answers shown to whoever asks. The cards are read as the lab reads them;
       where the third level gives up the CPU it keeps in a useState, not a draft,
       so `yields` is shown to be right here and yet is not laid out on the page */
    const laid = (text = ''): Op[] => text.split(' ').map(x => ({ op: x.split(':')[1] as Op['op'], ...(x.split(':')[2] ? { reg: x.split(':')[2] as Reg } : null) }));
    is('答案', keys.map(({ lay }: { lay: { cards?: string; yields?: string } }, i) => judge(i, laid(lay.cards), [...(lay.yields ?? '')].map(Number)).won), [true, true, true]);

    is('第一关的六张卡片', judge(0, six, []).won, true);
    is('第一关用了十张', [judge(0, ten, []).won, judge(0, ten, []).says.includes('10 张')], [false, true]);
    is('六张卡片进入第二关', [judge(1, six, []).won, judge(1, six, []).marks], [false, [true, false, true, false, true]]);
    is('第二关的十张卡片', [judge(1, ten, []).won, judge(1, ten, []).marks], [true, [true, true, true, true, true]]);
    is('漏存 PSW 的标记', judge(1, cards('s PC, s R1, s R2, n, l PC, l R1, l R2, b'), []).marks, [true, true, true, false, true]);
    is('第三关', judge(2, six, [0, 2, 4]).won, true);
    is('只让出两次', [judge(2, six, [0, 2]).won, judge(2, six, [0, 2]).says], [false, '每个进程让出了 2 次 CPU，本关需要三次。']);
    is('第三关用了十张', judge(2, ten, [0, 1, 2]).won, false);
    /* only one way of placing three */
    const ways: string[] = [];
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) if (judge(2, six, [a, b, c]).won) ways.push(`${a}${b}${c}`);
    is('让出的时刻只有一种', ways, ['024']);

    const verdict = (text: string, level = 0) => {
        const r = judge(level, cards(text), []);
        return [r.run.verdict, r.says];
    };
    is('没有卡片', verdict(''), ['stays', '切换程序没有返回任何一个进程，CPU 停留在操作系统中。']);
    is('没有返回', verdict('s PC, s R1, n, l PC, l R1')[0], 'stays');
    is('只有返回', verdict('b')[0], 'dead');
    is('没有换进程', verdict('s PC, l PC, b')[0], 'dead');
    is('先换进程', verdict('n, s PC, s R1, l PC, l R1, b')[0] !== 'ok', true);
    is('漏存 PC', verdict('s R1, n, l R1, b')[0] !== 'ok', true);
    is('只恢复 PC', verdict('s R1, n, l PC, l R1, b')[0], 'again');
    is('过早恢复 R1', verdict('s PC, s R1, l R1, n, l PC, b')[0], 'wrong');
    is('R1 的来源', verdict('s PC, s R1, l R1, n, l PC, b')[1].includes('系统留下的 '), true);
    is('返回之后的卡片', verdict('s PC, s R1, n, l PC, l R1, b, l R1')[0], 'ok');
    is('漏存 R2', verdict('s PC, s R1, s PSW, n, l PC, l R1, l PSW, b', 1)[1], '进程 A 恢复之后，R2 中的内容是进程 B 留下的 3。A 输出 10，正确的结果是 2。');
    is('漏存 PSW', verdict('s PC, s R1, s R2, n, l PC, l R1, l R2, b', 1)[1], '进程 A 恢复之后，PSW 中的内容是进程 B 留下的「不大于」。A 输出 12，正确的结果是 2。');

    /* whatever the cards, it comes to an end and has something to say, and being
       stopped after the same line is the hardest of all */
    let seed = 5;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const any = (n: number): Op[] =>
        Array.from({ length: n }, () => {
            const op = (['save', 'load', 'next', 'back'] as const)[Math.floor(next() * 4)];
            return op === 'save' || op === 'load' ? { op, reg: REGS[Math.floor(next() * 4)] } : { op };
        });
    const by = [0, 0, 0];
    const longest = { frames: 0, says: 0 };
    for (let t = 0; t < 4000; t++) {
        const c = any(4 + Math.floor(next() * 8));
        const yields = [0, 1, 2, 3, 4].filter(() => next() < 0.6);
        [0, 1, 2].forEach(l => {
            const r = judge(l, c, yields);
            if (r.won) by[l]++;
            longest.frames = Math.max(longest.frames, r.run.frames.length);
            longest.says = Math.max(longest.says, r.says.length);
            if (!r.says) is('没有说明', c, 0);
        });
        const all = trials(c);
        const same = all.filter(r => r.when.A[0] === r.when.B[0]).every(r => r.verdict === 'ok');
        if (same !== all.every(r => r.verdict === 'ok')) is('只试同一行便已足够', c, 0);
    }
    is('随机排列', by.map(n => n / 4000 < 0.01), [true, true, true]);
    is('长度', [longest.frames < 420, longest.says <= 57, LEVELS.every(l => [l.learnt, ...l.hints].every(x => x.length <= 57))], [true, true, true]);
    is('帧数', [run(six, { A: [2], B: [2] }).frames.length, CODE.length], [46, 6]);
}
