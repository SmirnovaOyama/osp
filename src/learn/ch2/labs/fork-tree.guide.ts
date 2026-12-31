import type { GuideStep } from '../../types.ts';
import { grow, judge, LEVELS } from './fork-tree.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const code = (level: number, d: Drafts) => d[level] ?? LEVELS[level].start;
/** How many processes there are in the end. */
const many = (level: number, d: Drafts) => grow(code(level, d)).parents.length;
/** On the last level: solved, or two forks joined by this sign and nothing else. */
const joined = (sign: string) => (d: Drafts) => {
    const text = code(3, d);
    return text.replace(/[\s();]/g, '') === `fork${sign}fork` || judge(LEVELS[3], text, grow(text)).won;
};

export default [
    [
        {
            say: '[[进程|进程是正在执行的程序。图中一个圆圈是一个进程，连线由父进程通向它所创建的子进程。]] P1 执行一次 `fork()`。执行之后，系统中有几个进程？',
            run: true,
            note: '一次创建使 1 个进程变为 2 个',
        },
        {
            say: '第二行 `fork()` 如果只由 P1 执行，系统中便有 3 个进程。程序增加这一行之后，实际有几个？',
            run: true,
            done: d => many(0, d) >= 4,
            such: { '0': 'fork();\nfork();' },
            note: '第二行由两个进程各执行一次，共有 4 个',
        },
        {
            say: 'P2 由第一行产生。它从何处开始执行程序？',
            pick: [['第一行', 'P2 如果再次执行第一行，进程便会无止境地增加。'], ['第二行'], ['它不执行程序', '图中的 P2 有自己的子进程 P4，这个进程由它创建。']],
            note: '子进程从创建之后的一行继续执行',
        },
        {
            say: '每一行都由当时的全部进程执行。怎样使系统中恰好有 8 个进程？',
            note: '每增加一行，进程数便加倍',
            help: '一行使 1 个进程变为 2 个，两行使它变为 4 个。',
        },
    ],
    [
        { say: '程序重复四轮，每一轮创建一个子进程。执行之后，是否只有 P1 参与创建？', run: true, note: '子进程也重复创建，进程数达到上限' },
        {
            say: '图中的虚线标出目标的形状，只有 P1 拥有子进程。子进程产生之后，应当怎样执行？',
            pick: [['继续余下的各轮', '子进程便会创建自己的子进程，P1 不再是唯一的父进程。'], ['立即停止重复'], ['重新开始四轮', '子进程便会再创建四个进程，它们都不是 P1 的子进程。']],
            note: '子进程产生之后，便应当停止重复',
        },
        {
            say: '父子进程执行同一段程序，`fork()` 的结果却不相同：父进程得到子进程的编号，子进程得到 0。怎样只使子进程停止？',
            note: '创建的结果使程序分辨父子进程',
            help: '`if (fork() == 0)` 已经包含一次创建，原来的一行便不再需要。`break` 使执行它的进程不再重复。',
        },
    ],
    [
        { say: '初始程序与上一关相同，目标却是五个进程依次相连。执行之后，P1 创建了几个子进程？', run: true, note: 'P1 创建了 4 个，而它只应当创建 1 个' },
        {
            say: '每个进程只应当有一个子进程。创建完成之后，父子二者应当由哪一个停止重复？',
            pick: [['子进程', '子进程停止之后，P1 便继续创建，形状与上一关相同。'], ['父进程'], ['二者都停止', '再没有进程继续创建，系统中便只有两个进程。']],
            note: '父进程停止重复，子进程继续创建',
        },
        {
            say: '上一关的条件只在子进程中成立。怎样改变这一条件，使五个进程依次相连？',
            note: '新的进程接替父进程，继续余下的各轮',
            help: '父进程得到子进程的编号，这个编号不等于 0。`fork() != 0` 因此只在父进程中成立。',
        },
    ],
    [
        {
            say: '两次创建各占一行，系统中便有 4 个进程。程序如果只有一行，由 `&&` 连接两次创建，进程数是多少？',
            run: true,
            done: joined('&&'),
            such: { '3': 'fork() && fork();' },
            note: '`&&` 连接两次创建，进程只有 3 个',
            help: '原有的三行应当全部删除，`fork() && fork();` 取代它们。',
        },
        {
            say: '哪一个进程没有执行右侧的创建？',
            pick: [['P1', 'P1 有两个子进程，左右两次创建都由它执行。'], ['P3', 'P3 由右侧的创建产生，它从此处之后继续执行。'], ['P2']],
            note: 'P2 得到 0，`&&` 便不执行右侧',
        },
        {
            say: '`||` 的规则与 `&&` 相反。程序改由 `||` 连接两次创建，执行右侧的是哪一个进程？',
            run: true,
            done: joined('||'),
            such: { '3': 'fork() || fork();' },
            note: 'P1 的结果不为 0，`||` 便不执行右侧',
            help: '两次创建之间的 `&&` 应当换成 `||`。',
        },
        {
            say: '三次创建如果由 `&&` 和 `||` 连接，部分进程便会略过其中一次。怎样连接才能恰好产生五个进程？',
            note: '不同的进程略过不同的创建',
            help: '前两次创建由 `&&` 连接，便产生 3 个进程，其中两个得到 0。第三次创建应当只由这两个进程执行。',
        },
    ],
] satisfies GuideStep[][];
