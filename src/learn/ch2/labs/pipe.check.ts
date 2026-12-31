import type { Must } from '../../../../scripts/learn.ts';
import keys from './pipe.key.ts';
import { allHeld, everybody, follow, judge, letters, LEVELS, LONGEST, MOST, recut, ROOM, run, spell, TEXT, unspell, wireOf, type Hold, type Link, type Who } from './pipe.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const links = (s: string): Link[] => s.split(' ').filter(Boolean).map(x => ({ from: x.split('>')[0], to: x.split('>')[1] }));
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const first = (can: readonly Who[]) => can[0];
    const any = (can: readonly Who[]) => can[Math.floor(next() * can.length)];

    /* joined by the reader */
    const chain = 'a.out>p1.w p1.r>b.in b.out>p2.w p2.r>c.in c.out>screen.in';
    is('五根线', follow(links(chain)).won, true);
    is('两条管道可以互换', follow(links('a.out>p2.w p2.r>b.in b.out>p1.w p1.r>c.in c.out>screen.in')).won, true);
    for (const [what, wires, words] of [
        ['没有接线', '', '没有连接任何对象'],
        ['进程直接相连', 'a.out>b.in', '各有独立的内存'],
        ['管道没有读者', 'a.out>p1.w', '一直留在管道一'],
        ['管道直接连接屏幕', 'a.out>p1.w p1.r>screen.in', '不能自行传送'],
        ['A 直接连接屏幕', 'a.out>screen.in', '没有经过 B 和 C'],
        ['漏掉 C', 'a.out>p1.w p1.r>b.in b.out>screen.in', '没有经过 C'],
    ] as const) {
        const r = follow(links(wires));
        is(what, [r.won, r.says.includes(words), r.says.length <= 57], [false, true, true]);
    }
    const outs = ['a.out', 'b.out', 'c.out', 'p1.r', 'p2.r'];
    const ins = ['b.in', 'c.in', 'p1.w', 'p2.w', 'screen.in'];
    let [all, good] = [0, 0];
    const deal = (i: number, left: readonly string[], sofar: Link[]) => {
        if (i === outs.length) {
            all++;
            if (follow(sofar).won) good++;
            return;
        }
        deal(i + 1, left, sofar);
        for (const to of left) deal(i + 1, left.filter(x => x !== to), [...sofar, { from: outs[i], to }]);
    };
    deal(0, ins, []);
    is('第一关的全部接法', [all, good], [1546, 4]);

    /* every way to cut the sixteen wires */
    const holds = allHeld();
    const WRITERS = 's.w1 s.w2 b.w1 c.w1 c.w2';
    const READERS = 's.r1 s.r2 a.r1 a.r2 b.r2';
    const whole = { text: TEXT };
    const early = { text: '', endless: true, takes: 2 };
    const fewest = (back: boolean, ok: (cut: Hold[]) => boolean) => {
        const list = allHeld(back);
        let best: Hold[][] = [];
        for (let m = 0; m < 1 << list.length; m++) {
            const cut = list.filter((_, i) => (m >> i) & 1);
            if (best.length && cut.length > best[0].length) continue;
            if (!ok(cut)) continue;
            best = best.length && best[0].length === cut.length ? [...best, cut] : [cut];
        }
        return best.map(spell);
    };
    const both = spell(unspell(`${WRITERS} ${READERS}`));
    is('第二关的唯一解', fewest(false, cut => run(cut, whole, first, true).ok), [spell(unspell(WRITERS))]);
    is('第三关的唯一解', fewest(false, cut => run(cut, early, first, true).ok && run(cut, whole, first, true).ok), [both]);
    const RING = 's.w1 s.w2 a.w2 b.w1';
    is('第四关的唯一解', fewest(true, cut => run(cut, { text: letters(MOST), back: true }, first, true).ok), [spell(unspell(RING, true))]);
    is('剪断的上限', [WRITERS, both, RING].map(x => x.split(' ').length), LEVELS.slice(1).map(l => l.cuts));

    /* the levels, and what each mistake comes to */
    const say = (level: number, cut: string, words: string, size = 8) => {
        const r = judge(level, unspell(cut, level === 3), size);
        is(`第 ${level + 1} 关剪断「${cut}」`, [r.won, r.says.includes(words)], [false, true]);
    };
    is('第二关', judge(1, unspell(WRITERS), 8).won, true);
    say(1, '', 'A 已经终止，管道一也已读空，B 却仍在等待数据');
    say(1, 'b.w1 c.w1', 'A 已经终止，管道一也已读空，B 却仍在等待数据');
    say(1, 's.w1 b.w1 c.w1', 'B 已经终止，管道二也已读空，C 却仍在等待数据');
    say(1, `${WRITERS} a.w2`, '剪断了 6 根线');
    say(1, 'c.r2', 'C 不再持有管道二的读端');
    say(1, 'a.w1', 'A 不再持有管道一的写端');
    is('第三关', judge(2, unspell(both), 8).won, true);
    say(2, WRITERS, 'C 已经终止，管道二也已写满，B 却仍在等待空间');
    say(2, `${WRITERS} s.r2 a.r2`, 'C 已经终止，管道二也已写满，B 却仍在等待空间');
    say(2, `${WRITERS} s.r2 a.r2 b.r2`, 'B 已经终止，管道一也已写满，A 却仍在等待空间');
    say(2, READERS, 'B 却仍在等待数据');
    say(2, `${both} a.w2 c.r1`, '剪断了 12 根线');
    is('第四关', judge(3, unspell(RING, true), MOST).won, true);
    say(3, RING, '更长的数据', MOST - 1);
    say(3, '', 'A 已经写完数据，管道一也已读空，B 却仍在等待数据');
    say(3, RING, 'A 仍有数据没有写入', MOST + 1);
    say(3, RING, 'A 仍有数据没有写入', LONGEST);
    say(3, 's.w1 s.w2 b.w1', 'B 已经终止，管道二也已读空，A 却仍在等待数据');
    const signals = judge(2, unspell(both), 8).frames.at(-1)!.states;
    is('第三关中的信号', signals, { s: 'end', a: 'signal', b: 'signal', c: 'end' });

    /* the answers shown to whoever asks, read as the lab reads what it keeps; no more is cut than has to be */
    is(
        '答案',
        keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => {
            if (!i) return [follow(JSON.parse(lay.join ?? '[]')).won, 0];
            const cut = unspell(lay[`cut${i}`] ?? '', i === 3);
            return [judge(i, cut, Number(lay.size ?? ROOM)).won, cut.length];
        }),
        LEVELS.map(l => [true, l.cuts]),
    );

    /* whoever goes on first, it comes to the same */
    for (let t = 0; t < 1500; t++) {
        const back = t % 3 === 2;
        const c = back ? { text: letters(1 + Math.floor(next() * LONGEST)), back } : t % 3 ? early : whole;
        const base = t % 2 ? unspell(back ? RING : both, back) : [];
        const cut = allHeld(back).filter(h => base.includes(h) !== next() < 0.08);
        const [x, y] = [run(cut, c), run(cut, c, any)];
        is(`次序不影响结果（${spell(cut)}）`, y.ok, x.ok);
        for (const f of y.frames) if (f.pipes.some(p => p.length > 8)) must(false, '管道存有的字节超过了容量');
        const last = y.frames.at(-1)!;
        const idle = everybody(back).filter(w => w !== 's').some(w => ['data', 'space', 'run'].includes(last.states[w]!));
        if (y.ok && idle) must(false, '成功之后仍有进程没有终止');
    }

    /* at random, and what's said */
    const sizes = [0, 5, 10, 4];
    for (const level of [1, 2, 3]) {
        const list = level === 3 ? allHeld(true) : holds;
        let won = 0;
        for (let t = 0; t < 3000; t++) {
            const pool = [...list];
            const cut = Array.from({ length: sizes[level] }, () => pool.splice(Math.floor(next() * pool.length), 1)[0]);
            const r = judge(level, cut, 1 + Math.floor(next() * LONGEST));
            if (r.won) won++;
            if (r.says.length > 57 || !r.says || r.frames.length > 200) must(false, `第 ${level + 1} 关的说明或者步数不合规定：${r.says}（${r.says.length} 字，${r.frames.length} 步）`);
        }
        must(won < 30, `第 ${level + 1} 关随机剪断 3000 次，成功 ${won} 次`);
    }
    is('说明的长度', LEVELS.every(l => l.learnt.length <= 57 && l.hints.every(h => h.length <= 57)), true);

    /* the board */
    is('剪断一根线', recut(['s.w1'], ['a.w1', 'b.w1'], [wireOf('a.w1')]), ['s.w1', 'b.w1']);
    is('重新接上一根线', recut(['s.w1'], ['a.w1'], [wireOf('a.w1'), wireOf('s.w1')]), []);
    is('接错的线不起作用', recut(['s.w1'], ['a.w1'], [{ from: 'a.w1', to: 'p2.w' }]), ['s.w1']);
    is('管道不能直接连接管道', recut(['s.w1'], ['a.w1'], [wireOf('a.w1'), { from: 'p1.r', to: 'p2.w' }]), ['s.w1']);
    is('保存的线', unspell(spell(unspell(both))), unspell(both));
}
