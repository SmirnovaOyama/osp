import type { GuideStep } from '../../types.ts';
import { chain, follow, LEVELS, unpack, type Frame } from './pcb-queues.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** Whether it came to this after some copy. */
const once = (level: number, d: Drafts, is: (f: Frame) => boolean) => follow(LEVELS[level], unpack(d[level] ?? '')).frames.slice(1).some(is);
const whole = (f: Frame) => !f.lost.length;

export default [
    [
        {
            say: '「就绪」应当指向 [[PCB|PCB 是进程控制块，每个进程各有一个。图中带编号的方框便是 PCB。]] 2。系统如果立即把「阻塞」的值 2 复制到「就绪」这个[[指针|白色的格是指针，它保存 PCB 的编号。先后选中两个指针，前者的值便复制到后者。]]，结果怎样？',
            done: d => once(0, d, f => f.m.R === 2),
            such: { '0': 'R<B' },
            note: '旧值 1 消失，PCB 1、4、8 全部丢失',
        },
        {
            say: '每次复制都使一个旧值消失。系统首先改写哪一个指针，才不会丢失 PCB？',
            pick: [['「阻塞」', '它的旧值 2 消失，系统便无法找到 PCB 2。'], ['PCB 2 右侧的指针', '它的旧值 3 消失，系统便无法找到 PCB 3。'], ['「暂存」']],
            note: '「暂存」原为空值，它没有旧值可以丢失',
        },
        {
            say: 'PCB 2 离开之后，「阻塞」应当指向 PCB 3。怎样做到这一点，而又不丢失 PCB 2？',
            done: d => once(0, d, f => f.m.B === 3 && whole(f)),
            such: { '0': 'T<B B<2' },
            note: '2 已有副本，「阻塞」才可以取得 3',
            help: '「暂存」可以保存 2 的副本。PCB 2 右侧的指针保存着 3。',
        },
        {
            say: 'PCB 2 应当成为就绪队列的队首，PCB 1 位于其后。其余的指针应当怎样改写？',
            note: '旧值首先有了副本，指针才可以改写',
            help: 'PCB 2 右侧的指针应当指向 PCB 1，「就绪」应当指向 PCB 2。首先改写的指针，旧值必须已有副本。',
        },
    ],
    [
        {
            say: '六个 PCB 应当排到就绪队列的末尾，指针却只能改写两次。它们之间的指针是否需要改写？',
            pick: [['需要', '六个 PCB 的先后次序没有改变，它们之间的指针仍然正确。'], ['不需要']],
            note: '六个 PCB 的次序不变，指针可以保留',
        },
        {
            say: '怎样只改写一次，便使就绪队列通向全部八个 PCB？',
            done: d => once(1, d, f => chain(f.m, 'R').list.length === 8),
            such: { '1': '4<B' },
            note: '队尾的指针取得 2，两个队列便相接',
            help: '就绪队列的队尾是 PCB 4，它右侧的指针原为空值。',
        },
        {
            say: '「阻塞」仍指向 PCB 2，它却应当为空。怎样以最后一次改写做到这一点？',
            note: '改写两个指针，便移动了整个队列',
            help: '空值也可以复制，另有几个指针原为空值。',
        },
    ],
    [
        {
            say: '图中没有「暂存」。系统如果立即使「执行」指向 PCB 1，PCB 5 会怎样？',
            done: d => once(2, d, f => f.m.X === 1),
            such: { '2': 'X<R' },
            note: '旧值 5 消失，系统无法找到 PCB 5',
        },
        {
            say: '旧值 5 必须首先复制到别处。PCB 5 应当排到就绪队列的末尾，哪一个指针最终应当等于 5？',
            pick: [['「就绪」', '就绪队列的队首应当是 PCB 4。'], ['PCB 1 右侧的指针', 'PCB 1 将要执行，它右侧的指针最终应当为空。'], ['PCB 8 右侧的指针']],
            note: '旧值 5 可以直接到达最终的位置',
        },
        {
            say: '怎样使「执行」指向 PCB 1，而没有任何 PCB 丢失？',
            done: d => once(2, d, f => f.m.X === 1 && whole(f)),
            such: { '2': '8<X X<R' },
            note: '5 已有副本，「执行」便可以取得 1',
        },
        {
            say: '「执行」和「就绪」此时都指向 PCB 1。怎样使就绪队列依次为 4、8、5，并且只有 PCB 1 执行？',
            note: '每个旧值都直接到达最终的位置',
            help: '「就绪」应当指向 PCB 4。此后，PCB 1 右侧的指针应当为空。',
        },
    ],
    [
        {
            say: 'PCB 2 应当位于 PCB 4 与 PCB 8 之间。哪些指针必须改写？',
            pick: [['只有 PCB 4 的指针', '「阻塞」便仍指向 PCB 2，PCB 2 也仍通向 PCB 3。'], ['「阻塞」、2 和 4 的指针'], ['「就绪」和「阻塞」', '就绪队列的队首仍是 PCB 1，「就绪」不必改写。']],
            note: '三个指针依次应当等于 3、8、2',
        },
        {
            say: '三个指针的旧值依次是 2、3、8，它们恰好互相交换。首先改写其中之一，是否总会丢失 PCB？',
            pick: [['总会丢失'], ['适当选择便不会', '三个旧值都只有一份，无论哪一个首先消失，都有一个 PCB 丢失。']],
            note: '旧值循环交换，必须有一处暂时保存',
        },
        {
            say: '图中没有「暂存」。哪一个指针可以借用，暂时保存一个旧值，而不使任何 PCB 丢失？',
            done: d => once(3, d, f => whole(f) && [3, 5, 8].some(p => f.m[p] === LEVELS[3].start.B)),
            such: { '3': '5<B' },
            note: '队尾的指针原为空值，它可以借用',
            help: '空值没有指向任何 PCB，它消失之后，没有 PCB 丢失。',
        },
        {
            say: '怎样使三个指针都取得新值，并且使借用的指针最后恢复为空？',
            note: '借用的指针最后重新取得空值',
            help: '空值不必保存，系统可以从另一个队尾的指针再次复制它。',
        },
    ],
] satisfies GuideStep[][];
