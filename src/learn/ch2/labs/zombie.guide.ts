import type { GuideStep } from '../../types.ts';
import { find, follow, INIT, LEVELS, SIZE, unpack, type Table } from './zombie.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** Whether it came to this after some call. */
const once = (level: number, d: Drafts, is: (t: Table) => boolean) => follow(LEVELS[level], unpack(d[level] ?? '')).frames.slice(1).some(f => is(f.table));
const FOUR = '3fork,3fork,3fork,3fork';

export default [
    [
        {
            say: '进程表有七个[[表项|进程表中的一行是一个表项，它记录一个进程。]]，P3 执行 `fork` 便创建一个[[子进程|一个进程创建另一个进程，前者称为父进程，后者称为子进程。]]。怎样使七个表项全部被占用？',
            done: d => once(0, d, t => t.procs.length === SIZE),
            such: { '0': FOUR },
            note: '四个子进程占用了其余四个表项',
        },
        {
            say: '四个子进程都在运行，目标却只允许 P3 运行。其中一个进程执行 `exit` 而终止，它的表项会怎样？',
            done: d => once(0, d, t => t.procs.some(p => p.state === 'zombie')),
            such: { '0': `${FOUR},4exit` },
            note: '进程已经终止，表项却仍然保留',
            help: '选中 P4 所在的一行，执行系统调用的进程便是 P4。',
        },
        {
            say: '进程已经终止，表项仍然保留，它便称为僵尸。P3 如果此时执行 `wait`，系统会怎样？',
            pick: [['使僵尸恢复运行', '终止的进程不能恢复，`wait` 只取走它的退出码。'], ['撤销僵尸的表项'], ['不作任何改变', 'P3 是它的父进程，取走退出码之后，系统便不再保留表项。']],
            note: '父进程执行 `wait`，系统才撤销表项',
        },
        {
            say: '怎样使七个表项全部被占用，却只有 P3 在运行？',
            note: '父进程不执行 `wait`，僵尸便一直存在',
            help: '目标没有限制僵尸的数目。其余三个子进程也可以终止。',
        },
    ],
    [
        {
            say: '四个僵尸占用四个表项。P3 如果逐一执行 `wait`，六步之中还剩几步可以创建进程？',
            pick: [['两步'], ['五步', '一次 `wait` 只回收一个子进程，四个僵尸需要四步。']],
            note: '两步只能创建两个进程，数目不足',
        },
        {
            say: '六个运行的进程之中必须包括 shell，它此时却在等待。什么事件使它恢复运行？',
            pick: [['P4 的表项撤销', 'P4 是 P3 的子进程，shell 只等待自己的子进程。'], ['P3 终止'], ['shell 执行 `fork`', 'shell 正在等待，它不能执行系统调用。']],
            note: 'shell 等待 P3，P3 终止它才恢复',
        },
        {
            say: 'P3 如果终止，四个僵尸便没有父进程。它们的表项会怎样？',
            done: d => once(1, d, t => !find(t, 3)),
            such: { '1': '3exit' },
            note: '1 号进程收养四个僵尸，并立即回收',
        },
        {
            say: '进程表只剩两个进程，shell 已经恢复运行。怎样以其余五步使六个进程运行？',
            note: '一次 `exit` 取代了四次 `wait`',
            help: 'shell 同样可以执行 `fork`，每执行一次，运行的进程便增加一个。',
        },
    ],
    [
        {
            say: 'shell 直接创建的进程，[[PPID|PID 是进程自己的编号，PPID 是父进程的编号。]] 都等于 2。PPID 在什么情况下改变？',
            pick: [['子进程终止', '子进程终止之后成为僵尸，它的 PPID 仍然不变。'], ['父进程终止'], ['父进程执行 `wait`', '`wait` 只回收终止的子进程，它不改变 PPID。']],
            note: '父进程终止，1 号进程便收养子进程',
        },
        {
            say: 'shell 不会终止，它的子进程因此不会改变 PPID。两个后代应当由哪一个进程创建？',
            pick: [['shell', '二者便始终是 shell 的子进程。'], ['1 号进程', '1 号进程始终在等待，它不能执行 `fork`。'], ['shell 的子进程']],
            note: 'shell 创建 P3，P3 再创建两个进程',
        },
        {
            say: '怎样使两个后代的 PPID 都变为 1，而且二者仍在运行？',
            done: d => once(2, d, t => t.procs.filter(p => p.ppid === INIT && p.pid > 2 && p.state === 'run').length >= 2),
            such: { '2': '2fork,3fork,3fork,3exit' },
            note: 'P3 终止，两个后代由 1 号进程收养',
            help: 'P3 创建两个进程之后，自己便应当终止。',
        },
        {
            say: '怎样使 shell 没有子进程，它的两个后代却仍在运行？',
            note: '中间的进程已经回收，shell 没有子进程',
            help: 'P3 终止之后成为僵尸，它仍是 shell 的子进程。shell 可以回收它。',
        },
    ],
    [
        {
            say: '三个僵尸的父进程是 P3。哪一次系统调用便能使三者全部消失？',
            pick: [['P3 执行 `wait`', '一次 `wait` 只回收一个子进程，三个僵尸需要三步。'], ['shell 执行 `wait`', '三者不是 shell 的子进程，shell 不能回收它们。'], ['P3 执行 `exit`']],
            note: 'P3 终止，1 号进程便回收三个僵尸',
        },
        {
            say: '1 号进程此后只有 shell 一个子进程，它自己又不执行 `fork`。其余四个子进程从何而来？',
            pick: [['由 shell 直接创建', 'shell 不会终止，1 号进程便不会收养它的子进程。'], ['由终止的进程留下']],
            note: '中间的进程终止，留下的子进程便被收养',
        },
        {
            say: '中间的进程如果是 shell 的子进程，shell 还须多用一步回收它。怎样使 1 号进程成为它的父进程？',
            done: d => once(3, d, t => !find(t, 3) && t.procs.some(p => p.pid > 6 && p.ppid === INIT)),
            such: { '3': '3fork,3exit' },
            note: 'P3 终止之前创建 P7，P7 随即被收养',
            help: 'P3 终止之后，它的子进程由 1 号进程收养。P3 终止之前仍可以创建一个进程。',
        },
        {
            say: '还剩五步。怎样使 1 号进程有五个子进程，而且没有僵尸？',
            note: '被收养的进程充当中间进程，无须回收',
            help: '进程表有四个空闲表项。P7 终止之后，1 号进程收养它的全部子进程。',
        },
    ],
] satisfies GuideStep[][];
