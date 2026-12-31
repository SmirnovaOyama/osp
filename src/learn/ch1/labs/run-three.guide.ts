import type { GuideStep } from '../../types.ts';
import { lay } from './run-three.key.ts';
import { isIo, judge, LEVELS, unpack, type Run } from './run-three.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** What comes of the pieces; nothing as long as a place is empty. */
const made = (level: number, d: Drafts) => judge(LEVELS[level], unpack(d[level] ?? '', LEVELS[level]));
/** Once it has begun, the disk goes from one program straight to the next. */
const steady = (r: Run) => {
    const io = r.spans.filter((_, i) => isIo(i));
    return Math.min(...io.map(s => s.from)) === 30 && Math.max(...io.map(s => s.to)) === 210;
};
/** The CPU has something to do all the while the disk serves program A. */
const covered = (r: Run) => r.gaps.every(g => g.to <= r.spans[1].from || g.from >= r.spans[1].to);

export default [
    [
        {
            say: '每道程序先计算，再等待 [[I/O|I/O 即输入与输出，例如读写磁盘。它由设备完成，图中以空心的方框表示。]] 完成，最后再次计算。六段工作归入 A 与 B 并运行之后，[[CPU|CPU 是执行计算的部件，每一时刻只执行一道程序。图中最上面一行是它的工作。]] 在何时空闲？',
            run: true,
            done: d => !!made(0, d),
            such: lay(0, '20-40-30 / 40-50-50'),
            note: 'A 与 B 都不能执行时，CPU 便空闲',
        },
        {
            say: '两道程序共有 230 [[ms|ms 即毫秒，1000 ms 等于 1 秒。图中各段工作的长度都以它为单位。]] 的工作。CPU 可以空闲多久，全部工作仍能在 140 ms 内完成？',
            pick: [['90 ms', 'CPU 空闲 90 ms，两道程序便需要 230 ms，与逐一执行相同。'], ['20 ms', '四段计算合计 140 ms，CPU 再空闲 20 ms，全程便是 160 ms。'], ['0 ms']],
            note: '四段计算合计 140 ms，CPU 不能空闲',
        },
        {
            say: '程序 A 位于最上面，CPU 首先执行它。程序 A 等待 I/O 时，CPU 能够执行哪一段？',
            pick: [['A 的第二段计算', '程序 A 的 I/O 完成之后，它的第二段计算才能开始。'], ['B 的第一段计算'], ['B 的 I/O', 'I/O 由设备完成，它不占用 CPU。']],
            note: 'B 的第一段计算填补 A 的等待',
        },
        {
            say: '程序 B 等待 I/O 时，CPU 同样不能空闲。怎样搭配长短不同的各段，两次等待才能都被填满？',
            note: '计算与 I/O 重叠，全程只用 140 ms',
            help: '与 I/O 同时进行的计算不能短于这段 I/O。20 ms 与 30 ms 的计算填不满任何一段 I/O。',
        },
    ],
    [
        {
            say: '三道程序各用一台设备，三段 I/O 可以同时进行。九段工作归入程序并运行之后，一段计算能否填满一次等待？',
            run: true,
            done: d => !!made(1, d),
            such: lay(1, '30-90-30 / 40-90-40 / 50-100-50'),
            note: '每次等待都需要至少两段计算来填补',
        },
        {
            say: 'CPU 每次从能够执行的程序中选取最上面的一道。程序 A 等待时，哪两段计算依次填补这段时间？',
            pick: [['B 的两段计算', 'B 的第一段结束之后，B 也要等待 I/O，它的第二段不能接续执行。'], ['A 与 B 的第二段', 'A 的 I/O 尚未完成，A 的第二段不能开始。'], ['B 与 C 的第一段']],
            note: 'B 与 C 的第一段填补 A 的等待',
        },
        {
            say: 'CPU 执行 C 的第一段计算时，哪些程序正在等待 I/O？',
            pick: [['只有 A', 'B 的第一段早于 C 的第一段结束，B 此时也在等待 I/O。'], ['A 与 B'], ['A、B 与 C', 'C 正在计算，它的 I/O 尚未开始。']],
            note: 'C 的第一段同时填补 A 与 B 的等待',
        },
        {
            say: '另有一段计算也处于两道程序的等待之中。怎样分配长短不同的各段，CPU 才能始终没有空闲？',
            note: '最长的两段计算各填补两次等待',
            help: '同时填补两次等待的计算应当取最长的两段。最先与最后执行的计算不填补等待，可以取最短的两段。',
        },
    ],
    [
        {
            say: '三道程序共用一块磁盘，磁盘逐一完成它们的 I/O。三段 I/O 归入程序并运行之后，磁盘怎样服务三道程序？',
            run: true,
            done: d => !!made(2, d),
            such: lay(2, '30-30-50 / 40-50-40 / 50-100-30'),
            note: '三段 I/O 依次使用磁盘，不再重叠',
        },
        {
            say: '三段 I/O 合计 180 ms，全程只有 240 ms，磁盘因此只能空闲 60 ms。磁盘在哪些时候必定空闲？',
            pick: [['相邻两段 I/O 之间', '下一道程序如果已经排队，磁盘便立即为它服务，中间没有间隔。'], ['首尾两段计算期间'], ['CPU 空闲期间', '程序 A 使用磁盘时，CPU 也可能空闲，磁盘此时正在工作。']],
            note: '首尾两段计算期间，磁盘必定空闲',
        },
        {
            say: '首尾两段计算各取 30 ms，磁盘便不能再有停顿。怎样使磁盘从 30 ms 起连续工作，直到完成全部 I/O？',
            run: true,
            done: d => {
                const r = made(2, d);
                return !!r && (r.won || steady(r));
            },
            such: lay(2, '30-100-50 / 40-50-40 / 50-30-30'),
            note: '磁盘从 30 ms 起连续工作，没有停顿',
            help: '程序 A 的 I/O 完成之前，程序 B 应当已经开始排队。因此，A 的 I/O 不能短于 B 的第一段计算。',
        },
        {
            say: '程序 A 使用磁盘时，CPU 只能执行 B 与 C 的第一段计算。怎样使 CPU 在此期间没有空闲？',
            run: true,
            done: d => {
                const r = made(2, d);
                return !!r && (r.won || (steady(r) && covered(r)));
            },
            such: lay(2, '30-100-40 / 50-50-40 / 50-30-30'),
            note: 'B 与 C 的第一段填满 A 的 I/O',
            help: 'B 与 C 的第一段合计不能短于程序 A 的 I/O。计算段不必保留上一关的位置。',
        },
        {
            say: '磁盘服务程序 B 与 C 时，CPU 同样不能空闲。怎样使磁盘与 CPU 同时保持繁忙？',
            note: '磁盘连续工作，CPU 也没有空闲',
            help: 'B 的 I/O 越短，它的第二段计算便能越早开始。C 应当在 B 的 I/O 完成之前开始排队。',
        },
    ],
] satisfies GuideStep[][];
