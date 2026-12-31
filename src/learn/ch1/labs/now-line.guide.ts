import type { GuideStep } from '../../types.ts';
import { go, kinds, LEVELS, mean, read, total } from './now-line.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** The programs of a level: until they're changed, those of the one before, and in the last its own. */
const work = (level: number, d: Drafts) => read([3, 2, 1, 0].flatMap(n => (n <= level && (level < 3 || n === 3) && d[n]) || [])[0] ?? LEVELS[level].start, LEVELS[level]);
/** No two machines answer alike. */
const apart = (level: number, d: Drafts) => kinds(LEVELS[level], work(level, d)).length === LEVELS[level].machines.length;
const second = (d: Drafts) => mean(d['mine-3'] ?? '', LEVELS[3]);
/** How many of the four are done at the same time on both machines. */
const alike = (d: Drafts) => {
    const [one, two] = [LEVELS[3].rival!, second(d)].map(m => go(work(3, d), m).done);
    return one.filter((t, i) => t === two[i]).length;
};

export default [
    [
        {
            say: '机器只报告完成时刻，它的 [[CPU|CPU 是执行程序的部件，每一时刻只执行一道程序。]] 可能有 1 至 3 个。程序 A 需要 20 [[ms|ms 即毫秒，1000 ms 等于 1 秒。]] 的计算，运行之后，它在何时完成？',
            run: true,
            note: '程序单独执行，完成时刻等于它的长度',
        },
        {
            say: '无论 CPU 有几个，程序 A 都在同一时刻完成。至少几道程序同时到来，它们才必定按[[时间片|时间片是 CPU 每次执行一道程序的最长时间。用完之后，CPU 便转向下一道程序。]]轮流执行？',
            pick: [['两道', '机器如果有两个 CPU，两道程序便各占一个，不必轮流。'], ['三道', '机器如果有三个 CPU，三道程序便各占一个，不必轮流。'], ['四道']],
            note: '程序多于 CPU，才会轮流执行',
        },
        {
            say: '怎样使机器无论有几个 CPU，都必须轮流执行各道程序？',
            run: true,
            done: d => work(0, d).every(Boolean),
            such: { '0': '20,20,20,20' },
            note: '程序轮流执行，完成时刻便因机器而异',
            help: '程序 B、C、D 的长度如今都是「无」，它们没有参加执行。',
        },
        {
            say: '「读者的推断」也给出四个完成时刻。其中的 CPU 与[[开销|开销是 CPU 从一道程序转向另一道程序所用的时间。它不为 0 时，图中以红线表示。]]各为多少，两组时刻才全部相符？',
            note: '完成时刻显出 CPU 的数目与开销',
            help: 'CPU 的数目决定几道程序同时执行，开销推迟每次切换之后的执行。相符的数字成为绿色。',
        },
    ],
    [
        { say: '时间片现在也未知，它可能是 1 至 10 ms。沿用上一关的程序，运行之后，完成时刻能否显出时间片的长短？', run: true, note: '不同的时间片可能给出相同的完成时刻' },
        {
            say: '每道程序如果只有 5 ms，时间片为 5 ms 与 10 ms 的两台机器有何分别？',
            pick: [['没有分别'], ['后者完成得更晚', 'CPU 执行 5 ms 便完成一道程序，随即转向下一道，不会空等到 10 ms。'], ['后者切换得更少', '每道程序都一次执行完毕，两台机器切换的次数相同。']],
            note: '一次便执行完毕的程序显不出时间片',
        },
        {
            say: '前三道程序应当足以用满任何一种时间片。程序 D 应当多长，它的完成时刻才几乎全部来自等待？',
            run: true,
            done: d => apart(1, d),
            such: { '1': '20,20,20,1' },
            note: '程序 D 的等待由时间片与开销组成',
            help: '时间片可能长达 10 ms。程序 D 排在最后，它自身的执行越短，完成时刻便越接近等待的时间。',
        },
        {
            say: '程序的长度一经改动，机器便随之更换。怎样由一次实验的四个完成时刻推断机器的构造？',
            note: '四个时刻只符合 90 种机器中的一种',
            help: 'CPU 不止一个时，程序 D 只等待一个时间片与一次切换。CPU 只有一个时，它等待三个时间片与三次切换。',
        },
    ],
    [
        {
            say: '四道程序合计至多 31 ms，前三道因此不能过长。哪一种长度的程序能够区分 9 ms 与 10 ms 的时间片？',
            pick: [['8 ms', '两种时间片都长于 8 ms，程序都一次执行完毕。'], ['10 ms'], ['9 ms', '它恰好用完 9 ms 的时间片，两种时间片都使它一次执行完毕。']],
            note: '不足 10 ms 的程序显不出 10 ms 的时间片',
        },
        {
            say: '机器如果有三个 CPU，前三道程序便同时开始执行。程序 C 如果只有 1 ms，程序 D 在何时开始执行？',
            pick: [['程序 C 完成之后'], ['时间片用完之后', '程序 C 在 1 ms 便已完成，它的 CPU 不必等到时间片用完。'], ['程序 A 完成之后', '程序 C 更早完成，已经让出一个 CPU。']],
            note: '前三道程序用满时间片，D 才能测出它',
        },
        {
            say: '怎样使四道程序合计不超过 31 ms，而 90 种机器的完成时刻仍然各不相同？',
            run: true,
            done: d => total(work(2, d)) <= LEVELS[2].budget! && apart(2, d),
            such: { '2': '10,10,10,1' },
            note: '31 ms 恰好容纳三道长程序与一道短程序',
            help: '前三道程序都不能短于最长的时间片。其余的时间留给程序 D。',
        },
        {
            say: '四个完成时刻仍然只符合一种机器。它有几个 CPU，时间片与开销各为多少？',
            note: '合计 31 ms 的程序足以分清 90 种机器',
            help: '程序 D 的完成时刻显出时间片与开销之和。两者各为多少，由其余三道程序的完成时刻判定。',
        },
    ],
    [
        { say: '甲机有一个 CPU，切换没有开销。乙机有两个 CPU，每次切换需要 2 ms。运行之后，哪一台更早完成各道程序？', run: true, note: '时间片较长，乙机更早完成各道程序' },
        {
            say: '甲机的 CPU 全部时间都用于计算。乙机的两个 CPU 各用多少时间计算，两台机器的能力便相等？',
            pick: [['全部时间', '乙机便相当于两台甲机，必定更早完成。'], ['一半时间'], ['四分之一时间', '乙机的能力便只相当于甲机的一半，必定更晚完成。']],
            note: '乙机的 CPU 应当有一半时间用于切换',
        },
        {
            say: '乙机每次切换需要 2 ms。怎样使切换占去它的一半时间？',
            done: d => second(d).slice === second(d).cost,
            such: { 'mine-3': '2,2,2' },
            note: '时间片与开销相等，两台机器能力相等',
            help: '乙机每执行一个时间片，便须切换一次。图中的红线表示切换，它应当与其后的色块同样长。',
        },
        {
            say: '四道程序各长 20 ms 时，甲机在 76 ms 完成程序 B，乙机在 74 ms 完成它。乙机为何更早完成？',
            pick: [['乙机计算得更快', '两台机器计算得同样快，程序 B 在两处都需要 20 ms。'], ['程序 B 没有经历切换', '乙机执行程序 B 时，每两个时间片之间同样有切换。'], ['A 与 B 同时执行']],
            note: '程序等长，乙机便同时完成 A 与 B',
        },
        {
            say: '各道程序不必等长。怎样改变它们的长度，才能使其中三道在两台机器上同时完成？',
            done: d => alike(d) >= 3,
            such: { '3': '20,20,18,20', 'mine-3': '2,2,2' },
            note: '一道程序提前完成，后面的程序便提前执行',
            help: '四道程序各长 20 ms 时，A 与 C 已经相符。程序 C 如果提前完成，排在它之后的程序 D 也随之提前。',
        },
        {
            say: '还有一道程序的完成时刻不符。怎样使四道程序的完成时刻全部相符？',
            note: '并行增加的能力全部消耗于切换',
            help: '长度为奇数的程序最后一次只执行 1 ms，CPU 便提前 1 ms 转向下一道程序。至少有两道程序的长度应当是奇数。',
        },
    ],
] satisfies GuideStep[][];
