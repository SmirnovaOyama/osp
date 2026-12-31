import type { GuideStep } from '../../types.ts';
import { follow, judge, letters, ROOM, run, TEXT, unspell, type Case, type Link } from './pipe.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const joined = (d: Drafts) => follow(JSON.parse(d.join ?? '[]') as Link[]);
const wires = (...all: string[]) => ({ join: JSON.stringify(all.map(w => ({ from: w.split('>')[0], to: w.split('>')[1] }))) });

/** What has been cut. What solved the second level is where the third begins. */
const cut = (level: number, d: Drafts) => unspell(d[`cut${level}`] ?? (level === 2 && judge(1, unspell(d.cut1 ?? ''), ROOM).won ? d.cut1 : ''), level === 3);
const size = (d: Drafts) => Number(d.size ?? ROOM);
const CASE = (level: number, d: Drafts): Case => (level === 1 ? { text: TEXT } : level === 2 ? { text: '', endless: true, takes: 2 } : { text: letters(size(d)), back: true });
/** How it stands with everybody once nobody can go on, and whether all is well. */
const end = (level: number, d: Drafts) => {
    const { frames, ok } = run(cut(level, d), CASE(level, d));
    return { ...frames[frames.length - 1].states, ok };
};
const WRITERS = 'b.w1 c.w1 s.w1 c.w2 s.w2';
const BACK = 'b.w1 s.w1 a.w2 s.w2';

