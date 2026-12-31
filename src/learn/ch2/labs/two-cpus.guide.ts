import type { GuideStep } from '../../types.ts';
import { arrowOf, judge, LEVELS, START, unpack } from './two-cpus.sim.ts';

type Drafts = Readonly<Record<string, string>>;
const listed = (level: number, d: Drafts) => judge(level, unpack(d[level] ?? START));

export default [
    [
        {
            say: '圆圈中的数是任务所需的毫秒数。[[处理机|处理机是执行任务的部件，图中每一条横道是一台处理机。]]空闲时，执行「次序」中最靠前的[[就绪|箭头指向一项任务，箭头起点处的任务全部完成之后，它便就绪。]]任务。九项任务何时全部完成？',
            run: true,
            note: '共需 16 ms，D 等到 5 ms 才开始',
        },
        {
            say: 'A 完成之后，B、C、D 同时就绪，处理机却只有两台。由哪一项到 I 的路径用时最长？',
            pick: [['B', 'B、E、H、I 依次执行需要 10 ms，另有一条路径比它更长。'], ['C', 'C、E、H、I 依次执行只需要 8 ms。'], ['D']],
            note: 'D、F、H、I 依次执行，需要 11 ms',
        },
        {
            say: '后续路径越长，任务越不应当等待。怎样安排次序，使九项任务在 14 ms 内完成？',
            note: '后续路径最长的任务应当优先执行',
            help: '初始的次序使 B 和 C 先于 D 执行。D 应当先于其中一项。',
        },
    ],
    [
        { say: '同一个次序先后交给三台和四台处理机。第四台处理机使任务更早完成吗？', run: true, note: '两次都需要 15 ms，G 都从 6 ms 开始' },
        {
            say: 'G 需要 9 ms，它何时开始，决定了总时间。F 在 3 ms 便已完成，哪些任务仍使 G 等待？',
            pick: [['H 和 I', '它们各需要 2 ms，不会使 G 等到 6 ms。'], ['B、C、D、E'], ['A', 'A 在 2 ms 便已完成，它不再占用处理机。']],
            note: 'B、C、D、E 占用处理机，G 只能等待',
        },
        {
            say: '怎样安排次序，使三台处理机在 12 ms 内完成全部任务？',
            run: true,
            done: d => listed(1, d).runs[0].end === LEVELS[1].aim,
            such: { '1': 'FGABCDEHI' },
            note: 'G 从 3 ms 开始，三台只需要 12 ms',
            help: '处理机空闲时，首先执行次序中最靠前的就绪任务。G 应当先于 B、C、D、E。',
        },
        {
            say: '第四台处理机在 0 ms 多执行一项任务。它提前执行哪一项，G 反而会推迟开始？',
            pick: [['F', 'F 提前完成，G 便提前就绪。'], ['H', '没有任务等待 H，它只占用一台处理机 2 ms。'], ['A']],
            note: 'A 提前完成，B、C、D、E 便提前就绪',
        },
        {
            say: '怎样安排次序，使三台处理机仍需要 12 ms，四台处理机却更晚完成？',
            note: '第四台提前执行 A，G 因此推迟开始',
            help: '0 ms 时，就绪的任务是 A、F、H、I，三台处理机只能执行其中三项。G 就绪时，B、C、D、E 应当排在它之前。',
        },
    ],
    [
        { say: '系统依次尝试全部次序，图中只显示最慢的一种。没有新的箭头时，它需要多长时间？', run: true, note: '最慢的次序需要 18 ms，F 等到 6 ms' },
        {
            say: 'F 和 G 依次执行便需要 12 ms，二者都不能等待。新的箭头应当推迟哪一项任务？',
            pick: [['G', 'G 推迟之后，总时间必定超过 12 ms。'], ['A'], ['B', 'C、D、E 仍能占用全部三台处理机，使 F 或 G 等待。']],
            note: 'A 推迟，B、C、D、E 便一同推迟',
        },
        {
            say: 'A 如果等待 F，处理机便不会延误 F 和 G。箭头由 F 通向 A 之后，最慢的次序需要多长时间？',
            run: true,
            done: d => d[2] === 'FA' || judge(2, unpack(''), arrowOf(LEVELS[2], d[2] ?? '')).won,
            such: { '2': 'FA' },
            note: 'A 推迟过久，总时间仍需 13 ms',
            help: '先选中 F，再选中 A，图中便出现由 F 通向 A 的箭头。',
        },
        {
            say: 'A 等待 F，便多用 1 ms。怎样使任何次序都在 12 ms 内完成？',
            note: 'A 只推迟 2 ms，F 和 G 总能及时执行',
            help: 'A 应当等待另一项任务，这项任务的用时比 F 更短。',
        },
    ],
] satisfies GuideStep[][];
