import type { GuideStep } from '../../types.ts';
import { LEVELS, orders, spelt, timed, tried, unspell, waits } from './rerun.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const arrows = (level: number, d: Drafts) => unspell(d[`arrows-${level}`] ?? '');
/** Whatever the devices do, something holds of every order that the arrows leave; where they leave none, nothing does. */
const always = (level: number, d: Drafts, holds: (ids: string[]) => boolean) => {
    const { program } = LEVELS[level];
    const left = orders(program, arrows(level, d));
    return !!left.length && left.every(o => holds(spelt(program, o).map(s => s.id)));
};
/** One after the other, though not at once. */
const inTurn = (ids: string[], ...some: string[]) => some.every((id, i) => !i || ids.indexOf(some[i - 1]) < ids.indexOf(id));

export default [
    [
        {
            say: '两个[[进程|进程是正在执行的程序。图中的进程甲等待键盘，进程乙等待磁盘。]]共用一个数 x，它们的每一条[[语句|语句是程序中的一步。图中的「+1」使 x 加 1，「×2」使 x 乘 2。]]都须等待设备完成，然后才能执行。执行之后，x 最终等于多少？',
            run: true,
            note: 'x 仍为 0 时，乘法不起作用',
        },
        {
            say: '一次加法所加的 1，被随后的三次乘法依次加倍。它对 x 的贡献是多少？',
            pick: [['6', '两次乘法之后它等于 4，第三次乘法又使 4 加倍。'], ['8'], ['3', '乘法使它加倍，并不是使它增加 1。']],
            note: '每次加法的贡献是 8、4、2 或 1',
        },
        {
            say: '四次加法的贡献合计应当等于 22，其中两次必须贡献 8。怎样使恰好两次加法先于全部乘法？',
            run: true,
            done: d => timed(waits(d.waits ?? '')).order.slice(0, 3).join('') === '001',
            such: { waits: '3333755' },
            note: '两次加法先于全部乘法，合计贡献 16',
            help: '设备的快慢由读者安排，语句之前的等待越短，它便执行得越早。甲的前两次加法应当提前，乙的第一次乘法应当推迟。',
        },
        {
            say: '其余两次加法还应当贡献 6。怎样安排它们与三次乘法的次序，x 才等于 22？',
            note: '设备的快慢决定次序，也决定结果',
            help: '6 只能是 4 与 2 之和。贡献 4 的加法之后有两次乘法，贡献 2 的加法之后只有一次。',
        },
    ],
    [
        {
            say: '[[程序|程序由依次执行的语句组成。图中的 `x=x+1` 使 x 加 1，`x=x*2` 使 x 乘 2。]]没有改动，设备的快慢却不可预知。执行之后，x 可能得到多少种不同的值？',
            run: true,
            note: '次序不受约束，x 便有 24 种可能的值',
        },
        {
            say: '四次加法都加倍三次，x 才等于 32。语句的次序应当如何？',
            pick: [['加法与乘法交替', '最后一次加法之后不足三次乘法，x 便小于 32。'], ['乘法全部先于加法', '乘法执行时 x 仍为 0，x 最终只等于 4。'], ['加法全部先于乘法']],
            note: '四次加法都应当先于第一次乘法',
        },
        {
            say: '箭头所指的语句，必须等待箭头起点的语句完成。怎样使乙的三条语句都等待甲的第 1 条？',
            run: true,
            done: d => always(1, d, ids => inTurn(ids, 'a1', 'b1')),
            such: { 'arrows-1': 'a1>b1' },
            note: '乙的第 1 条等待，后两条也不能执行',
            help: '进程依次执行自己的语句。乙的第 1 条如果尚未执行，后两条便都不能执行。',
        },
        {
            say: '四次加法都应当先于第一次乘法，箭头却只有一支。它应当从甲的哪一条语句出发？',
            note: '甲的第 4 条完成时，前三条必然已经完成',
            help: '甲依次执行自己的语句。某一条完成时，它之前的各条必然已经完成。',
        },
    ],
    [
        { say: 'x 等于 22 的次序只有一种，它在第一关中已经出现。执行之后，哪一条语句首先偏离这一次序？', run: true, note: '甲的第 3 条应当晚于乙的第 1 条' },
        {
            say: '乙的第 1 条应当晚于甲的第 2 条，又先于甲的第 3 条。怎样使它始终如此？',
            run: true,
            done: d => always(2, { 'arrows-2': d['arrows-2'] ?? d['arrows-1'] ?? '' }, ids => inTurn(ids, 'a2', 'b1', 'a3')),
            such: { 'arrows-2': 'a2>b1 b1>a3' },
            note: '次序每转到另一个进程，便需要一支箭头',
            help: '一支箭头只能使一个进程等待，另一个进程仍可能执行得过早。上一关的箭头与这一次序相矛盾，它不能保留。',
        },
        {
            say: '其余的语句应当继续轮流执行。怎样使次序的每一次转换都得到保证？',
            note: '五次转换各有一支箭头，次序便唯一确定',
            help: '前后相邻的两条语句如果分属两个进程，后一条便应当等待前一条。这样的相邻语句共有五处。',
        },
    ],
    [
        {
            say: '程序改为另一段，x 应当始终等于 16。甲最初所加的 3 应当加倍几次？',
            pick: [['一次', '3 加倍一次得 6，加上其余的数，x 至多等于 11。'], ['三次', '3 加倍三次得 24，已经超过 16。'], ['两次']],
            note: '3 加倍两次得 12，其余的数都不加倍',
        },
        {
            say: '程序共有三次乘法，其中一次必须先于「+3」执行，此时 x 仍为 0。哪一次乘法能够如此？',
            pick: [['甲的乘法', '甲依次执行自己的语句，它的乘法必定晚于「+3」。'], ['乙的第 1 次乘法'], ['乙的第 2 次乘法', '乙的第 1 次乘法必定更早，两次乘法便都不起作用。']],
            note: '乙的第 1 次乘法应当先于「+3」',
        },
        {
            say: '怎样使「+3」必定晚于乙的第 1 次乘法，又必定先于乙的第 2 次乘法？',
            run: true,
            done: d => always(3, d, ids => inTurn(ids, 'b1', 'a1', 'b2')),
            such: { 'arrows-3': 'b1>a1 a1>b2' },
            note: '无论设备快慢，3 总是加倍两次',
            help: '甲的第 1 条既要等待乙，也要使乙等待，因此需要两支方向相反的箭头。',
        },
        {
            say: '其余的加法如果晚于全部乘法，便不再加倍。怎样使 x 始终等于 16？箭头暂时可以多于三支。',
            run: true,
            done: d => tried(3, arrows(3, d)).values.join() === String(LEVELS[3].want),
            such: { 'arrows-3': 'b1>a1 a1>b2 b2>a3 a2>b3' },
            note: '其余的加法晚于乘法，因此不再加倍',
            help: '甲的「+2」应当等待乙的第 2 次乘法，乙的「+1」应当等待甲的乘法。加法之间的先后并不影响结果。',
        },
        {
            say: 'x 已经始终等于 16，箭头却多于三支。怎样用一支箭头代替另外两支？',
            note: '进程内部的次序传递约束，箭头因此减少',
            help: '进程依次执行自己的语句。箭头从较晚的一条出发，较早的各条同时受到约束；箭头指向较早的一条，较晚的各条也必须等待。',
        },
    ],
] satisfies GuideStep[][];
