import type { GuideStep } from '../../types.ts';
import { DAYS, judge, live, PRIMS, START, type Op, type Prim, type Tracks } from './primitives.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** The four primitives as they lie, without the cards' numbers. */
const tracks = (d: Drafts) =>
    Object.fromEntries(
        PRIMS.map(p => [
            p,
            (d[p] ?? '').split(' ').filter(Boolean).map(x => {
                const [, op, arg] = x.split(':');
                return { op, arg } as Op;
            }),
        ]),
    ) as unknown as Tracks;
/** What has come of it after so many of the day's events. */
const after = (day: number, events: number, d: Drafts) => live(tracks(d), START, DAYS[day].slice(0, events)).verdict;

const lay = (...all: string[]) => all.map((c, i) => `${i + 1}:${c}`).join(' ');
const FLAG: Record<Prim, string> = { block: 'block1', wake: 'block0', hold: 'hold1', free: 'hold0' };
const BLOCK = lay('take', 'write:block1', 'put:block', 'pick');
const four = (p: Prim) => lay('take', `write:${FLAG[p]}`, 'put:flags', 'pick');
const FOUR = Object.fromEntries(PRIMS.map(p => [p, four(p)]));

export default [
    [
        {
            say: 'P1 请求读取磁盘，系统执行阻塞[[原语|原语是系统执行的一小段程序，其中每张卡片是一步。]]。怎样使 P1 的 [[PCB|PCB 是进程控制块，它代表一个进程。它位于哪一个队列，进程便处于哪一种状态。]] 离开 CPU，进入阻塞队列？',
            run: true,
            done: d => {
                const all = tracks(d).block;
                const take = all.findIndex(c => c.op === 'take');
                return take >= 0 && all.slice(take).some(c => c.op === 'put' && (c.arg === 'block' || c.arg === 'flags'));
            },
            such: { block: lay('take', 'put:block') },
            note: 'P1 进入阻塞队列，标志却没有改变',
            help: '「取下」使 P1 离开 CPU，「放入」使它进入一个队列。',
        },
        {
            say: 'P1 的[[标志|图中 PCB 之下有「阻塞」和「挂起」两个标志，1 表示「是」，0 表示「否」。]]仍说明它没有阻塞，唤醒原语因此找不到它。怎样使标志与队列一致？',
            run: true,
            done: d => ['idle', 'ok'].includes(after(0, 1, d)),
            such: { block: lay('take', 'write:block1', 'put:block') },
            note: 'P1 的标志与队列一致，CPU 却已空闲',
        },
        {
            say: 'P1 离开之后，没有进程占用 CPU。阻塞原语怎样使优先级最高的就绪进程执行？',
            run: true,
            done: d => after(0, 2, d) === 'ok',
            such: { block: BLOCK },
            note: 'P1 和 P2 先后阻塞，CPU 没有空闲',
            help: '「调度」使优先级最高的就绪进程占用 CPU。',
        },
        {
            say: '磁盘读入数据之后，系统执行唤醒原语。怎样使六个事件依次发生，而没有丢失任何进程？',
            note: '标志和队列同时改变，进程便不会丢失',
            help: '唤醒原语的步骤与阻塞原语相同，写入的标志和放入的队列却不相同。',
        },
    ],
    [
        {
            say: 'P1 在等待磁盘时被用户挂起，磁盘随后读入它的数据。P1 被唤醒之后，应当进入哪一个队列？',
            pick: [['就绪队列', 'P1 仍被用户挂起，系统不应当调度它。'], ['静止就绪队列'], ['静止阻塞队列', '数据已经到达，P1 不再等待磁盘。']],
            note: '唤醒只结束等待，P1 仍处于挂起',
        },
        {
            say: '用户有时挂起就绪的进程，有时挂起阻塞的进程。挂起原语应当把二者放入同一个队列吗？',
            pick: [['应当', '阻塞的进程被挂起之后仍等待磁盘，它应当进入静止阻塞队列。'], ['不应当']],
            note: '去向取决于进程原来的状态',
        },
        {
            say: '卡片不能判断进程的状态，「放入」却可以按标志选择队列。怎样使挂起原语适用于就绪和阻塞的进程？',
            run: true,
            done: d => after(1, 3, d) === 'ok',
            such: { block: BLOCK, wake: lay('take', 'write:block0', 'put:ready', 'pick'), hold: four('hold') },
            note: '两个标志有四种组合，对应四个队列',
            help: '「改写」首先写入标志，「放入 按标志」随后依据两个标志选择队列。阻塞原语沿用上一关的四张卡片。',
        },
        {
            say: '怎样使四个原语适用于全部状态，十二个事件都得到正确的结果？',
            note: '原语只改写一个标志，去向由标志决定',
            help: '唤醒原语只应当改写「阻塞」，激活原语只应当改写「挂起」。',
        },
    ],
    [
        {
            say: '[[中断|中断是设备发出的信号，它使系统暂停当前的原语，首先执行另一个原语。]]可能在任何两张卡片之间到来。上一关的四个原语是否仍然正确？',
            run: true,
            done: d => judge(1, tracks(d)).won,
            such: FOUR,
            note: 'P1 不在任何队列，唤醒原语找不到它',
        },
        {
            say: '「屏蔽中断」使中断等候，「开放中断」使它立即到来。原语执行哪几步时，中断不应当到来？',
            pick: [['「取下」至「放入」'], ['「放入」至「调度」', 'PCB 已经进入队列，标志也与队列一致，中断能够找到它。'], ['只有「改写」', '「取下」之后，PCB 不在任何队列中，中断同样找不到它。']],
            note: '「取下」至「放入」应当连续完成',
        },
        {
            say: '阻塞原语如果从开始到结束始终屏蔽中断，结果怎样？',
            run: true,
            done: d => {
                const r = judge(2, tracks(d));
                return r.won || r.verdict === 'late';
            },
            such: { ...FOUR, block: lay('mask', 'take', 'write:block1', 'put:flags', 'pick', 'open') },
            note: '中断等候四步，设备已经覆盖旧的数据',
            help: '「屏蔽中断」位于最前，「开放中断」位于最后。',
        },
        {
            say: '中断至多等候三步。怎样使它随时到来，而四个原语都不丢失进程？',
            note: '三步连续完成，中断随后立即开放',
            help: 'PCB 进入队列之后，中断便不会造成危害，「调度」因此不必屏蔽中断。四个原语都应当如此。',
        },
    ],
] satisfies GuideStep[][];
