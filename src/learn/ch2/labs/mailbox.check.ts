import type { Must } from '../../../../scripts/learn.ts';
import keys from './mailbox.key.ts';
import { act, alike, begin, freed, judge, label, labels, LEVELS, may, moves, pack, sure, trace, unpack, ways, type Labels, type Op, type Turn } from './mailbox.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const ops = (level: number, text: string) => unpack(`0|${text}|---|-`, LEVELS[level]).ops;
    const words = (level: number, text: string, round = 0) => trace(level, ops(level, text), round).map(t => t.word);
    const ends = (turns: readonly Turn[]) => turns[turns.length - 1].left;
    /** What's said of the i-th of the labels that are left. */
    const said = (level: number, text: string, i = 0) => {
        const turns = trace(level, ops(level, text));
        return judge(level, turns, ends(turns)[i]).says;
    };

    /* who may do what */
    const c: Labels = { at: [0, 1, 2], owner: 0 };
    const rights = (what: 'send' | 'take') => [0, 1, 2].map(box => [0, 1, 2, 3].filter(who => may(c, { do: what, who, box })).join(''));
    is('发送的权限', rights('send'), ['0123', '012', '0123']);
    is('接收的权限', rights('take'), ['0', '012', '12']);

    /* waiting, being woken, ending */
    const w0 = begin(LEVELS[1]);
    const take = act(w0, { do: 'take', who: 0, box: 0 }, c);
    const sent = act(take.world, { do: 'send', who: 3, box: 0 }, c);
    is('阻塞与唤醒', [take.word, take.world.wait, sent.word, sent.world.wait, sent.world.mail], ['阻塞', [[0], [], []], '完成，唤醒甲', [[], [], []], [0, 0, 0]]);
    is('投入与取走', [act(w0, { do: 'send', who: 3, box: 2 }, c).world.mail, act(begin(LEVELS[0]), { do: 'take', who: 1, box: 2 }, c).world.mail], [[0, 0, 1], [3, 3, 2]]);
    const ended = act(take.world, { do: 'end', who: 0 }, c);
    is('拥有者终止', [ended.word, ended.world.gone, ended.world.wait[0], act(w0, { do: 'end', who: 3 }, c).word], ['1 号消失', 0, [], '信箱均在']);

    /* the fewest tries, whatever is answered, and what has to come first */
    const least = LEVELS.map((l, i) => [1, 2, 3, 4, 5].find(n => sure(i, begin(l), ways(l), n)));
    is('最少的次数', least, LEVELS.map(l => l.tries));
    const opens = LEVELS.map((l, i) => {
        const w = begin(l);
        return [...new Set(moves(l, w).filter(op => sure(i, trace(i, [op])[0].world, trace(i, [op])[0].left, l.tries - 1)).map(op => `${op.do} ${op.who}`))];
    });
    is('能够成功的第一步', opens, [['take 0', 'take 1', 'take 2', 'send 3'], ['send 3'], ['end 0'], ['take 0']]);

    /* the answers shown to whoever asks, and the way they follow, which has to do in every round */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => {
        const kept = unpack(lay[i] ?? '', LEVELS[i]);
        const turns = trace(i, kept.ops, kept.round);
        const mine = labels(kept);
        return [turns.length, !!mine && judge(i, turns, mine).won];
    }), LEVELS.map(l => [l.tries, true]));
    const way = (level: number, done: readonly Turn[]): string => {
        const n = done.length;
        if (level < 2) return [['t00', 's30', 't01'], ['s30', 't00', 's31']][level][n];
        if (level === 2) return n ? `s3${done[0].world.gone ? 0 : 1}` : 'e0';
        const [mine, other] = done[0]?.word === '阻塞' ? ['e0', 'e3'] : ['e3', 'e0'];
        return n < 2 ? ['t00', mine][n] : done[1].world.gone === undefined ? other : mine === 'e0' ? 's31' : 't01';
    };
    LEVELS.forEach((l, level) => {
        for (let round = 0; round < 8; round++) {
            let text = '';
            let turns: Turn[] = [];
            for (let n = 0; n < l.tries; n++) turns = trace(level, ops(level, (text += ` ${way(level, turns)}`)), round);
            is(`第 ${level + 1} 关解析中的步骤，第 ${round + 1} 轮`, [turns.length, ends(turns).length, !l.free || freed(turns[turns.length - 1].world)], [l.tries, 1, true]);
        }
    });

    /* every run of tries there is: whether it's proof, and how often chance alone would do */
    LEVELS.forEach((l, level) => {
        for (const round of [0, 1, 2, 3]) {
            let luck = 0;
            let longest = 0;
            const walk = (done: readonly Op[], chance: number) => {
                const turns = trace(level, done, round);
                const world = turns.length ? turns[turns.length - 1].world : begin(l);
                if (turns.length !== done.length) return is(`第 ${level + 1} 关的记录`, turns.length, done.length);
                const left = turns.length ? ends(turns) : ways(l);
                if (done.length === l.tries) {
                    const solved = left.length === 1 && (!l.free || freed(world));
                    if (solved) luck += chance / ways(l).length;
                    const won = ways(l).filter(x => {
                        const r = judge(level, turns, x);
                        longest = Math.max(longest, r.says.length);
                        // What is played must be what the labels in it bring about.
                        let w = begin(l);
                        turns.slice(0, r.frames.length - 1).forEach((t, i) => {
                            const a = act(w, t.op, r.shown);
                            if ((a.word !== t.word) !== (r.clash === i)) is(`${pack({ round, ops: done, at: x.at, owner: x.owner })} 的重放`, a.word, t.word);
                            w = a.world;
                        });
                        return r.won;
                    });
                    if (won.length !== +solved || (solved && !alike(won[0], left[0]))) is(`第 ${level + 1} 关的过关条件`, won, left);
                    return;
                }
                const next = moves(l, world);
                for (const op of next) walk([...done, op], chance / next.length);
            };
            walk([], 1);
            must(luck < 0.01, `第 ${level + 1} 关的随机过关率为 ${(luck * 100).toFixed(2)}%`);
            must(longest <= 57, `第 ${level + 1} 关的说明长达 ${longest} 字`);
        }
        must([l.learnt, ...l.hints].every(x => x.length <= 57), `第 ${level + 1} 关的文字过长`);
    });

    /* the ways to fail that a reader is likely to find first */
    is('甲逐一接收', words(0, 't00 t01 t02'), ['完成', '完成', '拒绝']);
    is('甲逐一接收之后', said(0, 't00 t01 t02'), '另一种配置也给出完全相同的答复，读者还不能排除它。符合全部记录的配置共有 2 种。');
    is('第一关的办法使甲阻塞', words(1, 't00'), ['阻塞']);
    is('消失的信箱不再接受操作', [words(2, 'e0 s30'), words(2, 'e0 s31').length], [['1 号消失'], 2]);
    is('不终止任何进程', ends(trace(2, ops(2, 't00 s31'))).length >= 2, true);
    is('首先终止甲', [words(3, 'e0'), ends(trace(3, ops(3, 'e0'))).length], [['信箱均在'], 6]);
    is('没有记录', judge(3, [], ways(LEVELS[3])[0]).says, '读者还没有取得任何记录，12 种配置都有可能。');

    /* labels put on and taken off, and what's kept of them */
    const l = LEVELS[3];
    const none = unpack('', l);
    is('空的存档', [pack(none), labels(none)], ['0||---|-', undefined]);
    is('读回', pack(unpack('2|t01 e3 s20|201|3', l)), '2|t01 e3 s20|201|3');
    is('错误的存档', pack(unpack('x|t9 q e|11z|1', l)), '0||1--|-');
    is('标签互换', [label(unpack('0||012|0', l), 0, 2).at, label(unpack('0||0--|0', l), 1, 0).at, label(unpack('0||0--|0', l), 0, 0).at.length], [[2, 1, 0], [null, 0, null], 3]);
}
