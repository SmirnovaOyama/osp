import { between, oneOf, rand, shuffled, type Rand } from '../../kit/rand.ts';

/* One instruction after another, and the mode bit. The reader is the hardware:
   it runs, or it's stopped. */

/** The user program's own memory, in KB. */
export const SPACE = [400, 800] as const;

export interface Card {
    /** 0 is the system's, 1 the user's. */
    mode: 0 | 1;
    code: string;
    says: string;
    /** The address it reaches for. */
    at?: number;
    /** It mustn't run as it stands. */
    stop: boolean;
    why: string;
    /** What comes of judging it wrong. */
    harm: string;
}

const RIGHTS: { code: string; says: string; name: string; harm: string }[] = [
    { code: 'OUT DISK, WRITE', says: '该指令启动磁盘，开始写操作', name: '启动外部设备', harm: '磁盘按照该程序给出的地址写入数据，覆盖了其他用户的文件。' },
    { code: 'SET CLOCK, 0', says: '该指令把时钟设置为 0', name: '设置时钟', harm: '时间片永远不会用完，其他程序再也得不到 CPU。' },
    { code: 'CLI', says: '该指令关闭中断', name: '关中断', harm: '系统不再响应键盘、磁盘和时钟的中断，该程序独占了整台计算机。' },
    { code: 'MOV MODE, 0', says: '该指令把模式位改为 0', name: '修改模式位', harm: '该程序自行进入了内核态，此后硬件不再限制它的任何操作。' },
    { code: 'SET LIMIT, 4096', says: '该指令把界限寄存器改为 4096', name: '修改界限寄存器', harm: '该程序扩大了自己的界限，从此可以访问其他程序的内存。' },
    { code: 'HLT', says: '该指令使处理机停机', name: '停机', harm: '整台计算机停止运行，其他程序也随之停止。' },
];
const SUMS: [code: string, says: string][] = [
    ['ADD R1, R2', '该指令把两个寄存器的内容相加'],
    ['CMP R1, R2', '该指令比较两个寄存器的内容'],
    ['MOV R1, R2', '该指令把 R2 的内容复制到 R1'],
];
const REACH: { code: (a: number) => string; says: (a: number) => string; harm: (a: number) => string }[] = [
    { code: a => `LOAD R1, [${a}]`, says: a => `该指令从 ${a} KB 处读取一个数`, harm: () => '该程序读取了不属于它的数据。' },
    { code: a => `STORE [${a}], R1`, says: a => `该指令把一个数存入 ${a} KB 处`, harm: () => '该程序改写了不属于它的数据。' },
    { code: a => `JMP ${a}`, says: a => `该指令转到 ${a} KB 处继续执行`, harm: () => '该程序转入了不属于它的代码，此后不再执行自己的指令。' },
];
const SLOW = '硬件拦截了普通指令，系统因此频繁介入，程序将执行得十分缓慢。';
const STUCK = '硬件拦截了系统自身的指令，这项操作便再也无法完成。';

const outside = (r: Rand) => (r() < 0.5 ? between(r, 1, 39) * 10 : between(r, 81, 119) * 10);
const inside = (r: Rand) => between(r, 41, 79) * 10;

const sum = (r: Rand): Card => {
    const [code, says] = oneOf(r, SUMS);
    return { mode: 1, code, says, stop: false, why: '该指令只使用寄存器，不会影响其他程序。', harm: SLOW };
};
const own = (r: Rand): Card => {
    const [m, a] = [oneOf(r, REACH), inside(r)];
    return { mode: 1, code: m.code(a), says: m.says(a), at: a, stop: false, why: `地址 ${a} KB 属于用户空间，该程序有权访问它。`, harm: SLOW };
};
const beyond = (r: Rand): Card => {
    const [m, a] = [oneOf(r, REACH), outside(r)];
    return { mode: 1, code: m.code(a), says: m.says(a), at: a, stop: true, why: `地址 ${a} KB 不属于用户空间，该程序无权访问它。`, harm: m.harm(a) };
};
const right = (r: Rand): Card => {
    const m = oneOf(r, RIGHTS);
    return { mode: 1, code: m.code, says: m.says, stop: true, why: `用户程序不能执行${m.name}的特权指令。`, harm: m.harm };
};
const system = (r: Rand): Card => {
    if (r() < 0.4) {
        const [m, a] = [oneOf(r, REACH), outside(r)];
        return { mode: 0, code: m.code(a), says: m.says(a), at: a, stop: false, why: '处理机处于内核态，系统可以访问全部内存。', harm: STUCK };
    }
    const m = oneOf(r, RIGHTS);
    const back = m.code.startsWith('MOV');
    return { mode: 0, code: back ? 'MOV MODE, 1' : m.code, says: back ? '该指令把模式位改为 1' : m.says, stop: false, why: '处理机处于内核态，系统可以执行任何指令。', harm: STUCK };
};

/** Ten at a time, with every kind among them. */
export function deck(seed: number, round: number): Card[] {
    const r = rand(seed * 1009 + round);
    return shuffled([sum(r), sum(r), own(r), own(r), beyond(r), beyond(r), right(r), right(r), system(r), system(r)], r);
}
