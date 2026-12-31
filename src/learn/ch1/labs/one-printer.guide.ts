import type { GuideStep } from '../../types.ts';
import { back, front, mixed, PAGE, START, unspell, type Sheet } from './one-printer.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** What the wires of a level come to. The second level begins with those of the first. */
const wired = (d: Drafts) => front(0, unspell(d['0'] ?? START[0]));
const spooled = (d: Drafts) => front(1, unspell(d['1'] ?? d['0'] ?? START[0]));
const shared = (d: Drafts) => back(unspell(d['2'] ?? START[2]));
/** The paper as it lies there at the end. */
const paper = <S extends { sheets: readonly Sheet[] }>({ frames }: { frames: readonly { s: S }[] }) => frames[frames.length - 1].s.sheets;
const whole = (x: Sheet) => x.out === 'whole' && x.lines.length === PAGE && !mixed(x);

const BOTH = `${START[2]} queue.out>w2.take disk.text>w2.read w2.out>p2.in`;

export default [
    [
        {
            say: '两个[[进程|进程是正在执行的程序。图中的进程甲与进程乙各有一份文档需要印出。]]交替执行，各自把文字送往同一台打印机。执行之后，纸上印出什么？',
            run: true,
            note: '两份文档的文字混杂在一张纸上',
        },
        {
            say: '打印机每收到一行文字便印出一行。怎样才能使两份文档不再混杂？',
            pick: [['进程甲每次送出两行', '进程乙仍会在两次之间送出文字，纸上仍有两份文档。'], ['一份印完，再印另一份'], ['打印机辨认文字的来源', '打印机只接收文字，它无从得知文字来自哪个进程。']],
            note: '进程应当独自使用打印机，直到写完',
        },
        {
            say: '进程在第一行之前发出「申请」，在最后一行之后发出「写完」。怎样借助[[锁|锁在同一时刻只归一个进程占用。其他进程申请它，便须等待它被释放。]]完整地印出一份文档？',
            run: true,
            done: d => paper(wired(d)).some(whole),
            such: { '0': `${START[0]} a.ask>lock.take b.ask>lock.take` },
            note: '一个进程占用锁，另一个进程只能等待',
            help: '两个进程都应当申请锁。如果只有一个进程申请，另一个进程便不必等待。',
        },
        {
            say: '占用锁的进程写完之后，另一个进程仍在等待。怎样使两份文档都印出？',
            note: '进程写完便释放锁，后来者随之占用它',
            help: '进程写完之后便不再需要打印机。它此时发出的信号应当使锁重新空闲。',
        },
    ],
    [
        { say: '进程甲如今写到第 2 行便停下。沿用上一关的线路，执行之后，进程乙能否印出文档？', run: true, note: '进程甲停下，却仍然占用着锁' },
        {
            say: '进程甲停下时，怎样才能使进程乙不必等待它？',
            pick: [['进程甲停下时释放锁', '纸上已经印有进程甲的两行，进程乙的文字会与它们混杂。'], ['进程乙不申请锁', '进程乙的文字便会印在进程甲尚未印完的纸上。'], ['两者各写一个文件']],
            note: '进程写入各自的文件，互不妨碍',
        },
        {
            say: '[[打印进程|打印进程专门负责打印。它取得一份请求，读出相应的文件，再把文字逐行送往打印机。]]代替两个进程使用打印机。怎样使它从文件中完整地印出一份文档？',
            run: true,
            done: d => {
                const r = spooled(d);
                return paper(r).some(whole) && r.frames.some(f => f.hop?.from === 'w1.out');
            },
            such: { '1': 'a.text>f1.in b.text>f2.in a.done>w1.take b.done>w1.take f1.out>w1.read f2.out>w1.read w1.out>p1.in' },
            note: '进程写完文件，打印进程才读取它',
            help: '「取」接收请求，「读」接收文件的内容。请求如果来得过早，打印进程便只能读到一部分文字。',
        },
        {
            say: '打印进程正在打印时，另一份请求到来便会丢失。怎样借助[[队列|队列依照到来的次序保存请求，每次送出最早的一份。]]使两份文档都印出？',
            note: '队列保存请求，打印进程依次处理它们',
            help: '请求应当首先进入队列。打印进程空闲时，队列便送出最早的一份请求。',
        },
    ],
    [
        { say: '打印机一将在中途损坏，纸上的两行文字随之作废。执行之后，队列中其余的请求有无进程处理？', run: true, note: '打印机一损坏，打印进程一随之停止' },
        {
            say: '怎样使打印机一损坏之后，另一个打印进程继续处理队列中的请求？',
            run: true,
            done: d => {
                const r = shared(d);
                const { broken } = r.frames[r.frames.length - 1].s;
                return paper(r).some(x => whole(x) && x.by !== broken);
            },
            such: { '2': BOTH },
            note: '打印进程二取走其余的请求，继续打印',
            help: '打印进程二的用途与打印进程一相同。它同样需要取得请求、读取内容，并且把文字送往一台打印机。',
        },
        {
            say: '损坏的打印机只印出两行，请求却已经离开队列。怎样使这份文档重新印出？',
            run: true,
            done: d => {
                const sheets = paper(shared(d));
                const torn = sheets.find(x => x.out === 'torn');
                return !!torn && sheets.some(x => whole(x) && x.lines[0].d === torn.lines[0].d);
            },
            such: { '2': `${BOTH} p1.fail>queue.in p2.fail>queue.in` },
            note: '「故障」信号使文档重新进入队列',
            help: '打印机损坏时仍能发出一个信号。请求再次进入队列以后，另一个打印进程便能取走它。',
        },
        {
            say: '磁盘只能容纳两份文档，文档丙仍在等待空位。磁盘应当在何时删除一份文档？',
            note: '文档印完之后，磁盘才删除它的副本',
            help: '打印机可能在「读完」与「印完」之间损坏。只要文档还可能重印，磁盘便应当保留它的副本。',
        },
    ],
] satisfies GuideStep[][];
