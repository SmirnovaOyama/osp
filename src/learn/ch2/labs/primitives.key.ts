import type { Key } from '../../types.ts';

const cards = (...all: string[]) => all.map((c, i) => `${i + 1}:${c}`).join(' ');
/** The same steps for all four of them, which differ only in the flag they write. */
const four = (flag: string) => cards('take', `write:${flag}`, 'put:flags', 'pick');
/** And with interrupts kept out until the PCB is in its queue again. */
const six = (flag: string) => cards('mask', 'take', `write:${flag}`, 'put:flags', 'open', 'pick');
const all = (make: (flag: string) => string) => ({ block: make('block1'), wake: make('block0'), hold: make('hold1'), free: make('hold0') });

export default [
    {
        lay: { block: cards('take', 'write:block1', 'put:block', 'pick'), wake: cards('take', 'write:block0', 'put:ready', 'pick') },
        why: [
            '原语是系统执行的一段程序，每张卡片代表一步。P1 等待磁盘时，系统若只把它的进程控制块（PCB）移入阻塞队列，唤醒原语此后便找不到它。',
            '唤醒原语在阻塞队列寻找进程，调度程序在就绪队列选择进程，二者都要核对 PCB 的标志。P1 的标志若仍为「阻塞 0」，便与阻塞队列不一致。',
            '阻塞原语因此首先「取下」P1，使它离开 CPU，再执行「改写 阻塞 1」和「放入 阻塞」。CPU 此时空闲，「调度」使优先级最高的就绪进程执行。',
            '唤醒原语从阻塞队列「取下」PCB，写入「阻塞 0」，再把它放入就绪队列。「调度」仍不可缺少，因为被唤醒者的优先级可能高于执行中的进程。',
        ],
    },
    {
        lay: all(four),
        why: [
            '上一关的唤醒原语总是把 PCB 放入就绪队列。然而 P1 在等待磁盘时被用户挂起，数据到达以后仍不参与调度，应当进入静止就绪队列。',
            'PCB 的两个标志分别记录进程是否等待磁盘、是否被挂起，四种组合对应四个队列。「放入 按标志」依据标志选择队列，因此适用于任何状态的进程。',
            '四个原语于是采用相同的四步，只有写入的标志不同。阻塞原语写入「阻塞 1」，唤醒原语写入「阻塞 0」，挂起原语写入「挂起 1」，激活原语写入「挂起 0」。',
            '唤醒原语若同时写入「挂起 0」，便会激活用户挂起的进程。「改写」必须位于「放入」之前，否则系统依据旧的标志选择队列。',
        ],
    },
    {
        lay: all(six),
        why: [
            '中断是设备发出的信号，它使系统暂停当前的原语，转而执行另一个原语。阻塞原语刚刚「取下」P1，磁盘中断若随即到来，P1 不在任何队列中，唤醒原语便找不到它。',
            'P1 随后进入阻塞队列，它的数据却已经到达，从此没有原语唤醒它。因此，「屏蔽中断」必须位于最前，使「取下」「改写」「放入」三步连续完成。',
            '「放入」完成以后，PCB 的标志与队列一致，系统便应立即「开放中断」。设备只能等候三步，「调度」若位于「开放中断」之前，便可能使设备等候四步，新的数据会覆盖旧的数据。',
            '其余三个原语若不屏蔽中断，也会发生同样的情形，因此四个原语都采用这一次序。',
        ],
    },
] satisfies Key[];
