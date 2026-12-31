import type { GuideStep } from '../../types.ts';
import { BLOCKS, isPlan, run, START } from './microkernel.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** A level's run as the reader has set it up. The places are the same ones on all levels. */
const tried = (level: number, d: Drafts) => {
    const plan = d.plan !== undefined && isPlan(d.plan) ? d.plan : START;
    const [ask, ahead] = [Number(d.ask ?? 1), Number(d.ahead ?? 1)];
    const r = run(level, plan, ask, ahead);
    return { ...r, plan, ask, all: r.frames[r.frames.length - 1].got === BLOCKS };
};

export default [
    [
        {
            say: '五项服务起初都位于[[内核|内核是操作系统的核心部分，图中位于横线之下。它的内存一旦损坏，整个系统便停止运行。]]。磁盘驱动中途崩溃，客户能否读完八块数据？',
            run: true,
            note: '内核中的崩溃使整个系统停止',
        },
        {
            say: '横线之上是[[用户态|用户态的程序各有自己的内存，一个程序崩溃时，其他程序不受影响。]]。怎样使磁盘驱动崩溃之后，客户仍能读完八块数据？',
            run: true,
            done: d => tried(0, d).all,
            such: { plan: '01000' },
            note: '驱动成为进程，它的崩溃不影响内核',
            help: '读者先选中「磁盘驱动」，再选中横线上方的「单独的进程」，它便离开内核。',
        },
        {
            say: '内核至多 18 千行，除去固有的 8 千行，只剩 10 千行。哪一项服务最值得留在内核？',
            pick: [['网络协议', '它有 20 千行，内核容纳不下，读取数据时也不经过它。'], ['虚拟存储器', '它只有 6 千行，然而读取数据时不经过它，留在内核没有益处。'], ['文件服务']],
            note: '每次读取都要经过文件服务',
        },
        {
            say: '怎样使内核不超过 18 千行，而每块数据仍然只引起 4 次[[切换|客户的请求或者数据每穿过横线一次，便发生一次切换，它需要花费时间。]]？',
            note: '内核只留下使用最频繁的服务',
            help: '长条中的数字是各项服务的行数，竖线是内核的限度。磁盘驱动崩溃时，同一进程中的服务也随之终止。',
        },
    ],
    [
        {
            say: '内核的限度降为 8 千行，它不能容纳任何一项服务。五项服务如果各自成为进程，每块数据引起几次切换？',
            run: true,
            done: d => tried(1, d).plan === '12345' || tried(1, d).won,
            such: { plan: '12345' },
            note: '五个进程彼此分开，每块切换 8 次',
        },
        {
            say: '在这 8 次切换中，客户与文件服务的往返占 4 次。其余 4 次从何而来？',
            pick: [['网络协议的崩溃', '网络协议崩溃之后重新启动，读取数据的路线并不经过它。'], ['文件服务请求磁盘驱动'], ['磁盘驱动读出数据', '磁盘驱动读出数据时，没有消息穿过横线。']],
            note: '进程之间的消息必须经过内核',
        },
        {
            say: '怎样使文件服务请求磁盘驱动时不经过内核，而另外三项服务先后崩溃，也不影响读取？',
            note: '同一进程中的服务直接调用，没有切换',
            help: '一项服务崩溃，同一进程中的其他服务也随之终止。这次崩溃的是网络协议、虚拟存储器和调度策略。',
        },
    ],
    [
        { say: '磁盘驱动这次中途崩溃。上一关的布局能否使客户读完八块数据？', run: true, note: '同一进程中的服务一同终止' },
        {
            say: '怎样使磁盘驱动的崩溃不影响文件服务，而内核仍然只有 8 千行？',
            run: true,
            done: d => {
                const r = tried(2, d);
                return r.won || (r.all && !r.plan.includes('0'));
            },
            such: { plan: '12345' },
            note: '二者分开之后，切换的次数重新增加',
        },
        {
            say: '请求与答复都是[[消息|消息是一个进程交给另一个进程的一份数据，它由内核转交。]]，一次往返切换 4 次。客户每次请求 4 块，往返的切换是否增加？',
            run: true,
            done: d => tried(2, d).ask > 1,
            such: { plan: '12345', ask: '4' },
            note: '消息携带几块数据，切换的次数都相同',
        },
        {
            say: '客户每次请求 4 块，平均每块仍切换 5 次。怎样使它降到 2 次？',
            note: '切换取决于消息的条数，而不是数据',
            help: '数据要经过两段路程：从磁盘驱动到文件服务，再从文件服务到客户。缓冲区只有 4 格，每批不能超过 4 块。',
        },
    ],
] satisfies GuideStep[][];
