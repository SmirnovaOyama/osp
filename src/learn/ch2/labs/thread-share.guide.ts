import type { GuideStep } from '../../types.ts';
import { judge, LEVELS, type Frame } from './thread-share.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const tried = (level: number, d: Drafts) => judge(level, d[level] ?? LEVELS[level].start);
/** Whether it came to this at some moment. */
const once = (level: number, d: Drafts, is: (f: Frame) => boolean) => tried(level, d).frames.some(is);
const given = (level: number, ...changes: [from: string, to: string][]) => ({ [level]: changes.reduce((code, [from, to]) => code.replace(from, to), LEVELS[level].start) });

export default [
    [
        {
            say: 'T1 产生[[线程|线程是进程中能够独立执行的部分，一个进程可以有多个线程。]] T2，T2 把键入的数存入 `g`。执行之后，T1 输出的是什么？',
            run: true,
            note: 'T1 输出 0，T2 此时尚未存入 1200',
        },
        {
            say: 'T2 产生之后，两个线程都可以执行。系统首先执行哪一个？',
            pick: [['必定是 T1', '系统也可能首先执行 T2，这一次只是恰好选择了 T1。'], ['必定是 T2', '刚才首先执行的便是 T1，它因此输出了 0。'], ['两者都有可能']],
            note: '执行的先后由系统决定，程序不能预知',
        },
        {
            say: 'T1 只有在 T2 存入数字之后读取 `g`，才能得到 1200。怎样使 T1 总在此后读取？',
            note: 'T2 终止之后，T1 才读取 `g`',
            help: '`join();` 使 T1 停在原处，直到 T2 终止。T2 如果尚未产生，T1 便不会等待。',
        },
    ],
    [
        {
            say: '`x` 是 T1 的[[局部变量|局部变量归一个线程使用，其他线程的程序不能写出它的名称。]]，T1 把它交给 T2。执行之后，1200 存入了哪一个变量？',
            run: true,
            note: '1200 存入 T2 自己的 `p`，`x` 仍然是 0',
        },
        {
            say: 'T1 实际交给 T2 的是什么？',
            pick: [['变量 `x` 自身', 'T2 改变 `p` 之后，`x` 仍然是 0。它们是两个变量。'], ['`x` 的值 0'], ['`x` 的地址', '`x` 的地址是 7000，而 `p` 最初的值是 0。']],
            note: '`p` 只得到数值 0，与 `x` 再无关系',
        },
        {
            say: '每个变量都有一个[[地址|地址是变量在内存中的编号，它也是一个数。图中的「地址」一词之后便是这个编号。]]。怎样使 T2 得到的不是 0，而是 `x` 的地址 7000？',
            run: true,
            done: d => {
                const r = tried(1, d);
                const x = r.cells.find(c => c.of === 0 && c.name === 'x')?.addr;
                return r.frames.some(f => f.born && r.cells.some((c, i) => c.of === 1 && f.mem[1][i] === x));
            },
            such: given(1, ['create(f, x)', 'create(f, &x)']),
            note: 'T2 由此得知 `x` 位于 7000',
            help: '`&x` 应当取代 `create(f, x);` 中的 `x`，T2 得到的便是 7000。',
        },
        {
            say: 'T2 把 1200 存入 `p`，`p` 中的地址便被覆盖。T2 怎样把它存入地址 7000 上的变量？',
            note: 'T2 凭借地址改写了 T1 的变量',
            help: '`*p` 不是 `p` 自身，而是位于这一地址的变量。程序的开头规定 `p` 是一个数，它应当改为一个地址。',
        },
    ],
    [
        { say: '子进程把键入的数存入 `g`，父进程等待它终止，然后输出 `g`。执行之后，父进程输出的是什么？', run: true, note: '父进程输出 0，它的 `g` 没有改变' },
        {
            say: '两个 `g` 的地址都是 1000，值却不相同。原因何在？',
            pick: [['双方各有一份内存'], ['父进程读取过早', '父进程等到子进程终止之后才读取，先后没有差错。'], ['子进程没有存入', '子进程的 `g` 已经等于 1200。']],
            note: '子进程使用内存的副本，变量不能传递数',
        },
        {
            say: '子进程怎样才能把 1200 交给父进程？',
            pick: [['它的退出码', '退出码至多为 255，1200 超过了这一上限。'], ['另一个全局变量', '子进程改变的仍是副本，父进程的内存不受影响。'], ['文件的读写位置']],
            note: '双方的描述符通向同一个读写位置',
        },
        {
            say: '双方的[[描述符|描述符是进程为打开的文件保存的编号，进程凭借它使用文件。]]通向同一个[[读写位置|读写位置是系统保存的一个数，它指明下一次从文件的何处开始读写。]]。子进程怎样使它等于键入的 1200？',
            run: true,
            done: d => once(2, d, f => f.at === f.typed[0]),
            such: given(2, ['g = input()', 'lseek(3, input())']),
            note: '读写位置等于 1200，父进程也能取得它',
            help: '`lseek(3, n);` 使读写位置等于 `n`，其中的 `n` 可以是键入的数。它取代子进程原有的第一行。',
        },
        { say: '父进程输出的仍然是自己的 `g`。怎样使它输出子进程留下的数？', note: '系统保存读写位置，父子进程共用它', help: '`tell(3)` 的结果由系统保存，父进程随时能够取得它。' },
    ],
    [
        { say: '`start(f);` 有时产生线程，有时产生子进程。程序依据读写位置作出判断，执行之后，结论是否正确？', run: true, note: '子进程也改变了读写位置，结论因此有误' },
        {
            say: '哪一项由线程共用，子进程却另有一份？',
            pick: [['读写位置', '子进程改变之后，父进程得到的也是 1200，双方共用它。'], ['描述符'], ['文件', '两个描述符通向同一个文件，系统没有复制它。']],
            note: '子进程另有一份描述符，线程则没有',
        },
        {
            say: '文件关闭之后，描述符便失效。产生的线程如果关闭文件，主程序的描述符是否仍然有效？',
            run: true,
            done: d => once(3, d, f => f.mode === 'thread' && !f.open[0]),
            such: given(3, ['lseek(3, 1200)', 'close(3)']),
            note: '线程关闭文件，主程序也不能再使用它',
            help: '`close(3);` 应当取代 `lseek(3, 1200);`。',
        },
        {
            say: '产生的如果是子进程，主程序的描述符便不受影响。程序怎样依据这一差别作出判断？',
            note: '描述符是否失效，区分了线程与子进程',
            help: '描述符失效之后，`tell(3)` 的结果是 -1；描述符仍然有效时，它的结果是 0。',
        },
    ],
] satisfies GuideStep[][];
