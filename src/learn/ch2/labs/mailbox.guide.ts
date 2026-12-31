import type { GuideStep } from '../../types.ts';
import { judge, labels, LEVELS, pack, trace, unpack, type Op, type Turn } from './mailbox.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const kept = (level: number, d: Drafts) => unpack(d[level] ?? '', LEVELS[level]);
const turns = (level: number, d: Drafts): Turn[] => trace(level, kept(level, d).ops, kept(level, d).round);
const won = (level: number, d: Drafts) => {
    const mine = labels(kept(level, d));
    return !!mine && judge(level, turns(level, d), mine).won;
};

const [JIA, DING] = [0, 3];
/** What is asked of a process, at the box with this number on it. */
const send = (who: number, box: number): Op => ({ do: 'send', who, box: box - 1 });
const take = (who: number, box: number): Op => ({ do: 'take', who, box: box - 1 });
const end = (who: number): Op => ({ do: 'end', who });
const same = (a: Op, b: Op) => a.do === b.do && a.who === b.who && (a.do === 'end' || a.box === (b as typeof a).box);
/** Whether this has been asked, or the level is solved without it. */
const asked = (level: number, d: Drafts, op: Op, first = false) => won(level, d) || turns(level, d).some((t, i) => same(t.op, op) && (!first || !i));
const tried = (level: number, ...ops: Op[]) => ({ [level]: pack({ round: 0, ops, at: [undefined, undefined, undefined] }) });

export default [
    [
        {
            say: '三个[[信箱|信箱存放消息，进程向它发送消息，或者从它接收消息。]]失去了标签，它们各属一种类型。甲如果从 1 号接收消息，答复怎样？',
            done: d => asked(0, d, take(JIA, 1)),
            such: tried(0, take(JIA, 1)),
            note: '甲能够接收，1 号便不是共享信箱',
            help: '读者先选中上方的甲，再选中 1 号下方的「接收」。',
        },
        {
            say: '表中列出每种信箱的发送者和接收者。1 号或为私用，或为公用。哪一项操作能够分辨二者？',
            pick: [['甲发送', '两种信箱都允许甲发送，答复因此相同。'], ['丁发送'], ['丁接收', '两种信箱都不允许丁接收，答复因此相同。']],
            note: '只有公用信箱拒绝丁发送',
        },
        {
            say: '怎样以第二次操作查明 1 号的类型？',
            done: d => {
                const all = turns(0, d);
                return won(0, d) || all.slice(0, 2).some(t => t.left.length <= 2);
            },
            such: tried(0, take(JIA, 1), send(DING, 1)),
            note: '1 号已经查明，其余两个仍待分辨',
            help: '「重来」清空记录，读者可以重新试探。读者选中丁，丁再向 1 号发送。',
        },
        {
            say: '只剩一次操作。怎样分辨其余两个信箱，并且为三种类型选定编号？',
            note: '三次答复排除了其余五种配置',
            help: '共享信箱拒绝甲接收，公用信箱拒绝丁发送。表中选定三个编号之后，「核对」便比较编号与记录。',
        },
    ],
    [
        {
            say: '三个信箱现在都没有消息。甲如果仍然首先从 1 号接收，结果怎样？',
            done: d => asked(1, d, take(JIA, 1), true),
            such: tried(1, take(JIA, 1)),
            note: '甲有权接收，却因没有消息而阻塞',
        },
        {
            say: '甲[[阻塞|进程等待某一事件，暂时不能继续执行，这种状态称为阻塞。]]之后，怎样才能恢复执行？',
            pick: [['甲自己发送消息', '阻塞的进程不能执行任何操作。'], ['其他进程发送消息'], ['其他进程接收消息', '信箱中没有消息，接收不能唤醒甲。']],
            note: '唤醒甲须多用一次操作，三次便不足够',
        },
        {
            say: '「重来」清空记录。第一次操作怎样既能说明 1 号的类型，又能在其中留下一条消息？',
            done: d => asked(1, d, send(DING, 1), true),
            such: tried(1, send(DING, 1)),
            note: '1 号不是公用信箱，而且已有消息',
            help: '甲、乙、丙向任何信箱发送都能完成，只有丁的发送可能遭到拒绝。',
        },
        {
            say: '怎样以其余两次操作查明全部类型，而没有进程阻塞？',
            note: '发送在前，接收便不会阻塞',
            help: '1 号已有消息，甲从中接收便不会阻塞，答复说明它是私用还是共享。2 号没有消息，丁应当向它发送。',
        },
    ],
    [
        {
            say: '一次发送或者接收只有两种答复。两次操作至多能够分辨几种配置？',
            pick: [['两种', '第一次答复分出两组，第二次答复又把每组分为两组。'], ['四种'], ['六种', '两次答复的组合只有 $2 \\times 2$ 种。']],
            note: '四种结果不足以分辨六种配置',
        },
        {
            say: '「终止」使一个进程不再存在。私用信箱属于甲，甲如果终止，三个信箱会怎样？',
            done: d => asked(2, d, end(JIA)),
            such: tried(2, end(JIA)),
            note: '私用信箱随甲消失，它的编号已经查明',
        },
        {
            say: '其余两个信箱，一个是公用，另一个是共享。怎样以最后一次操作分辨二者？',
            note: '一次终止有三种结果，它提供的信息最多',
            help: '甲已经终止，乙和丙对二者的权限完全相同。丁向公用信箱发送，便遭到拒绝。',
        },
    ],
    [
        {
            say: '私用信箱现在属于甲或者丁。读者如果首先终止甲，答复说明什么？',
            done: d => asked(3, d, end(JIA), true),
            such: tried(3, end(JIA)),
            note: '三个信箱都在，私用信箱便属于丁',
        },
        {
            say: '丁随后也终止，私用信箱便消失，进程只剩乙和丙。二者能否分辨公用信箱与共享信箱？',
            pick: [['能够', '两种信箱都允许乙和丙发送并且接收，答复始终相同。'], ['不能']],
            note: '读者如果首先终止进程，操作便不足够',
        },
        {
            say: '第一次操作应当把十二种配置分为相等的两半。甲如果首先从 1 号接收，答复怎样？',
            done: d => asked(3, d, take(JIA, 1), true),
            such: tried(3, take(JIA, 1)),
            note: '无论答复怎样，配置都只剩六种',
            help: '「重来」清空记录，甲随后便可以首先接收。',
        },
        {
            say: '答复说明 1 号可能属于哪一个进程。怎样选择应当终止的进程，以其余两次操作查明一切？',
            note: '权限缩小范围，终止便能作出判断',
            help: '「阻塞」说明 1 号可能是甲的私用信箱，「拒绝」说明它可能是丁的私用信箱。读者应当终止可能的拥有者。',
        },
    ],
] satisfies GuideStep[][];
