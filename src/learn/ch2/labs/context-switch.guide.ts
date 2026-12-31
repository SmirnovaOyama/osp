import type { GuideStep } from '../../types.ts';
import { judge, run, type Op } from './context-switch.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** The cards as they lie, without their numbers. */
const cards = (d: Drafts): Op[] =>
    (d.cards ?? '').split(' ').filter(Boolean).map(x => {
        const [, op, reg] = x.split(':');
        return { op, reg } as Op;
    });
const lay = (...all: string[]) => ({ cards: all.map((c, i) => `${i + 1}:${c}`).join(' ') });
/** Whether both come out right when each is stopped after this line. */
const stands = (d: Drafts, line: number) => run(cards(d), { A: [line], B: [line] }).verdict === 'ok';
const yields = (d: Drafts) => [...(d.yields ?? '')].map(Number);

const SIX = ['save:PC', 'save:R1', 'next', 'load:PC', 'load:R1', 'back'];

export default [
    [
        {
            say: '[[时钟|时钟定时向系统发出信号，系统便收回 CPU，执行切换程序。]]在第三行之后到来，CPU 由进程 A 转给进程 B。切换程序如果只有「换进程」和「返回」，两个进程能否输出正确的结果？',
            run: true,
            done: d => judge(0, cards(d), []).won || cards(d).map(c => c.op).join() === 'next,back',
            such: lay('next', 'back'),
            note: 'B 从 A 停止之处继续，A 无法恢复',
        },
        {
            say: 'A 停止时，第四行至第六行尚未执行。A 恢复之后，必须重新取得哪两个[[寄存器|寄存器是 CPU 中存放数的地方。PC 指明下一行，PSW 记录比较的结果。]]的内容？',
            pick: [['R1 和 R2', '系统如果没有保存 PC，A 便不能从原来的一行继续。'], ['PC 和 R1'], ['PC 和 PSW', '第四行重新写入 PSW。A 求出的和却存放在 R1 中。']],
            note: 'PC 指明断点，R1 存放求出的和',
        },
        {
            say: 'B 开始执行，便会覆盖这两个寄存器。系统怎样预先把其中的内容存入 [[PCB|PCB 是进程控制块，它保存进程停止时的内容。图中 A 和 B 各有一个。]] A？',
            run: true,
            done: d => {
                const all = cards(d);
                const before = all.slice(0, all.findIndex(c => c.op === 'next')).filter(c => c.op === 'save').map(c => c.reg);
                return before.includes('PC') && before.includes('R1');
            },
            such: lay('save:PC', 'save:R1', 'next', 'back'),
            note: '断点与求出的和已经存入 PCB A',
            help: '「保存」把当前进程的一个寄存器复制到它的 PCB。「换进程」之后，当前的进程便是 B。',
        },
        {
            say: '系统已经保存 A 的内容，却没有取回任何内容。六张卡片怎样使 A 和 B 都从各自的断点继续执行？',
            note: '保存在前，换进程居中，恢复在后',
            help: '「恢复」把当前进程的 PCB 复制到寄存器。系统保存了哪些内容，便应当恢复哪些内容。',
        },
    ],
    [
        {
            say: '时钟现在可能在任何一行之后到来。上一关的六张卡片能否仍使两个结果正确？',
            run: true,
            done: d => stands(d, 2),
            such: lay(...SIX),
            note: 'R2 没有保存，A 因此输出 10',
        },
        {
            say: '第二行写入 R2，第三行读取它。时钟如果在二者之间到来，怎样使 R2 的内容也不丢失？',
            run: true,
            done: d => stands(d, 1),
            such: lay('save:PC', 'save:R1', 'save:R2', 'next', 'load:PC', 'load:R1', 'load:R2', 'back'),
            note: 'R2 不再丢失，A 却仍会输出 12',
            help: 'R2 与 PC、R1 相同，它既需要「保存」，也需要「恢复」。',
        },
        {
            say: 'A 求出的和是 12，它大于 10。A 为什么没有减去 10？',
            pick: [['第五行没有执行', '第五行已经执行，它依据 PSW 判断是否减去 10。'], ['比较的结果丢失'], ['求出的和丢失', 'R1 已经保存并且恢复，它仍然等于 12。']],
            note: 'PSW 记录比较的结果，它也不能丢失',
        },
        {
            say: '怎样使时钟无论在哪一行之后到来，两个结果都始终正确？',
            note: '四个寄存器合在一起，便是进程的现场',
            help: '每一个寄存器都可能在时钟到来时存放有用的内容。',
        },
    ],
    [
        {
            say: '切换程序再次只能使用六张卡片。它能够保存并且恢复几个寄存器？',
            pick: [['一个', '「换进程」和「返回」占用两张，其余四张足够两个寄存器使用。'], ['两个'], ['四个', '四个寄存器各需要「保存」和「恢复」，卡片便有十张。']],
            note: '六张卡片只能保住两个寄存器',
        },
        {
            say: '其中之一必须是 PC。进程如果在第二行之后让出 CPU，还有哪些寄存器仍有用处？',
            pick: [['只有 R1', '第三行求 R1 与 R2 之和，R2 此时也有用处。'], ['R1 和 PSW', '第四行才写入 PSW，它此时没有用处。'], ['R1 和 R2']],
            note: '第二行之后，六张卡片便不够使用',
        },
        {
            say: '「让出」使进程自行停止，系统随即执行切换程序。进程在哪一行之后让出，六张卡片便已足够？',
            run: true,
            done: d => cards(d).length <= SIX.length && yields(d).length > 0 && judge(2, cards(d), yields(d)).run.verdict === 'ok',
            such: { ...lay(...SIX), yields: '0' },
            note: '此时只有 PC 和 R1 仍有用处',
            help: '第三行读取 R2，第五行读取 PSW。二者在写入之前和读取之后都没有用处。',
        },
        {
            say: '怎样使每个进程让出三次 CPU，两个结果仍然正确？',
            note: '三次让出都只需要保住 PC 和 R1',
            help: '五个「让出」之中，恰好有三个符合上一步的要求。',
        },
    ],
] satisfies GuideStep[][];
