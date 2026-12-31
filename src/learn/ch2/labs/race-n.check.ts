import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import keys from './race-n.key.ts';
import { judge, LEN, LEVELS, segments, settled, shorter, spot, switches, toward, whole, type Way, type Who } from './race-n.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    /** 'A2 B12 …' as a way. */
    const way = (text: string): Way => text.split(' ').map(s => s[0].repeat(Number(s.slice(1)))).join('');
    const run = (level: number, text: string) => judge(LEVELS[level], way(text));
    const last = (level: number, text: string) => {
        const r = run(level, text);
        return [r.frames[r.frames.length - 1].n, r.won];
    };

    /* the answers shown to whoever asks: they can be drawn, and nothing is changed when they are */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => [judge(LEVELS[i], lay[i] ?? '').won, settled(lay[i] ?? '', LEVELS[i].least) === lay[i]]), [[true, true], [true, true], [true, true]]);

    /* what solves each of them, and what comes near */
    is('第一关', ['A2 B15 A13', 'A1 B15 A14', 'B4 A15 B11'].map(w => last(0, w)), [[5, true], [5, true], [5, true]]);
    is('第二关', ['A2 B12 A1 B1 A12 B2', 'A1 B12 A2 B2 A12 B1', 'B2 A12 B1 A1 B12 A2'].map(w => last(1, w)), [[2, true], [2, true], [2, true]]);
    is('第三关', last(2, 'A4 B9 A3 B4 A8 B2'), [4, true]);
    is('第一关的办法进入第二关', last(1, 'A2 B15 A13'), [5, false]);
    is('第二关的办法进入第三关', ['A2 B12 A1 B1 A12 B2', 'A1 B12 A2 B2 A12 B1'].map(w => judge(LEVELS[2], settled(way(w), 3)).won), [false, false]);
    is('只在写回之后切换', run(0, 'A3 B15 A12').says, '系统每次都在程序写回结果之后才切换，没有一次加 1 丢失，N 因此为 10。');
    is('一次覆盖', run(1, 'A2 B15 A13').says, '程序 A 读出 0，后来写回 1，抹去程序 B 的 5 次加 1。此后的 4 次加 1 全部保留，N 因此为 5。');
    is('逐条交替', [last(1, Array(15).fill('A1 B1').join(' ')), run(1, Array(15).fill('A1 B1').join(' ')).says], [[5, false], '程序 B 读出 4，后来写回 5，抹去程序 A 的 1 次加 1。两个程序此后不再加 1，N 因此为 5。']);
    is('程序 B 过早结束', run(1, 'A2 B12 A1 B3 A12').says, '程序 A 读出 0，后来写回 1，抹去程序 B 的 4 次加 1。此后的 5 次加 1 全部保留，N 因此为 6。');
    is('切换过多', run(0, 'A1 B1 A1 B14 A13').says, 'N 的最终值为 5，然而系统切换了 4 次，超过了 2 次的限度。');

    /* the fewest switches for every value N can end with, over all the ways there are */
    const fewest = (least: number) => {
        const best: Record<number, number> = {};
        const seen = new Set<string>();
        type State = [a: number, b: number, n: number, ra: number, rb: number, who: 0 | 1, ran: number];
        let now: State[] = [[0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 1, 0]];
        for (let turns = 0; now.length; turns++) {
            const next: State[] = [];
            while (now.length) {
                const s = now.pop()!;
                const key = s.join();
                if (seen.has(key)) continue;
                seen.add(key);
                const [a, b, n, , , w, ran] = s;
                if (a === LEN && b === LEN) {
                    best[n] ??= turns;
                    continue;
                }
                const at = s[w];
                if (at < LEN) {
                    const o: State = [...s];
                    if (at % 3 === 0) o[3 + w] = n;
                    else if (at % 3 === 1) o[3 + w]++;
                    else [o[2], o[3 + w]] = [o[3 + w], 0];
                    o[w]++;
                    o[6] = Math.min(least, ran + 1);
                    now.push(o);
                }
                if (ran && (ran >= least || at === LEN) && s[1 - w] < LEN) next.push([a, b, n, s[3], s[4], w ? 0 : 1, 0]);
            }
            now = next;
        }
        return best;
    };
    is('逐条切换时各种结果的最少切换次数', fewest(1), { 2: 5, 3: 5, 4: 5, 5: 2, 6: 3, 7: 3, 8: 3, 9: 3, 10: 1 });
    is('每段至少三条时各种结果的最少切换次数', fewest(3), { 4: 5, 5: 2, 6: 3, 7: 3, 8: 3, 9: 3, 10: 1 });

    /* a machine that knows nothing but N and R, against what the frames say */
    const r = rand(11);
    const pick = (n: number) => Math.floor(r() * n);
    const plain = (w: Way) => {
        let n = 0;
        const reg = { A: 0, B: 0 };
        const at = { A: 0, B: 0 };
        let split = false;
        let before = '';
        for (const c of w as Iterable<Who>) {
            if (before && before !== c && (at.A % 3 || at.B % 3)) split = true;
            const step = at[c]++ % 3;
            if (step === 0) reg[c] = n;
            else if (step === 1) reg[c]++;
            else n = reg[c];
            before = c;
        }
        return { n, split };
    };
    /** By directions and lengths, and by places on the square. */
    const wins = LEVELS.map(() => [0, 0]);
    const SPINS = 30000;
    let words = 0;
    LEVELS.forEach((l, level) => {
        for (let i = 0; i < SPINS; i++) {
            // Pressed anywhere, again and again, until it leads to the end.
            let w = '';
            for (let t = 0; t < 60 && !whole(w); t++) w = i % 2 ? toward(w, pick(LEN + 1), pick(LEN + 1), l.least) : settled(w + (r() < 0.5 ? 'A' : 'B').repeat(1 + pick(LEN)), l.least);
            if (!whole(w)) continue;
            const run = judge(l, w);
            if (run.won) wins[level][i % 2]++;
            words = Math.max(words, run.says.length);
            if (i % 10) continue;
            const { n, split } = plain(w);
            const at = { A: 0, B: 0 };
            run.frames.forEach((f, k) => {
                if (k) at[w[k - 1] as Who]++;
                const done = Math.floor(at.A / 3) + Math.floor(at.B / 3);
                if (f.n + f.lost.A.length + f.lost.B.length !== done) is(`${w} 第 ${k} 条之后的丢失次数`, f, done);
            });
            if (run.frames[2 * LEN].n !== n) is(`${w} 的结果`, run.frames[2 * LEN].n, n);
            if ((n === 10) === split) is(`${w} 的切换位置`, n, split);
            if (segments(w).some((s, k, all) => s.n < l.least && spot(all.slice(0, k + 1).map(x => x.who.repeat(x.n)).join(''))[s.who] < LEN)) is(`${w} 的最短一段`, segments(w), l.least);
        }
    });
    const luck = wins.map(w => w.map(n => (2 * n) / SPINS));
    must(Math.max(...luck[0]) < 0.4 && Math.max(...luck[1], ...luck[2]) < 0.01, `随意选择执行次序，过关率过高：${JSON.stringify(luck)}`);
    must(words <= 57 && LEVELS.every(l => [l.learnt, ...l.hints].every(t => t.length <= 57)), `说明过长：${words}，${LEVELS.map(l => l.learnt.length)}`);

    /* drawing it */
    is('向右与向下', [toward('', 4, 1, 1), toward('AAAA', 5, 9, 1)], ['AAAA', 'AAAABBBBBBBBB']);
    is('回到途中', [toward('AAAABBBB', 4, 2, 1), toward('AAAABBBB', 2, 0, 1), toward('AAAABBBB', 0, 0, 1)], ['AAAABB', 'AA', '']);
    is('改道', [toward('AAAABBBB', 2, 6, 1), toward('AAAABBBB', 9, 2, 1)], ['AABBBBBB', 'AAAABBAAAAA']);
    is('时钟尚未到时', [toward('', 1, 0, 3), toward('AAA', 3, 1, 3), toward('AAAA', 4, 0, 3), shorter('AAAABBB', 3)], ['AAA', 'AAABBB', 'AAAA', 'AAAA']);
    is('一方结束之后', settled('A'.repeat(15) + 'B', 1), 'A'.repeat(15) + 'B'.repeat(15));
    is('去掉最后一段', [shorter(settled('A'.repeat(15), 1), 1), shorter('A', 1), switches('')], ['A'.repeat(14), '', 0]);
}
