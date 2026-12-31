import type { GuideStep } from '../../types.ts';
import { judge, LEVELS, spot, whole } from './race-n.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const tried = (level: number, d: Drafts) => judge(LEVELS[level], d[level] ?? '');
/** How many addings are lost in the end, or -1 as long as the line doesn't reach the corner. */
const lost = (level: number, d: Drafts) => {
    if (!whole(d[level] ?? '')) return -1;
    const { frames } = tried(level, d);
    const { A, B } = frames[frames.length - 1].lost;
    return A.length + B.length;
};
/** One of the programs has done this many addings, and N is no more than that. */
const held = (level: number, d: Drafts, times: number, n: number) => {
    const way = d[level] ?? '';
    return whole(way) && tried(level, d).frames.some((f, i) => f.n === n && Object.values(spot(way.slice(0, i))).includes(times * 3) && i > times * 3);
};
/** 'A1 B15' is one of A's instructions and then fifteen of B's. */
const way = (text: string) => text.split(' ').map(s => s[0].repeat(Number(s.slice(1)))).join('');

export default [
    [
        {
            say: '程序 A 和 B 各使 N 加 1 五次。折线向右，A 执行；折线向下，B 执行。A 全部执行之后，B 再全部执行，N 是多少？',
            run: true,
            done: d => lost(0, d) === 0 || tried(0, d).won,
            such: { '0': way('A15 B15') },
            note: '十次加 1 全部保留，N 等于 10',
            help: '折线由左上角的黑点出发，先到达右上角，再到达右下角的圆圈。',
        },
        {
            say: '每次加 1 依次执行「读」「加」「写」三条[[指令|指令是 CPU 一次完成的动作。系统只能在两条指令之间切换程序。]]。A 如果「读」之后便停止，B 完成一次加 1，然后 A 继续，N 是多少？',
            run: true,
            done: d => lost(0, d) > 0,
            such: { '0': way('A1 B3 A14 B12') },
            note: 'A 写回 1，B 的一次加 1 因此丢失',
            help: '折线向右经过一个「读」，向下经过「读」「加」「写」，再继续向右，直到圆圈。',
        },
        {
            say: 'A 停止之后，它的 [[R|R 是寄存器，CPU 在其中计算。每个程序各有一个 R，N 则由二者共用。]] 中存放着读出的 0。B 改变 N 时，A 的 R 怎样变化？',
            pick: [['随 N 改变', 'A 只在「读」时取得 N 的值，此后 N 与它的 R 无关。'], ['保持不变']],
            note: 'R 保留旧值，A 仍由旧值算出结果',
        },
        {
            say: '系统只能切换两次。怎样使十次加 1 只留下五次？',
            note: 'A 停止期间，B 的五次加 1 全部丢失',
            help: 'A 停止得越久，B 在此期间完成的加 1 便越多，这些结果都会丢失。',
        },
    ],
    [
        {
            say: '切换的次数不再受到限制。N 最终如果等于 2，最后一次加 1 读出的是多少？',
            pick: [['2', '程序读出 2，便写回 3。'], ['1'], ['0', '程序读出 0，便写回 1。']],
            note: '最后的程序读出 1，写回 2',
        },
        {
            say: 'B 的第五次加 1 如果是最后一次，B 此前便已完成四次。N 怎样才能重新等于 1？',
            pick: [['N 恢复为初值', '没有一条指令使 N 恢复为 0，只有「写」能够改变 N。'], ['A 写回旧的结果'], ['B 减少一次加 1', '每个程序必定执行五次加 1。']],
            note: 'A 由旧值算出 1，再把 1 写回 N',
        },
        {
            say: '怎样使 B 完成四次加 1 之后，N 由 4 变为 1？',
            run: true,
            done: d => held(1, d, 4, 1),
            such: { '1': way('A1 B12 A2 B3 A12') },
            note: 'A 写回 1，B 的前四次加 1 全部丢失',
            help: 'A 首先执行「读」，然后停止。B 完成四次加 1 之后，A 再执行「加」和「写」。',
        },
        {
            say: 'A 还剩四次加 1，B 还剩一次。怎样使 A 的四次也全部丢失，N 等于 2？',
            note: '双方先后以旧的结果覆盖对方',
            help: 'B 在第五次的「读」之后也可以停止，它的 R 便保留读出的 1。',
        },
    ],
    [
        {
            say: '每一段至少包含三条指令，恰好相当于一次加 1。怎样使加 1 仍然丢失？',
            run: true,
            done: d => lost(2, d) > 0,
            such: { '2': way('A4 B15 A11') },
            note: '一段包含四条指令，便停在「读」之后',
            help: '一段可以多于三条指令。程序写回之后再执行一次「读」，R 便保留读出的值。',
        },
        {
            say: 'N 如果由 B 最后写回 4，B 的第五次「读」便得到 3。这个 3 由哪一次「写」产生？',
            pick: [['A 的一次「写」', 'B 在这一段至少执行三条指令，「读」之前的一条便是它自己的「写」。'], ['B 的第四次「写」']],
            note: 'B 第四次读出 2，写回 3，随即读出 3',
        },
        {
            say: 'B 的第四次「读」得到 2，而它此前已经完成三次加 1。怎样使 N 此时等于 2？',
            run: true,
            done: d => held(2, d, 3, 2),
            such: { '2': way('A4 B9 A3 B6 A8') },
            note: 'A 写回 2，B 的前三次加 1 全部丢失',
            help: 'A 完成一次加 1，再读出 1，然后停止。B 完成三次加 1 之后，A 由 1 算出 2。',
        },
        {
            say: 'B 还剩两次加 1，A 还剩三次。怎样使 N 最终等于 4？',
            note: 'B 保留 3，A 的后三次加 1 也全部丢失',
            help: 'B 应当停在第五次「读」之后，直到 A 全部执行完毕。',
        },
    ],
] satisfies GuideStep[][];
