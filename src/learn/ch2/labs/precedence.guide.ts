import type { GuideStep } from '../../types.ts';
import { judge, path, renamed, unspell } from './precedence.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const arrows = (level: number, d: Drafts) => unspell(level, d[`arrows-${level}`] ?? '');
const names = (level: number, d: Drafts) => renamed(level, d[`names-${level}`] ?? '');
const tried = (level: number, d: Drafts) => judge(level, arrows(level, d), d[`names-${level}`]);
/** Whether each of these has to wait for the other: 'S1>S3 S2>S3'. */
const waits = (level: number, d: Drafts, pairs: string) => pairs.split(' ').every(x => path(arrows(level, d), x.slice(0, 2), x.slice(3)));

/** From whoever writes a value to whoever reads it. */
const DATA = 'S1>S2 S3>S4 S4>S5 S2>S6 S5>S6';

export default [
    [
        {
            say: '[[前趋图|前趋图以箭头表示先后。箭头起点处的语句完成之后，终点处的语句才能开始。]]中尚无箭头，四条[[语句|语句是程序中的一行。`a = x + 2` 读出 x 中的数，加 2 之后写入 a。]]便可以按任何次序执行。执行之后，能否得到 d？',
            run: true,
            note: 'S3 先于 S1 执行，此时 a 没有值',
        },
        {
            say: 'S3 读取[[变量|变量存放一个数，写入新的数之后，旧的数便不复存在。]] a 和 b。它应当等待哪些语句完成？',
            pick: [['只等待 S1', 'S2 写入 b。S2 若未完成，S3 便读不到 b。'], ['S1 和 S2'], ['S4', 'S4 读取 S3 写入的 c，因此 S4 应当等待 S3。']],
            note: '写入变量的语句先于读取它的语句',
        },
        {
            say: '箭头由先执行的语句通向等待它的语句。怎样使 S3 总在 S1 和 S2 之后执行？',
            run: true,
            done: d => waits(0, d, 'S1>S3 S2>S3'),
            such: { 'arrows-0': 'S1>S3 S2>S3' },
            note: 'c 总能算出，S4 却可能先于 S3 执行',
            help: '先选中 S1，再选中 S3，图中便出现由 S1 通向 S3 的箭头。同样的操作使箭头消失。',
        },
        {
            say: 'S4 读取 c 和 b，图中却只能再增加一支箭头。怎样使 d 总等于 15？',
            note: 'S2 先于 S3，S3 先于 S4，先后得以传递',
            help: 'S4 开始时，S2 和 S3 都必须已经完成。S3 完成时，S2 是否已经完成？',
        },
    ],
    [
        {
            say: '程序自上而下书写，S2 使用 S1 写入的 t，S4 使用 S3 写入的 t。五支箭头使各条语句等待所需的数，x 是否总等于 21？',
            run: true,
            done: d => waits(1, d, DATA),
            such: { 'arrows-1': DATA },
            note: 'S3 先于 S2 改写 t，x 等于 27',
            help: 'S2 等待 S1，S4 等待 S3，S5 等待 S4。S6 读取 a 和 c，它等待 S2 和 S5。',
        },
        {
            say: 'S1、S2 一组和 S3、S4 一组都使用 t，t 却只能存放一个数。两组应当怎样使用它？',
            pick: [['同时使用', '后写入的数覆盖先写入的数，S2 或 S4 便读到错误的数。'], ['S1、S3 先后写入', '两次写入相接，t 只保留后一个数，前一组便失去自己的数。'], ['一组用完，另一组再用']],
            note: '一组用完 t，另一组才能写入它',
        },
        {
            say: 'S1、S2 如果首先使用 t，S3 便应当等待 S2。增加这支箭头之后，x 是否总等于 21，执行需要几步？',
            run: true,
            done: d => {
                const r = tried(1, d);
                return r.orders > 0 && r.right === r.orders;
            },
            such: { 'arrows-1': `${DATA} S2>S3` },
            note: 'x 总等于 21，执行却需要六步',
        },
        {
            say: 'S5 不使用 t，它可以与另一条语句在同一步执行。怎样使六条语句只需要五步？',
            note: 'S3、S4 首先使用 t，S5 便与 S1 同时执行',
            help: 'S5 只等待 S4。S4 完成得越早，S5 便越早开始。',
        },
    ],
    [
        {
            say: '上一关使用六支箭头，执行需要五步。哪一支箭头并不传递数据？',
            pick: [['S3→S4', 'S4 读取 S3 写入的 t，它必须等待。'], ['S5→S6', 'S6 读取 S5 写入的 c，它必须等待。'], ['S4→S1']],
            note: 'S1 等待 S4，只因为二者共用 t',
        },
        {
            say: '两组如果各用一个变量，便不必互相等待。怎样使 S3 写入的数不经过 t 而到达 S4？',
            done: d => {
                const [s1, s2, s3, s4] = names(2, d);
                return s1.to !== s3.to && s2.l === s1.to && s4.l === s3.to;
            },
            such: { 'names-2': 'S3.0=u S4.1=u' },
            note: '两组各用一个变量，互不覆盖',
            help: '方框中的 t 可以逐处改名为 u。S3 写入哪一个变量，S4 便应当读取哪一个变量。',
        },
        {
            say: '两组已经互不妨碍。怎样使六条语句只需要四步？',
            note: '不必要的箭头消失，两组同时执行',
            help: '每一支箭头都应当传递一个数。没有传递数据的箭头只会延误执行。',
        },
    ],
    [
        {
            say: '程序只能使用 x 和 y，S1 的结果也必须存入其中之一。S1 读出 x 之后，x 的初值是否仍有用处？',
            pick: [['仍有用处', '其余语句都不读取 x 的初值，S6 只把结果写入 x。'], ['不再有用处']],
            note: 'S1 读出 x 之后，程序便可以改写 x',
        },
        {
            say: '怎样使 S1 把结果写回 x，再由 S2 从 x 中读出？',
            done: d => {
                const [s1, s2] = names(3, d);
                return s1.to === 'x' && s2.l === 'x';
            },
            such: { 'names-3': 'S1.0=x S2.1=x' },
            note: '同一个 x 先后存放两个数，t 不再必需',
            help: '方框中的名称可以逐处改变，t 之后依次是 x 和 y。',
        },
        {
            say: 'S3 如果也把结果写入 x，S1、S2 会怎样？',
            pick: [['不受影响', 'x 只能存放一个数，S3 写入的数会覆盖 S1 写入的数。'], ['读到错误的数']],
            note: '两组同时执行，不能共用一个变量',
        },
        {
            say: '其余的中间结果怎样存入 x 和 y，六条语句才仍然只需要四步？',
            note: '旧值不再使用，变量便可以重用',
            help: '每条语句都可以把结果写回它所读取的变量。S6 最后读取的也只有 x 和 y。',
        },
    ],
] satisfies GuideStep[][];
