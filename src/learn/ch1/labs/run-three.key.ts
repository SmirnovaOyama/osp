import type { Key } from '../../types.ts';
import { isIo, LEVELS, pack, pieces } from './run-three.sim.ts';

/** '20-40-50 / 40-50-30': the computing, the I/O and the computing of each program, from the uppermost down. */
export const lay = (level: number, programs: string) => {
    const left = pieces(LEVELS[level]).map((p, i) => ({ ...p, i }));
    const take = (ms: number, io: boolean) => left.splice(left.findIndex(p => p.ms === ms && p.io === io), 1)[0].i;
    return { [String(level)]: pack(programs.split(/[-/]/).map((ms, place) => take(Number(ms), isIo(place)))) };
};

export default [
    {
        lay: lay(0, '20-40-50 / 40-50-30'),
        why: [
            '两道程序的计算合计 140 ms，等于限定的时间，因此 CPU 不能有片刻空闲。读者如果由短到长依次摆放各段，程序 B 等待 50 ms 的输入输出（I/O）时，程序 A 只剩 30 ms 的计算，CPU 便空闲 20 ms。',
            'I/O 由设备完成，不占用 CPU。程序 A 位于最上面，首先执行。它等待 I/O 时，CPU 执行程序 B 的第一段计算；程序 B 等待 I/O 时，CPU 执行程序 A 的第二段计算。',
            '这两段计算都不能短于同时进行的 I/O，因此 40 ms 与 50 ms 的计算分别对应 40 ms 与 50 ms 的 I/O。',
            '最先与最后执行的两段不必填补等待，因此取较短的 20 ms 与 30 ms，二者可以互换位置。',
        ],
    },
    {
        lay: lay(1, '30-90-50 / 40-100-40 / 50-90-30'),
        why: [
            '每次 I/O 至少需要 90 ms，而最长的计算段只有 50 ms，因此每次等待都需要两段计算来填补。',
            '三道程序各用自己的设备，I/O 可以同时进行。CPU 依次执行三者的第一段计算，再依次执行第二段，因此 C 的第一段处于 A 与 B 的等待之中，A 的第二段处于 B 与 C 的等待之中。',
            '这两段计算各填补两次等待，因此取最长的 50 ms。程序 B 的两段各填补一次，取 40 ms。最先与最后执行的两段不填补等待，取 30 ms。',
            '计算恰好填满三次等待：A 为 $40+50=90$ ms，B 为 $50+50=100$ ms，C 为 $50+40=90$ ms。长短不同的两段一经互换，CPU 便会空闲。',
        ],
    },
    {
        lay: lay(2, '30-100-40 / 50-30-40 / 50-50-30'),
        why: [
            '磁盘一次只能服务一道程序。计算段如果保持上一关的位置，I/O 段无论怎样摆放，CPU 都会空闲。例如，程序 A 如果使用磁盘 100 ms，B 与 C 的第一段计算便只能填补 90 ms。',
            '三次 I/O 合计 180 ms，都处于 A 的第一段计算之后、C 的第二段计算之前。全程只有 240 ms，因此这两段计算各取 30 ms。',
            '磁盘用 100 ms 服务程序 A，CPU 同时执行 B 与 C 的第一段计算，二者各取 50 ms。磁盘再用 80 ms 服务 B 与 C，CPU 同时执行 A 与 B 的第二段，二者各取 40 ms。',
            '程序 B 的 I/O 必须取 30 ms，否则它到 180 ms 才完成，CPU 从 170 ms 起便空闲 10 ms。',
        ],
    },
] satisfies Key[];
