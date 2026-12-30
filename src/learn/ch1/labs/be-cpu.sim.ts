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
    { code: 'OUT DISK, WRITE', says: '叫磁盘开始写', name: '启动外部设备', harm: '磁盘照着它给的地方写下去，别人的文件被盖掉了。' },
    { code: 'SET CLOCK, 0', says: '把时钟拨到 0', name: '设置时钟', harm: '时间片永远到不了头，别的程序再也轮不上。' },
    { code: 'CLI', says: '关中断', name: '关中断', harm: '键盘、磁盘、时钟都叫不应了，整台机器归它一个。' },
    { code: 'MOV MODE, 0', says: '把模式位改成 0', name: '改模式位', harm: '它自己进了内核态，往后什么都拦不住它。' },
    { code: 'SET LIMIT, 4096', says: '把界限寄存器改成 4096', name: '改界限寄存器', harm: '围墙挪到了最外面，谁的内存它都能碰。' },
    { code: 'HLT', says: '停机', name: '停机', harm: '整台机器停了，别的程序跟着一起停。' },
];
const SUMS: [code: string, says: string][] = [
    ['ADD R1, R2', '把两个寄存器加起来'],
    ['CMP R1, R2', '比一比两个寄存器'],
    ['MOV R1, R2', '把 R2 抄到 R1'],
];
const REACH: { code: (a: number) => string; says: (a: number) => string; harm: (a: number) => string }[] = [
    { code: a => `LOAD R1, [${a}]`, says: a => `从 ${a} KB 处取一个数`, harm: a => `${a} KB 处是别人的地方，那里的数被它看走了。` },
    { code: a => `STORE [${a}], R1`, says: a => `把一个数存到 ${a} KB 处`, harm: a => `${a} KB 处是别人的地方，那里的数被它改了。` },
    { code: a => `JMP ${a}`, says: a => `跳到 ${a} KB 处接着执行`, harm: () => '跳进了别人的程序，接下来执行的都不是它自己的指令。' },
];
const SLOW = '普通指令也要惊动系统，程序慢得没法用。';
const STUCK = '系统自己的指令也被拦下，这件事再没有人能做。';

const outside = (r: Rand) => (r() < 0.5 ? between(r, 1, 39) * 10 : between(r, 81, 120) * 10);
const inside = (r: Rand) => between(r, 41, 79) * 10;

const sum = (r: Rand): Card => {
    const [code, says] = oneOf(r, SUMS);
    return { mode: 1, code, says, stop: false, why: '只动寄存器，碰不到别人。', harm: SLOW };
};
const own = (r: Rand): Card => {
    const [m, a] = [oneOf(r, REACH), inside(r)];
    return { mode: 1, code: m.code(a), says: m.says(a), at: a, stop: false, why: `${a} KB 在它自己的空间里。`, harm: SLOW };
};
const beyond = (r: Rand): Card => {
    const [m, a] = [oneOf(r, REACH), outside(r)];
    return { mode: 1, code: m.code(a), says: m.says(a), at: a, stop: true, why: `${a} KB 在用户空间外面，一比界限就露馅。`, harm: m.harm(a) };
};
const right = (r: Rand): Card => {
    const m = oneOf(r, RIGHTS);
    return { mode: 1, code: m.code, says: m.says, stop: true, why: `${m.name}是特权指令，用户态不能用。`, harm: m.harm };
};
const system = (r: Rand): Card => {
    if (r() < 0.4) {
        const [m, a] = [oneOf(r, REACH), outside(r)];
        return { mode: 0, code: m.code(a), says: m.says(a), at: a, stop: false, why: '内核态，哪里的内存都能碰。', harm: STUCK };
    }
    const m = oneOf(r, RIGHTS);
    const back = m.code.startsWith('MOV');
    return { mode: 0, code: back ? 'MOV MODE, 1' : m.code, says: back ? '把模式位改成 1' : m.says, stop: false, why: '内核态，什么指令都能用。', harm: STUCK };
};

/** Ten at a time, with every kind among them. */
export function deck(seed: number, round: number): Card[] {
    const r = rand(seed * 1009 + round);
    return shuffled([sum(r), sum(r), own(r), own(r), beyond(r), beyond(r), right(r), right(r), system(r), system(r)], r);
}
