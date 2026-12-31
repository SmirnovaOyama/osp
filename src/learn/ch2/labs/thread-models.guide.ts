import type { GuideStep } from '../../types.ts';
import { LEVELS, readPlan, run, START } from './thread-models.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const plan = (level: number, d: Drafts) => readPlan((level ? d.six : d.three) ?? START[level ? 1 : 0], LEVELS[level]);
const won = (level: number, d: Drafts) => run(level, plan(level, d)).won;
/** All six are on kernel threads, and those are so many. */
const uses = (d: Drafts, level: number, n: number) => !plan(level, d).includes(undefined) && new Set(plan(level, d)).size === n;
const [T3, T4] = [2, 3];

export default [
    [
        {
            say: '三个[[用户级线程|用户级线程由程序自己创建，系统内核中没有它们的记录。]]都接到 K1。T1 读取磁盘时，T2 和 T3 能否继续执行？',
            run: true,
            done: d => won(0, d) || new Set(plan(0, d)).size === 1,
            such: { three: '111' },
            note: 'K1 随 T1 阻塞，T2 和 T3 也不能执行',
        },
        {
            say: '内核只把 CPU 分配给[[内核支持线程|内核支持线程由系统内核创建，即图中的 K1 和 K2。用户级线程接到它，才能执行。]]。K1 阻塞之后，CPU 还能执行哪些线程？',
            pick: [['K1 上的线程', '内核只记录 K1 已经阻塞，其中就绪的线程没有记录。'], ['K2 上的线程'], ['任何就绪的线程', '与 K1 相连的线程必须随 K1 等待。']],
            note: 'K2 没有阻塞，它可以占用 CPU',
        },
        {
            say: '怎样使 CPU 在 T1 读取磁盘期间始终执行 T2 或者 T3？',
            note: 'T1 独占 K1，其他线程便不受影响',
            help: '读者先选中 T2，再选中 K2，T2 便改接 K2。与 T1 接到同一处的线程必须随它等待。',
        },
    ],
    [
        {
            say: '细线表示读取磁盘，T3 和 T4 都要读取。二者如果分别接到 K1 和 K2，CPU 能否从不空闲？',
            run: true,
            done: d => {
                const p = plan(1, d);
                return won(1, d) || (uses(d, 1, 2) && p[T3] !== p[T4]);
            },
            such: { six: '111222' },
            note: 'K1 和 K2 都要阻塞，CPU 终有空闲',
            help: '六个线程都须接到 K1 或者 K2。',
        },
        {
            say: '怎样连接 T3 和 T4，才能使两次读取绝不重叠？',
            pick: [['接到不同的两处', 'K1 和 K2 各自执行，两次读取便可能重叠。'], ['接到同一处']],
            note: '同一处的线程依次执行，读取有先有后',
        },
        {
            say: '怎样连接其余四个线程，使 CPU 从不空闲？',
            note: '一处读取磁盘，另一处始终可以计算',
            help: 'T4 读取 6 ms，另一处在此期间必须始终有线程可以执行。',
        },
    ],
    [
        {
            say: 'CPU 现在有两个。六个线程如果仍然只接到两个内核支持线程，两个 CPU 能否从不空闲？',
            run: true,
            done: d => won(2, d) || uses(d, 2, 2),
            such: { six: '112211' },
            note: '一个内核支持线程只能占用一个 CPU',
        },
        {
            say: '六个线程合计计算 24 ms。两个 CPU 如果从不空闲，六个线程应当在何时全部完成？',
            pick: [['6 ms', '两个 CPU 在 6 ms 之内至多计算 12 ms。'], ['12 ms'], ['24 ms', '两个 CPU 同时计算，各自只须承担一半。']],
            note: '每个 CPU 应当恰好计算 12 ms',
        },
        {
            say: 'T4 的计算和读取合计 10 ms，排在它之后的线程必然久等。怎样使 T4 不妨碍任何线程？',
            run: true,
            done: d => {
                const p = plan(2, d);
                return won(2, d) || (uses(d, 2, 3) && p.filter(k => k === p[T4]).length === 1);
            },
            such: { six: '112311' },
            note: 'T4 独占一处，其余五个线程占用两处',
            help: '六个线程都须接到内核支持线程，T4 应当单独使用其中一个。',
        },
        {
            say: '其余五个线程应当怎样分为两组，才能使两个 CPU 都从不空闲？',
            note: '两处计算，第三处等待磁盘',
            help: '每一组的计算和读取合计不能超过 12 ms。T3 应当在它所在的一组中最先执行，同组的线程按照编号依次执行。',
        },
    ],
    [
        {
            say: '内核改为执行另一个内核支持线程，现在须用 1 ms。六个线程如果各自独占一处，总共需要多久？',
            run: true,
            done: d => won(3, d) || uses(d, 3, 6),
            such: { six: '123456' },
            note: 'CPU 从不空闲，切换却用去 12 ms',
        },
        {
            say: '六个线程如果都接到 K1，内核便无须切换。总时间是否因此最短？',
            run: true,
            done: d => won(3, d) || uses(d, 3, 1),
            such: { six: '111111' },
            note: '切换全部省去，CPU 却空闲 8 ms',
        },
        {
            say: '六个线程的计算本身占用 24 ms。切换和空闲合计至多可以占用多久？',
            pick: [['6 ms'], ['8 ms', '总时间便达到 32 ms，超过目标。'], ['30 ms', '总时间才是 30 ms，其中 24 ms 用于计算。']],
            note: '切换和空闲合计不得超过 6 ms',
        },
        {
            say: '怎样使六个线程在 30 ms 之内完成？',
            note: '短暂的空闲比内核切换更省时间',
            help: '一个线程独占一处，内核往往须多切换 4 次。T3 读取 2 ms，T4 读取 6 ms，二者的得失并不相同。',
        },
    ],
] satisfies GuideStep[][];
