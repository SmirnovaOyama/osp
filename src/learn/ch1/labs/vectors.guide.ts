import type { GuideStep } from '../../types.ts';
import { answer, DEVICES, trials, unspell, type Run } from './vectors.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const table = (d: Drafts) => unspell(d.table ?? '', false).enter;
const served = (d: Drafts) => DEVICES.every(x => !answer(table(d), x.id).says);
const wired = (d: Drafts, nested: boolean) => unspell(d.plan ?? '', nested);
/** The run that would be shown: the first that goes wrong, if there is one. */
const seen = (d: Drafts, nested: boolean): Run => {
    const all = trials(wired(d, nested), nested);
    return all.find(r => r.verdict !== 'ok') ?? all[2];
};

const SAVE = 'pc.out>c1.in mode.out>c2.in r.out>c3.in vec.out>pc.in';
const LOAD = 'c1.out>pc.in c2.out>mode.in c3.out>r.in';

export default [
    [
        {
            say: '设备发出[[中断|中断是设备向 CPU 发出的请求。CPU 暂停当前的程序，转去执行处理程序。]]之后，CPU 由单元转入处理程序。各单元如果都指向同一行的程序，结果如何？',
            run: true,
            done: d => table(d).some(l => l.from === 'c100.out') || served(d),
            such: { table: 'c100.out>keys.in c101.out>net.in c102.out>clock.in' },
            note: '处理程序的排列与设备的次序不同',
            help: '读者先选中单元右侧的圆圈，再选中处理程序左侧的圆圈，二者之间便出现一条线路。',
        },
        {
            say: '网卡的编号是 0，CPU 读取 100 号单元。键盘的编号是 2，CPU 应当读取哪一个单元？',
            pick: [['100 号', '100 号单元只对应编号为 0 的设备。'], ['102 号'], ['2000 号', '2000 是键盘处理程序的位置，它应当存放在单元之中。']],
            note: '单元的编号等于 100 加设备的编号',
        },
        {
            say: '每个单元应当存放哪一个[[入口地址|入口地址是处理程序开始的位置，图中写在程序的名称之下。]]，三台设备的中断才都转入各自的处理程序？',
            note: 'CPU 依照设备的编号查得入口地址',
            help: '单元与左侧同一行的设备对应。它的线路应当通向与该设备名称相同的处理程序。',
        },
    ],
    [
        {
            say: '[[PC|PC 存放 CPU 将要执行的下一条指令的地址。它的内容改变，CPU 便转到别处执行。]] 中的地址原先属于程序甲。中断到来时，如果只把「向量」装入 PC，程序甲以后能否继续执行？',
            run: true,
            done: d => wired(d, false).enter.some(l => l.from === 'vec.out' && l.to === 'pc.in'),
            such: { plan: 'vec.out>pc.in|' },
            note: 'PC 装入新的地址，原有的地址便丢失',
            help: '「向量」是处理程序 2000 的入口地址。它应当由线路通向 PC 的「装入」。',
        },
        {
            say: '程序甲被打断的位置称为[[断点|断点是程序甲以后应当继续执行的位置，它在中断到来时位于 PC 中。]]。怎样使程序甲在处理程序结束之后，从断点继续执行？',
            run: true,
            done: d => ['sum', 'mode', 'ok'].includes(seen(d, false).verdict),
            such: { plan: 'pc.out>c1.in vec.out>pc.in|c1.out>pc.in' },
            note: '先保存断点，返回时再把它装入 PC',
            help: '线路上的数字是传送的次序，断点应当在「向量」装入之前存入一个单元。「返回时」另有一组线路。',
        },
        {
            say: '如果只保存断点，程序甲便印出 13，而不是 15。处理程序改变了哪一项内容？',
            pick: [['程序甲的指令', '处理程序没有写入程序甲，图中的七条指令保持不变。'], ['断点', '程序甲已经从断点继续执行，断点没有错误。'], ['寄存器 R']],
            note: '处理程序也使用 R，原有的数因此丢失',
        },
        {
            say: '怎样使程序甲返回之后印出 15，并且重新处于[[用户态|CPU 执行用户程序时处于用户态，不能执行危险的指令；中断到来时，它进入内核态。]]？',
            note: 'PC、模式位和 R 都须保存与恢复',
            help: '三个单元各保存一项内容。返回时，每一项都应当回到它原来的位置。',
        },
    ],
    [
        { say: '处理程序执行到中途，另一台设备也发出中断。上一关的线路能否使程序甲恢复？', run: true, note: '两次中断使用相同的单元，内容被覆盖' },
        {
            say: '两次中断先后保存了内容。处理程序返回时，应当先恢复哪一次保存的内容？',
            pick: [['第一次保存的', '第一次保存的是程序甲的内容，而前一个处理程序此时尚未结束。'], ['第二次保存的'], ['任意一次的', '两次保存的断点不同，次序错误，CPU 便转到错误的位置。']],
            note: '后保存的内容应当先恢复',
        },
        {
            say: '[[栈|栈依次叠放内容。新的内容位于顶端，取出时也总是先得到顶端的内容。]]能够保存任意多项内容。怎样使两次中断都把三项内容存入其中？',
            run: true,
            done: d => {
                const r = seen(d, true);
                return r.verdict === 'ok' || r.frames.some(f => f.m.stack.length > 5);
            },
            such: { plan: `${SAVE.replace(/c\d\.in/g, 'stack.in')}|${LOAD}` },
            note: '每次中断都在顶端存入新的三项内容',
            help: '「栈」代替三个单元。三项内容仍须在「向量」装入 PC 之前存入。',
        },
        {
            say: '三项内容依次存入栈中。返回时应当依照怎样的次序取出它们，程序甲才能印出 15？',
            note: '取出的次序与存入的次序相反',
            help: '最后存入的内容位于顶端，它最先取出，应当回到它原来的位置。',
        },
    ],
] satisfies GuideStep[][];
