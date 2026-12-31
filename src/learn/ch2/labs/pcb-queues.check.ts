import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import keys from './pcb-queues.key.ts';
import { chain, copied, follow, LEVELS, lost, pack, reached, unpack, type Cell, type Level, type Memory, type Move } from './pcb-queues.sim.ts';

const cells = (l: Level): Cell[] => Object.keys(l.start).map(k => (Number(k) ? Number(k) : (k as Cell)));
const every = (l: Level, m: Memory): Move[] => cells(l).flatMap(from => cells(l).filter(to => m[to] !== m[from]).map(to => ({ from, to })));

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const play = (level: number, text: string) => {
        const r = follow(LEVELS[level], unpack(text));
        is(`第 ${level + 1} 关「${text}」的步数`, r.moves.length, unpack(text).length);
        const f = r.frames[r.frames.length - 1];
        return { won: r.won, over: r.over, lost: f.lost.join(), says: f.says ?? '', m: f.m };
    };

    /* the answers shown to whoever asks: each of them in the fewest copies */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => [play(i, lay[i] ?? '').won, unpack(lay[i] ?? '').length]), LEVELS.map(l => [true, l.least]));

    /* the ways through */
    is('第一关', play(0, 'T<B B<2 2<R R<T').won, true);
    is('第二关', ['4<B B<T', '4<B B<9'].map(x => play(1, x).won), [true, true]);
    is('第三关', play(2, '8<X X<R R<1 1<5').won, true);
    is('第四关借用三个空的链接字', ['3<B B<2 2<4 4<3 3<5', '5<B B<2 2<4 4<5 5<3', '8<B B<2 2<4 4<8 8<3'].map(x => play(3, x).won), [true, true, true]);

    /* the ways that fail, each with its own end */
    is('先改写「阻塞」', [play(0, 'B<2').lost, play(3, 'B<2').lost], ['2', '2']);
    is('先改写 PCB 2 的链接字', [play(0, '2<R').lost, play(3, '2<4').lost], ['3', '3']);
    is('先改写「就绪」', play(0, 'R<B').lost, '1,4,8');
    is('先改写 PCB 4 的链接字', play(3, '4<B').lost, '8');
    is('先清空「阻塞」', play(1, 'B<T').lost, '2,3,6,7,8,9');
    is('第二关先保存旧值', ['T<B 4<T', 'T<B B<9'].map(x => play(1, x).says), ['指针已经改写两次。就绪队列有 8 个 PCB，阻塞队列仍有 6 个。', '指针已经改写两次。就绪队列只有 2 个 PCB，其余的 PCB 只能由「暂存」找到。']);
    is('第二关形成环路', play(1, '4<B 9<2').says, '指针已经改写两次。「就绪」的链由 PCB 9 回到 PCB 3，形成环路。');
    is('先改写「执行」', play(2, 'X<R').lost, '5');
    is('先改写「就绪」，再改写「执行」', play(2, '8<X R<1').lost, '1');
    is('没有恢复借用的链接字', ['3<B B<2 2<4 4<3', '8<B B<2 2<4 4<8'].map(x => { const { m } = play(3, x); return [chain(m, 'B').list, chain(m, 'R').list, chain(m, 'R').back]; }), [[[3, 2, 8], [1, 4, 2, 8], undefined], [[3], [1, 4, 2, 8], 2]]);
    is('环路的说明', play(3, '8<B B<2 2<4 4<8').says.includes('回到 PCB 2'), true);
    is('相同的值不算改写', follow(LEVELS[0], unpack('T<8')).moves.length, 0);
    is('保存的步骤', pack(unpack('T<B B<2 坏 2<R')), 'T<B B<2 2<R');

    /* every state that can be come to: the fewest copies, how many ways there are, and what is said */
    const found = LEVELS.map(l => {
        const key = (m: Memory) => cells(l).map(c => m[c]).join();
        let now = new Map([[key(l.start), { m: l.start, ways: [''] }]]);
        for (let n = 1; ; n++) {
            const next: typeof now = new Map();
            const won: string[] = [];
            for (const { m, ways } of now.values())
                for (const x of every(l, m)) {
                    const to = copied(m, x);
                    if (lost(to).length) continue;
                    const all = ways.map(w => `${w} ${pack([x])}`.trim());
                    if (reached(l, to)) won.push(...all);
                    const k = key(to);
                    const had = next.get(k);
                    if (had) had.ways.push(...all);
                    else next.set(k, { m: to, ways: all });
                }
            if (won.length) return { n, won };
            now = next;
            if (n > 5) return { n: 0, won: [] };
        }
    });
    is('最少的步数', found.map(f => f.n), LEVELS.map(l => l.least));
    is('最短的解法', found.map(f => f.won.sort()), [
        ['T<2 2<R R<B B<T', 'T<B B<2 2<R R<T', 'T<R R<B B<2 2<T'],
        ['4<B B<9', '4<B B<T'],
        ['8<X X<R R<1 1<3', '8<X X<R R<1 1<5'],
        // Any null link will do to borrow, and any of the three that move can be the first; but 8 can't keep what leads to itself.
        [...['3', '5', '8'].flatMap(b => ['B 2 4', '2 4 B', '4 B 2'].filter(c => !(b === '8' && c[0] === '4') && !(b === '3' && c[0] === '2')).flatMap(c => ['3', '5', '8'].filter(z => z !== b).map(z => ((x: string[]) => `${b}<${x[0]} ${x[0]}<${x[1]} ${x[1]}<${x[2]} ${x[2]}<${b} ${b}<${z}`)(c.split(' ')))))].sort(),
    ]);

    /* by chance: copies made at random until one is the end, or a dozen have been made */
    const r = rand(5);
    const long = new Set<string>();
    const luck = LEVELS.map(l => {
        let won = 0;
        const [tries, most] = [4000, 12];
        for (let t = 0; t < tries; t++) {
            const moves: Move[] = [];
            let run = follow(l, moves);
            while (!run.over && moves.length < most) {
                const all = every(l, run.frames[moves.length].m);
                moves.push(all[Math.floor(r() * all.length)]);
                run = follow(l, moves);
            }
            for (const f of run.frames) if ((f.says ?? '').length > 57) long.add(f.says!);
            if (run.won) won++;
        }
        return (won / tries) * 100;
    });
    is('过长的说明', [...long].slice(0, 3), []);
    is('随机操作', luck.map(x => x < 1), [true, true, true, true]);
    for (const l of LEVELS) must([l.learnt, ...l.hints].every(x => x.length <= 57), `说明过长：${l.learnt}`);
}
