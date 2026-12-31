import type { GuideStep } from '../../types.ts';
import { arrive } from './deadline.key.ts';
import { DRAW, HEAT, judge, LEVELS, START, STOP, TASKS, unpack } from './deadline.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** What comes of the arrivals in a level, which is found as the one before it was left. */
const made = (level: number, d: Drafts) => {
    const at = unpack([3, 2, 1, 0].flatMap(n => (n <= level && d[n]) || [])[0] ?? START);
    const r = judge(LEVELS[level], at);
    return { ...r, at, took: r.done.map((t, i) => t - at[i]) };
};
const stopLate = (level: number) => (d: Drafts) => made(level, d).took[STOP] > TASKS[STOP].limit;

export default [
    [
        {
            say: '三个任务由同一个 [[CPU|CPU 是执行任务的部件，每一时刻只执行一个任务。]] 执行，[[截止时间|截止时间是任务最迟应当完成的时刻。图中各行的竖线标出它的位置。]]各不相同。运行之后，急停从到达至完成历时多久？',
            run: true,
            note: 'CPU 空闲时，任务一到达便得到执行',
        },
        {
            say: '系统采用「先来先服务」，依照到达的先后执行任务。哪些任务会使[[急停|急停是使机器紧急停止的任务，它最不容许延误。]]等待？',
            pick: [['更早到达的任务'], ['更晚到达的任务', '更晚到达的任务排在急停之后，不会使它等待。'], ['需时更长的任务', '先来先服务只比较到达的先后，不比较任务需要多少时间。']],
            note: '急停只等待比它更早到达的任务',
        },
        {
            say: '急停应当在 20 [[ms|ms 即毫秒，1000 ms 等于 1 秒。]] 之内完成，否则便是误时。怎样改变各任务的到达时刻，才能使急停误时？',
            run: true,
            done: stopLate(0),
            such: arrive(0, 5, 0, 60),
            note: '急停等待其他任务，因此误时',
            help: '测温需要 20 ms，画面需要 30 ms。急停如果在其中一个任务刚刚开始时到达，便须等待它完成。',
        },
        {
            say: '急停只等待一个任务，历时仍不足 50 ms。怎样使急停等待得更久？',
            note: '急停等待全部工作，历时 50 ms 以上',
            help: '急停到达时，测温与画面都应当已经到达，两者的工作应当几乎全部尚未完成。',
        },
    ],
    [
        {
            say: '急停与测温属于[[硬实时任务|硬实时任务一旦误时，便可能造成事故。软实时任务偶尔误时，影响不大。]]一类，系统因此优先执行它们。沿用上一关的到达时刻，结果如何？',
            run: true,
            note: 'CPU 空闲时，系统首先选择硬实时任务',
        },
        {
            say: '在不可[[抢占|抢占是指系统中断正在执行的任务，把 CPU 转交给另一个任务。]]的规则之下，急停在画面执行期间到达。结果如何？',
            pick: [['系统中断画面', '规则不允许抢占，急停虽然优先，也不能中断画面。'], ['两者交替执行', '任务一旦开始便执行到底，CPU 不会在中途转向另一个任务。'], ['画面继续执行']],
            note: '画面一旦开始执行，急停便只能等待',
        },
        {
            say: '画面的优先级最低。怎样使两个硬实时任务都等待画面？',
            run: true,
            done: d => {
                const { at, spans } = made(1, d);
                const draw = spans.find(s => s.i === DRAW)!;
                return [STOP, HEAT].every(i => at[i] > draw.from && at[i] < draw.to);
            },
            such: arrive(1, 5, 15, 0),
            note: '画面单独到达，系统只能选择它',
            help: '系统只在已经到达的任务中作出选择，不预知稍后有哪些任务到达。',
        },
        {
            say: '测温的时限为 45 ms，它如果只等待画面，仍能按时完成。怎样使急停与测温都误时？',
            note: '画面占用 CPU，两个硬实时任务都误时',
            help: '测温还应当等待急停。两者同时等待时，系统先执行更早到达的任务；两者同时到达，则先执行排列在上面的急停。',
        },
    ],
    [
        { say: '硬实时任务如今可以抢占画面。沿用上一关的到达时刻，急停是否仍然误时？', run: true, note: '急停能够中断画面，不再为它等待' },
        {
            say: '哪一个任务仍然能够使急停等待？',
            pick: [['画面', '画面是软实时任务，急停一到达，系统便中断画面。'], ['测温'], ['没有任何任务', '急停与测温同为硬实时任务，两者不能相互抢占。']],
            note: '急停不能抢占测温，只能等待它完成',
        },
        {
            say: '急停需要 10 ms，时限为 20 ms。怎样使它因等待测温而误时？',
            run: true,
            done: stopLate(2),
            such: arrive(2, 5, 0, 60),
            note: '急停等待测温 15 ms，因此误时',
            help: '测温刚刚开始执行时，急停到达，等待的时间最长。',
        },
        {
            say: '画面需要 30 ms，时限为 50 ms。怎样使画面与急停都误时？',
            note: '画面先后等待测温与急停，因此误时',
            help: '画面等待超过 20 ms 才会误时。单独等待测温或者急停，都不足以使它误时。',
        },
    ],
    [
        { say: '系统如今比较截止时间，即到达时刻加上时限，最早者优先。沿用上一关的到达时刻，急停是否仍然误时？', run: true, note: '急停的截止时间最早，系统立即执行它' },
        {
            say: '画面如果在 0 ms 到达，截止时间便是 50 ms。急停在何时到达，它的截止时间才晚于画面？',
            pick: [['10 ms', '急停的截止时间为 30 ms，仍然早于画面的 50 ms。'], ['35 ms'], ['25 ms', '急停的截止时间为 45 ms，仍然早于画面的 50 ms。']],
            note: '急停到达较晚，画面便比它更紧迫',
        },
        {
            say: '画面单独执行，到 30 ms 便已完成，急停不必等待。怎样使急停到达之后仍须等待？',
            run: true,
            done: d => made(3, d).took[STOP] > TASKS[STOP].need,
            such: arrive(3, 40, 0, 0),
            note: '测温与画面积压在一起，急停只能等待',
            help: '测温与画面合计需要 50 ms。两者如果几乎同时到达，其中一个便须等待另一个完成。',
        },
        {
            say: '急停等待超过 10 ms 才会误时。怎样使急停误时，而画面仍然按时完成？',
            note: '画面按时完成，更紧要的急停却误时',
            help: '急停的截止时间只须不早于正在执行的任务。在此前提之下，急停到达越早，等待的时间越长。',
        },
    ],
] satisfies GuideStep[][];
