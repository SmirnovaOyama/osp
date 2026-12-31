import type { GuideStep } from '../../types.ts';
import { follow, gaps, state, type Frame } from './seven-states.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const tried = (level: number, d: Drafts) => follow(level, d[level] ?? '');
/** Whether it came to this by a certain time. */
const once = (level: number, d: Drafts, is: (f: Frame) => boolean, by = Infinity) => tried(level, d).frames.some((f, t) => t <= by && is(f));

export default [
    [
        {
            say: '[[进程|进程是正在执行的程序，图中的 P1 便是一个进程。]] P1 先计算 2 ms，再等待 [[I/O|I/O 是输入和输出。进程等待 I/O 时，不使用 CPU。]] 5 ms，然后计算 2 ms。时间一直前进到它终止，哪些状态没有出现？',
            done: d => tried(0, d).over,
            such: { '0': '.'.repeat(10) },
            note: 'P1 没有经过两种静止状态',
        },
        {
            say: '两种静止状态都位于外存。系统[[挂起|挂起使进程由内存移到外存。读者选中图中的 P1，系统便挂起它，需要 1 ms。]]进程，进程才移到外存。怎样使 P1 在外存中等待 I/O？',
            done: d => once(0, d, f => state(f, 0) === 'blockS'),
            such: { '0': '...1' },
            note: 'P1 移到外存，它的 I/O 照常进行',
            help: 'P1 在 3 ms 开始等待 I/O。系统从此时起挂起它，它便处于静止阻塞。',
        },
        {
            say: 'P1 位于外存，它的 I/O 在 8 ms 完成。P1 此时转入哪一种状态？',
            pick: [['活动就绪', '活动就绪的进程位于内存，P1 却仍在外存。'], ['执行', '进程返回内存之后，才能执行。'], ['静止就绪']],
            note: 'I/O 完成，静止阻塞便转为静止就绪',
        },
        {
            say: '系统[[激活|激活使进程由外存返回内存。读者再次选中图中的 P1，系统便激活它，需要 1 ms。]] P1，P1 才能继续执行。怎样使 P1 只转换八次，便经过全部七种状态？',
            note: '一次挂起使 P1 经过两种静止状态',
            help: '激活如果早于 I/O 的完成，P1 便转入活动阻塞，不会经过静止就绪。',
        },
    ],
    [
        {
            say: '内存只能容纳两个进程，P3 因此从外存开始。系统如果从不挂起或激活进程，三个进程能否都在 15 ms 内终止？',
            done: d => tried(1, d).over,
            such: { '1': '.'.repeat(15) },
            note: 'P3 始终位于外存，CPU 两次空闲',
        },
        {
            say: '从 6 ms 起，P1 和 P2 都在内存中等待 I/O，CPU 因此空闲。哪一个进程更适合让出内存？',
            pick: [['P2', 'P2 只等待 2 ms，它很快便需要返回内存。'], ['两者都不适合', '进程位于外存时，I/O 照常进行，等待的进程不必占用内存。'], ['P1']],
            note: 'P1 等待 7 ms，它应当让出内存',
        },
        {
            say: '每次挂起或激活都需要 1 ms，两次不能同时进行。怎样使 P3 不晚于 6 ms 便处于活动就绪？',
            done: d => once(1, d, f => state(f, 2) === 'ready', 6),
            such: { '1': '...13' },
            note: 'P1 让出内存，P3 从 5 ms 起就绪',
            help: 'P1 在 3 ms 开始等待，系统从此时起便可以挂起它，随后激活 P3。',
        },
        {
            say: 'P1 仍位于外存，它还须计算 2 ms。怎样使三个进程都在 15 ms 内终止？',
            note: '等待 I/O 的进程不必占用内存',
            help: 'P2 在 10 ms 终止，它让出内存。P1 的 I/O 也在此时完成。',
        },
    ],
    [
        {
            say: '同样的三个进程必须在 14 ms 内终止。系统如果沿用上一关的安排，CPU 在哪一段时间空闲？',
            done: d => {
                const r = tried(2, d);
                const [gap, ...more] = gaps(r.frames);
                return r.won || (r.over && !more.length && gap?.from === 10);
            },
            such: { '2': '...13.....1...' },
            note: 'P1 从 10 ms 起返回内存，CPU 空闲 1 ms',
            help: '系统在 3 ms 挂起 P1，在 4 ms 激活 P3，在 10 ms 激活 P1。',
        },
        {
            say: 'P1 的 I/O 在 10 ms 完成，激活需要 1 ms。系统最迟应当从何时起激活它？',
            pick: [['10 ms', 'P1 在 11 ms 才能就绪，CPU 仍然空闲 1 ms。'], ['9 ms'], ['I/O 完成之后', '等待 I/O 的进程同样可以激活，它返回内存之后继续等待。']],
            note: 'I/O 尚未完成，系统便可以激活 P1',
        },
        {
            say: '从 8 ms 起，P2 最后一次执行，P3 等待 I/O，二者占用全部内存。哪一个可以为 P1 让出位置？',
            pick: [['P2', 'P2 正在使用 CPU，它离开之后，CPU 便会空闲。'], ['P3']],
            note: 'P3 等待到 12 ms，它可以暂时离开',
        },
        {
            say: 'P3 离开之后，还须及时返回内存。怎样使三个进程都在 14 ms 内终止？',
            note: '各进程都在 I/O 完成之前返回内存',
            help: 'P2 在 10 ms 终止，它让出的位置可以供 P3 使用。P3 的 I/O 在 12 ms 完成。',
        },
    ],
] satisfies GuideStep[][];
