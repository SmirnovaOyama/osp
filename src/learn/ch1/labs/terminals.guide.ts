import type { GuideStep } from '../../types.ts';
import { judge, LEVELS, START, STAY } from './terminals.sim.ts';

type Laid = Readonly<Record<string, string>>;
/** One program goes through all four levels. */
const tried = (level: number, d: Laid, till?: number) => judge(level, d.pick ?? START, till);
const last = (r: ReturnType<typeof judge>) => r.frames[r.frames.length - 1];

const KEEP = 'if (used < 18 && want[cur]) return cur;';
const NEXT = 'return (cur + 1) % n;';
const SEARCH = 'for (int i = 1; i < n; i++)\n  if (want[(cur + i) % n]) return (cur + i) % n;';
const TYPED = 'for (int i = 0; i < n; i++)\n  if (key[i]) return i;';

export default [
    [
        { say: '64 个[[终端|终端是连接主机的键盘和屏幕，供一个用户使用。图中一格是一个终端，CPU 位于蓝色的一格。]]共用一个 CPU，23 号终端的程序陷入[[死循环|死循环是永远重复下去的一段程序，它没有结束的时刻。]]，永远不会结束。执行之后，CPU 停留在何处？', run: true, note: 'CPU 始终停留在 23 号终端' },
        {
            say: '每 1 ms 发生一次[[时钟中断|时钟中断是时钟定时发出的信号。CPU 收到之后，暂停当前的程序，转而执行系统的这段程序。]]，程序随即选定下一个占用 CPU 的终端。23 号终端为什么总是再次占用 CPU？',
            pick: [['时钟无法中断死循环', '时钟每 1 ms 照常中断一次，与程序的内容无关。'], ['其余终端没有工作', '其余 63 个终端都有工作，它们始终等待 CPU。'], ['当前终端仍有工作']],
            note: '有工作的当前终端总是再次占用 CPU',
        },
        {
            say: '更换终端的时机决定了其余用户能否得到响应。CPU 应当在何时更换终端？',
            pick: [['当前终端完成工作时', '23 号终端永远不会完成工作，CPU 便永远不会离开它。'], ['每次时钟中断时'], ['有终端久等时', '没有一个数值能够说明终端已经等待了多久，程序无从判断。']],
            note: 'CPU 更换终端，不必等待程序结束',
        },
        {
            say: '全部终端应当轮流占用 CPU，任何用户都不必等待 23 号终端的程序结束。',
            note: '64 个终端轮流占用 CPU，人人都能得到响应',
            help: '`if (want[cur]) return cur;` 使有工作的当前终端继续占用 CPU，这一规定正是障碍。',
        },
    ],
    [
        { say: '百个终端都有工作，CPU 每次[[切换|切换是 CPU 由一个终端更换到另一个终端的过程，图中以灰色表示。]]都耗费 2 ms。执行之后，[[有效时间|有效时间是 CPU 用于计算的时间，图中写出它占全部时间的百分比。]]占全部时间的多少？', run: true, note: '更换终端耗费了过多的 CPU 时间' },
        {
            say: '更换一次终端必须耗费 2 ms，程序无法缩短这段时间。怎样才能使九成时间用于计算？',
            pick: [['CPU 不再更换终端', '其余 99 个终端便再也得不到响应。'], ['终端每次多执行几毫秒'], ['减少有工作的终端', '百个终端都有用户等待，CPU 不能舍弃其中任何一个。']],
            note: '每次更换之后，终端应当执行较长时间',
        },
        {
            say: '终端每次应当连续执行一个[[时间片|时间片是终端每次连续占用 CPU 的最长时间。时间片用完之后，CPU 便离开这个终端。]]，然后让出 CPU。时间片应当足够长，使有效时间达到 90%。',
            // Whoever never leaves the first terminal has all of the time go into work, and nobody else any of it.
            done: d => last(tried(1, d)).useful >= LEVELS[1].useful! && tried(1, d).frames.some(f => f.cur),
            such: { pick: `if (used < 30) return cur;\n${NEXT}` },
            note: '时间片越长，用于计算的时间越多',
            help: '`used` 小于时间片的长度时，当前终端应当继续占用 CPU。CPU 每次来到一个终端，它都从 0 重新起计。',
        },
        {
            say: '时间片每增加 1 ms，其余 99 个终端都执行得更久，每个用户便多等待 99 ms。最长等待应当不足 2 秒。',
            note: '两项要求共同限定了时间片的长短',
            help: '一个终端再次占用 CPU 之前，其余 99 个终端各执行一个时间片，并且各耗费 2 ms 用于更换。',
        },
    ],
    [
        { say: '百个终端如今只有五个有工作，CPU 的[[轮转|轮转是 CPU 依次经过全部终端、又回到最初一个的过程。]]仍然经过每一个终端。执行之后，CPU 把时间耗费在何处？', run: true, note: '没有工作的终端耗费了大部分时间' },
        {
            say: 'CPU 在没有工作的终端也停留了 18 ms。当前终端没有工作时，CPU 应当立即离开。',
            // It has come past the second busy one before the first has done all of its work.
            done: d => tried(2, d).frames.some(f => f.cur >= 31 && f.waits[7] > 0),
            such: { pick: `${KEEP}\n${NEXT}` },
            note: 'CPU 不再停留，却仍然经过每个空闲的终端',
            help: '`&&` 连接两个条件，二者同时成立，当前终端才继续占用 CPU。第二个条件应当说明它仍有工作。',
        },
        {
            say: '更换终端仍要耗费 2 ms，因此程序应当首先找到有工作的终端，然后更换。它应当从哪一个终端开始检查？',
            pick: [['0 号终端', '编号较小的终端总是最先被选中，编号较大的终端便会久等。'], ['当前终端的下一个'], ['当前终端自身', '它刚刚用完 18 ms，再次占用 CPU 会使其余终端久等。']],
            note: '程序从当前终端的下一个开始检查',
        },
        {
            say: '程序应当逐一检查当前终端之后的终端，一旦找到有工作的终端，便由它占用 CPU。',
            // Until the first of them are done, it never stood where there was nothing to do.
            done: d => {
                const { frames } = tried(2, d);
                return frames.some(f => f.cur === 90) && !frames.some(f => f.t <= 250 && f.past.includes(STAY));
            },
            such: { pick: `${KEEP}\n${SEARCH}\n${NEXT}` },
            note: 'CPU 直接转向有工作的终端',
            help: '`for` 使其中的内容反复执行，`i` 每次加 1，这几步构成一个循环。`(cur + i) % n` 便随 `i` 依次指向各个终端。',
        },
        {
            say: '90 号终端的工作最多，其余终端完成之后，只有它仍有工作。CPU 应当继续执行它的程序。',
            note: '等待时间取决于有工作的终端数',
            help: '`i` 等于终端总数时，`(cur + i) % n` 绕行一周，恰好回到当前终端自身。',
        },
    ],
    [
        { say: '40 号终端的用户不断键入字符，其余 99 个终端都在计算。执行之后，按键等待了多久？', run: true, note: '按键必须等待轮转来到 40 号终端' },
        {
            say: '终端一旦有新字符，程序便应当使它立即占用 CPU，不等当前的时间片用完。',
            // Two keys are enough to see it by, and the whole of it takes long.
            done: d => {
                const f = last(tried(3, d, 400));
                return f.t >= 400 && f.keyWorst <= LEVELS[3].keyLimit!;
            },
            such: { pick: `${TYPED}\n${KEEP}\n${SEARCH.replace('< n', '<= n')}\nreturn -1;` },
            note: '按键立即得到响应',
            help: '程序依次执行各行，首先成立的规定决定结果。`key[i]` 因此应当在时间片的规定之前得到检查。',
        },
        {
            say: '再次执行之后，CPU 只往返于 40 至 53 号终端之间，7 号终端始终得不到响应。原因何在？',
            pick: [['40 号终端执行过久', '它每次只执行 2 ms，绝大部分时间仍归其余终端。'], ['其余终端没有工作', '其余 99 个终端的计算永不结束，它们始终等待 CPU。'], ['轮转从 40 号重新开始']],
            note: '响应按键之后，轮转失去原来的位置',
        },
        {
            say: '`mark` 在两次中断之间保持不变，它可以记录轮转所到的终端。程序应当在何时改变它？',
            pick: [['轮转到下一个终端时'], ['响应按键时', '它随之变为 40，轮转仍从 40 号终端之后重新开始。'], ['每次时钟中断时', '轮转的位置在一个时间片之内移动十余次，许多终端因此被越过。']],
            note: '`mark` 只随轮转改变',
        },
        {
            say: '响应按键之后，轮转应当从记住的终端继续，其余终端因此都能及时得到响应。',
            note: '轮转不受按键影响，从原来的位置继续',
            help: '轮转的起点不应当再是 `cur`。`(mark + i) % n` 从记住的终端起依次检查，被选定的终端应当随即记入 `mark`。',
        },
    ],
] satisfies GuideStep[][];