export default [
    [
        {
            say: 'A 产生五个字母，它们应当依次经过 B 和 C，最后到达屏幕。A 的输出如果直接连接 B 的输入，结果怎样？',
            run: true,
            done: d => joined(d).won || (JSON.parse(d.join ?? '[]') as Link[]).some(l => l.from === 'a.out' && l.to === 'b.in'),
            such: wires('a.out>b.in'),
            note: '进程的内存彼此独立，字母没有离开 A',
            help: '读者先选中 A 的「输出」，再选中 B 的「输入」，图中便出现一根线。',
        },
        {
            say: '[[管道|管道是系统管理的一段存储空间，数据从写端进入，从读端取出。]]可以由两个进程共同使用。怎样使字母经过管道一到达 B？',
            run: true,
            done: d => joined(d).hops.some(h => h.at === 'b'),
            such: wires('a.out>p1.w', 'p1.r>b.in'),
            note: 'A 写入管道一，B 从中读出字母',
            help: '数据从 A 的「输出」进入管道一的「写端」，再从「读端」进入 B 的「输入」。',
        },
        {
            say: 'B 已经取得字母。管道二中的字母应当从何而来？',
            pick: [['管道一直接送来', '管道只保存数据，它不能自行传送数据。'], ['B 写入管道二']],
            note: '写入和读出都由进程完成',
        },
        {
            say: '怎样使字母依次经过 B 和 C，最后到达屏幕？',
            note: '五根线首尾相接，字母到达屏幕',
            help: 'B 写入管道二，C 从中读出字母，C 的「输出」再连接屏幕的「输入」。',
        },
    ],
    [
        {
            say: '[[shell|shell 是接受命令的进程，A、B、C 都由它创建。]] 创建两条管道之后才创建 A、B、C，三者因此都持有各条管道的两端。图中的线如果全部保留，结果怎样？',
            run: true,
            note: 'A 已经终止，B 却仍在等待数据',
        },
        {
            say: 'A 已经终止，管道一也已读空。B 为什么仍在等待？',
            pick: [['管道一中仍有字母', '五个字母都已读出，并且到达屏幕。'], ['仍有进程持有写端'], ['B 不能读取管道一', 'B 已经读出五个字母，它持有读端。']],
            note: '持有写端的进程可能继续写入数据',
        },
        {
            say: '写端全部关闭之后，B 才能得知数据结束。管道一的写端还由哪些进程持有？怎样使 B 终止？',
            run: true,
            done: d => {
                const s = end(1, d);
                return s.a === 'end' && s.b === 'end';
            },
            such: { cut1: 'b.w1 c.w1 s.w1' },
            note: 'B 已经终止，C 却仍在等待数据',
            help: '读者选中一根线，便剪断它。B 自己也持有管道一的写端，它因此等待自己写入数据。',
        },
        {
            say: '怎样只剪断五根线，使四个进程都能终止？',
            note: '进程一旦终止，便自动关闭它的各端',
            help: '管道二与管道一同理。A 最先终止，它持有的各端随之关闭，A 的线因此可以保留。',
        },
    ],
    [
        {
            say: 'C 现在只读出两个字母便终止，A 却不断写入。A 和 B 能否随 C 终止？',
            run: true,
            note: '管道先后写满，A 和 B 都在等待空间',
        },
        {
            say: 'C 已经终止，B 却仍在等待空间。系统何时才能断定今后没有进程读取管道二？',
            pick: [['C 终止之后', '其他进程仍持有读端，它们可能继续读取。'], ['读端全部关闭之后'], ['写端全部关闭之后', '写端说明今后是否有进程写入，它与读取无关。']],
            note: '持有读端的进程可能继续读取数据',
        },
        {
            say: '读端全部关闭之后，进程一旦写入，便收到[[信号|信号是系统发给进程的通知。写入的进程收到这种信号，便立即终止。]]而终止。怎样使 B 随 C 终止？',
            run: true,
            done: d => end(2, d).b === 'signal',
            such: { cut2: `${WRITERS} a.r2 b.r2 s.r2` },
            note: 'B 随 C 终止，A 却仍在等待空间',
            help: 'B 自己也持有管道二的读端。上一关的五根线仍应剪断。',
        },
        {
            say: '怎样使 A 也随 B 终止，而剪断的线总共只有十根？',
            note: 'C 终止使 B 终止，B 又使 A 终止',
            help: '管道一与管道二同理。C 最先终止，它持有的各端随之关闭，C 的读端因此可以保留。',
        },
    ],
    [
        {
            say: '管道二现在通回 A。A 写完数据便关闭自己的写端，然后才读取管道二。怎样使 B 得知数据已经结束？',
            run: true,
            done: d => end(3, d).b === 'end',
            such: { cut3: 'b.w1 s.w1' },
            note: 'B 已经终止，A 却仍在等待数据',
            help: '管道一的写端如果只由 A 持有，A 关闭它之后，B 便得知数据结束。',
        },
        {
            say: '管道二也已读空，A 为什么仍在等待？怎样使数据全部返回，A 也随之终止？',
            run: true,
            done: d => end(3, d).ok,
            such: { cut3: BACK },
            note: '数据全部返回，A 和 B 先后终止',
            help: 'A 自己也持有管道二的写端。',
        },
        {
            say: '数据如果长达 24 个字节，A 和 B 能否终止？',
            run: true,
            done: d => {
                const s = end(3, d);
                return judge(3, cut(3, d), size(d)).won || (s.a === 'space' && s.b === 'space');
            },
            such: { cut3: BACK, size: '24' },
            note: 'A 等待 B 读取，B 又等待 A 读取',
        },
        {
            say: 'A 写完全部数据之后才开始读取。此时数据可以存放在哪些地方？',
            pick: [['只有管道一', 'B 已经从管道一读出一部分，并且写入管道二。'], ['两条管道', 'B 读出一个字节而尚未写入时，该字节位于 B 的内存。'], ['两条管道和 B']],
            note: 'B 的内存也能存放一个字节',
        },
        {
            say: '每条管道能够存放 8 个字节。A 至多发送多少字节，双方才不会陷入[[死锁|几个进程互相等待，都不能继续执行，这种状态称为死锁。]]？',
            note: '合计 17 个字节，再多一个便陷入死锁',
            help: '管道一、B 的内存和管道二都可以存满。B 每次只读出一个字节。',
        },
    ],
] satisfies GuideStep[][];
