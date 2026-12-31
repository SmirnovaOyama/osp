import type { GuideStep } from '../../types.ts';
import { judge, LEVELS, NAMES, pack, START, unpack, type Groups } from './regroup.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** Each level goes on from what the one before it came to, as long as nothing has been moved in it. */
const groups = (level: number, d: Drafts): Groups => unpack([d['2'], d['1'], d['0']].slice(2 - level).find(Boolean) ?? pack(START));
const won = (level: number, d: Drafts) => judge(LEVELS[level], groups(level, d)).won;
/** Whether these functions make up a module, and nothing else is in it. */
const alone = (g: Groups, ...names: (typeof NAMES)[number][]) => {
    const [first, ...rest] = names.map(name => g[NAMES.indexOf(name)]);
    return rest.every(id => id === first) && g.filter(id => id === first).length === names.length;
};
/** A division, told by the functions of each module. */
const lay = (...modules: string[]) => pack(NAMES.map(name => modules.findIndex(m => m.includes(name))));

export default [
    [
        {
            say: '小框是[[函数|函数是完成一项工作的一小段程序。]]，圆形是[[模块|模块由若干函数组成，它是一个能够单独检查的部分。]]，箭头表示一个函数调用另一个函数。起初的划分能否通过验收？',
            run: true,
            note: '互相等待的模块都不能通过验收',
        },
        {
            say: '跨越模块的每条调用计 3，同一模块的每两个函数计 1。哪些函数宜归入同一模块？',
            pick: [['全部十个函数', '十个函数两两成对，共有 45 对，总负担便是 45。'], ['互相调用的函数'], ['没有调用的函数', '它们位于同一模块，只会增加负担，没有减少任何调用。']],
            note: '调用留在模块之内，负担由 3 降为 1',
        },
        {
            say: '「分配内存」「回收内存」「检查越界」彼此都有调用。怎样使这三个函数单独组成一个模块？',
            done: d => won(0, d) || alone(groups(0, d), '分配内存', '回收内存', '检查越界'),
            such: { '0': lay('创建进程 查找目录', '选择进程 读取文件', '切换现场 驱动磁盘 终止进程', '分配内存 回收内存 检查越界') },
            note: '三条调用全部留在模块之内',
            help: '读者先选中一个函数，再选中一个圆形，函数便移入该模块；如果选中空白之处，它便单独组成一个模块。',
        },
        {
            say: '其余七个函数怎样划分，总负担才能降到 24？',
            note: '内部联系紧密，模块之间联系稀疏',
            help: '读者选中一个函数之后，图中便突出与它相连的调用。彼此都有调用的函数宜归入同一模块。',
        },
    ],
    [
        { say: '「驱动磁盘」现在还要调用「选择进程」。上一关的划分能否通过验收？', run: true, note: '调用形成环路，模块便互相等待' },
        {
            say: '「驱动磁盘」需要与进程有关的函数，然而它并不需要全部四个。它需要哪几个？',
            pick: [['创建进程、终止进程', '「驱动磁盘」从不创建进程，也从不终止进程。'], ['创建进程、选择进程', '「选择进程」不调用「创建进程」，「驱动磁盘」也不调用它。'], ['选择进程、切换现场']],
            note: '环路只经过其中的两个函数',
        },
        {
            say: '怎样拆分进程模块，才能使每个模块所等待的模块都先通过验收？',
            note: '进程的调度位于底层，控制位于上层',
            help: '「切换现场」不调用任何函数，「选择进程」只调用「切换现场」。二者不必等待其他模块。',
        },
    ],
    [
        { say: '「驱动磁盘」现在还要调用「分配内存」。上一关的划分能否通过验收？', run: true, note: '新的调用又使模块互相等待' },
        {
            say: '上一关依靠拆分消除了环路。「驱动磁盘」如果单独组成一个模块，环路能否消失？',
            run: true,
            done: d => won(2, d) || alone(groups(2, d), '驱动磁盘'),
            such: { '2': lay('创建进程 终止进程', '分配内存 回收内存 检查越界', '查找目录 读取文件', '选择进程 切换现场', '驱动磁盘') },
            note: '环路来自函数本身，拆分不能消除它',
        },
        {
            say: '「分配内存」「回收内存」「驱动磁盘」首尾相接地互相调用。怎样使这条环路不妨碍验收？',
            pick: [['三者各成一个模块', '三个模块便首尾相接地互相等待，验收仍然不能继续。'], ['三者归入同一模块'], ['两者合并，一者分开', '分开的函数与另外两个互相调用，两个模块便互相等待。']],
            note: '环路位于模块之内，便不妨碍验收',
        },
        {
            say: '怎样使全部模块逐层通过验收，而总负担不超过 39？',
            note: '三个函数作为一个整体接受验收',
            help: '「查找目录」「读取文件」与管理内存的函数没有调用。它们如果位于同一模块，只会增加负担。',
        },
    ],
] satisfies GuideStep[][];
