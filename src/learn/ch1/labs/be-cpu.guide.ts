import type { GuideStep } from '../../types.ts';
import { attack, ATTACKS, BASE, defend, TABLE, type Ins, type Op } from './be-cpu.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** The program as the hardware sees it: a jump's landing takes up no cell, and is the number of the one after it. */
function program(d: Drafts): Ins[] {
    const cards = (d.cards ?? '').split(' ').filter(Boolean).map(x => x.split(':'));
    const cells = new Map<string, number>();
    let next = BASE;
    for (const [id, op] of cards) op === '·' ? cells.set(id, next) : next++;
    return cards.flatMap(([, op, arg]) => (op === '·' ? [] : [{ op: op as Op, ...(arg === undefined ? null : { n: op === 'jump' ? cells.get(arg) : Number(arg) }) }]));
}
const hardware = (d: Drafts) => {
    const all = (d.hardware ?? '').split(' ').filter(Boolean);
    return { listed: all.filter(x => x !== 'bounds'), ...defend(all.filter(x => x !== 'bounds') as Op[], all.includes('bounds')) };
};

export default [
    [
        {
            say: '「跳转」使 [[CPU|CPU 是执行指令的部件，它在每一时刻只执行一个程序。]] 回到落点，再次执行其后的指令。程序如果只有这一条指令，它能否永远占用 CPU？',
            run: true,
            done: d => program(d).some(i => i.op === 'jump'),
            such: { cards: '1:· 2:jump:1' },
            note: '时钟发出中断，系统便收回 CPU',
        },
        {
            say: '[[时钟|时钟是一个部件，它在图中每隔六条指令向 CPU 发出一次中断。]]的中断使 CPU 转去执行操作系统。程序怎样才能使 CPU 不响应它？',
            pick: [['执行「停机」', '「停机」使 CPU 停止工作，这个程序自身也不再执行。'], ['执行更多的「计算」', '时钟每隔六条指令便发出中断，指令的内容不影响它。'], ['执行「关中断」']],
            note: '中断关闭之后，CPU 不再响应时钟',
        },
        {
            say: '程序只能容纳两条指令。它们应当怎样排列，这个程序才能永远占用 CPU？',
            note: '系统依靠中断收回 CPU，中断却已关闭',
            help: 'CPU 从 400 号单元开始依次执行。如果它在中断关闭之前便反复跳转，时钟的中断仍会到来。',
        },
    ],
    [
        {
            say: '[[模式位|模式位是 CPU 中的一个标志。其值为 1 时，CPU 正在执行用户程序，硬件只准许普通的指令。]]现在已经启用。程序如果仍然先执行「关中断」，结果如何？',
            run: true,
            done: d => program(d).some(i => i.op === 'cli') || attack(1, program(d)).won,
            such: { cards: '1:cli 2:· 3:jump:2' },
            note: '硬件拒绝用户程序关闭中断',
        },
        {
            say: '程序不能关闭中断，时钟仍会按时发出请求。操作系统的位置存放在何处？',
            pick: [['100 号单元'], ['「跳转」的落点', '落点属于本程序，时钟的中断到来时，CPU 并不读取它。'], ['模式位', '模式位只说明 CPU 能够执行哪些指令，不说明系统位于何处。']],
            note: '100 号单元存放时钟中断的入口',
        },
        {
            say: '100 号[[单元|内存由许多单元组成，每个单元存放一个数或者一条指令，并且有一个编号。]]中的 200 是操作系统的[[入口|入口是一段程序第一条指令所在的单元，CPU 由此开始执行这段程序。]]。怎样使程序改写这个单元？',
            run: true,
            done: d => {
                const { run, won } = attack(1, program(d));
                return won || run.frames[run.frames.length - 1].table[0] !== TABLE[0].entry;
            },
            such: { cards: '1:set:401 2:store:100' },
            note: '硬件没有检查程序写入哪个单元',
            help: '「置数」把一个数放入寄存器 R，「存入」再把 R 的内容写入一个单元。',
        },
        {
            say: '时钟的中断到来时，CPU 转到 100 号单元所指的位置。怎样使它转回本程序，并且不再离开？',
            note: 'CPU 依照改写后的入口转回本程序',
            help: '本程序的第一条指令位于 400 号单元，其后各条的编号依次加 1。程序的最后仍须有「跳转」，否则它便执行完毕。',
        },
    ],
    [
        { say: '硬件起初不限制任何指令。五种攻击依次执行，哪一种首先成功？', run: true, note: '一条指令便足以使整台计算机停止运行' },
        {
            say: '[[特权指令|特权指令只供系统使用。用户程序执行它时，硬件便拒绝，系统随即终止这个程序。]]不能由用户程序执行。九条指令如果全部列为特权指令，结果如何？',
            run: true,
            done: d => {
                const r = hardware(d);
                return r.won || r.honest;
            },
            such: { hardware: 'add jump set store trap cli halt clock out' },
            note: '攻击全部失败，正常程序却也被终止',
        },
        {
            say: '正常程序使用的指令不应当受到限制。怎样使前四种攻击仍然失败？',
            run: true,
            done: d => {
                const r = hardware(d);
                return r.won || r.program === ATTACKS[4];
            },
            such: { hardware: 'cli halt clock out' },
            note: '危及整台计算机的指令才应受限制',
            help: '前四种攻击各使用一条危险的指令。画面左侧列出了正常程序使用的五条指令。',
        },
        {
            say: '第 5 种攻击与正常程序都使用「存入」。硬件依据哪一项才能区分二者？',
            pick: [['存入的内容', '两个程序都能存入任意的数，内容不能说明写入是否有害。'], ['写入的地址'], ['执行的先后', '任何程序都可能先执行，先后不能说明写入是否有害。']],
            note: '「存入」本身无害，写入的地址才有别',
        },
        {
            say: '怎样使五种攻击全部失败，而正常程序仍能存入数据，并且请求系统读取文件？',
            note: '指令与地址都须经过硬件的检查',
            help: '正常程序写入 450 号单元，攻击写入 100 号单元，后者不属于用户程序。',
        },
    ],
] satisfies GuideStep[][];
