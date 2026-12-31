import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import keys from './precedence.key.ts';
import { LEVELS, WANT, choices, judge, path, rename, renamed, shared, spell, unspell, type Arrow } from './precedence.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const run = (level: number, arrows: string, names = '') => judge(level, unspell(level, arrows), names);
    /** How it ends: how many steps, or who finds what it shouldn't in which variable. */
    const end = (level: number, arrows: string, names = '') => {
        const r = run(level, arrows, names);
        return r.won ? 'won' : r.slip ? `${r.slip.id} ${r.slip.name}` : `${r.steps.length} ${r.blame.map(a => `${a.from}>${a.to}`).join(' ')}`;
    };
    is('结果', WANT, [15, 21, 21, 21]);

    /* the answers shown to whoever asks */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => end(i, lay[`arrows-${i}`] ?? '', lay[`names-${i}`])), ['won', 'won', 'won', 'won']);

    const [V, DATA] = ['S1>S3 S2>S3 S3>S4', 'S1>S2 S3>S4 S4>S5 S2>S6 S5>S6'];
    const [CHAIN, TURNED] = ['S1>S2 S2>S3 S3>S4 S4>S5 S5>S6', `${DATA} S4>S1`];
    const U = 'S3.0=u S4.1=u';
    const [X, Y] = ['S1.0=x S2.1=x S2.0=x S6.1=x', 'S3.0=y S4.1=y S4.0=y S5.1=y S5.0=y S6.2=y'];
    is('四条语句', [V, `${V} S2>S4`, 'S1>S2 S2>S3 S3>S4', 'S1>S3 S3>S4 S2>S4', 'S1>S2 S2>S1'].map(a => end(0, a)), ['won', '3 S2>S4', '4 S1>S2', 'S3 b', '2 S1>S2 S2>S1']);
    is('共用 t', ['', DATA, CHAIN, `${DATA} S2>S3`, TURNED].map(a => end(1, a)), ['S2 t', 'S2 t', '6 S2>S3', '6 S2>S3', 'won']);
    is('增加 u', [end(2, TURNED), end(2, TURNED, U), end(2, DATA), end(2, DATA, U), end(2, DATA, 'S1.0=u S2.1=u'), end(2, `${DATA} S2>S3`, 'S3.0=u')], ['5 S4>S1', '5 S4>S1', 'S2 t', 'won', 'won', 'S4 t']);
    is('两个变量', [end(3, DATA), end(3, DATA, X), end(3, DATA, Y), end(3, DATA, 'S1.0=y S2.1=y'), end(3, DATA, `${X} ${Y}`), end(3, DATA, U)], ['S2 t', '4 ', '4 ', 'S3 y', 'won', 'S2 t']);
    is('数据的传递不足以保证结果', [run(1, DATA).says.includes('27'), run(1, DATA).right, run(1, DATA).orders], [true, 4, 10]);
    is('更改名称', [rename(2, '', 'S3', 0), rename(2, 'S3.0=u', 'S3', 0), rename(1, '', 'S3', 0), rename(3, 'S1.0=x', 'S1', 0), renamed(2, 'S3.0=q S9.0=u')[2].to], ['S3.0=u', '', '', 'S1.0=y', 't']);
    is('保存的箭头', [spell(unspell(1, TURNED)), unspell(0, 'S1>S6 S2>S2 x').length], [TURNED, 0]);

    const every = LEVELS.map(({ program }) => program.flatMap(a => program.filter(b => b !== a).map((b): Arrow => ({ from: a.id, to: b.id }))));
    const sound = (level: number, arrows: readonly Arrow[], names: string) => {
        const r = judge(level, arrows, names);
        const l = LEVELS[level];
        must(r.says.length > 0 && r.says.length <= 57, `说明过长：${r.says}`);
        must(!/undefined|NaN/.test(r.says), `说明残缺：${r.says}`);
        must(r.frames.length === 1 + 2 * r.steps.length && r.steps.length <= l.program.length, '执行的步骤有误');
        if (r.orders && r.right === r.orders) {
            // Side by side they are safe: whoever isn't ordered shares nothing that is written.
            const p = renamed(level, names);
            for (const a of p) for (const b of p) if (a.id < b.id && shared(a, b)) must(!!path(arrows, a.id, b.id) || !!path(arrows, b.id, a.id), `${a.id} 与 ${b.id} 共用变量，却没有先后：${spell(arrows)} ${names}`);
            must(r.steps.every(ids => ids.length <= 2), '同一步中多于两条语句');
            is('逐步执行的结果', r.frames[r.frames.length - 1].memory[l.out], WANT[level]);
        }
        return r.won;
    };

    /* the first level: every three arrows, and every four */
    let [three, four] = [0, 0];
    const e = every[0];
    for (let a = 0; a < e.length; a++) for (let b = a + 1; b < e.length; b++) for (let c = b + 1; c < e.length; c++) {
        if (sound(0, [e[a], e[b], e[c]], '')) three++;
        for (let d = c + 1; d < e.length; d++) if (sound(0, [e[a], e[b], e[c], e[d]], '')) four++;
    }
    is('三支箭头与四支箭头的解法', [three, four], [1, 0]);

    /* the last: with these arrows every way of naming; a + c and c + a are both right, and nothing else is */
    const spots = LEVELS[3].program.flatMap(s => ([0, 1, 2] as const).flatMap(n => (choices(3, s, n) ?? []).length ? [{ id: `${s.id}.${n}`, all: choices(3, s, n)! }] : []));
    is('可以改名之处', spots.length, 10);
    // Those with only x and y in them: any other leaves a third variable.
    let named = 0;
    for (let i = 0; i < 2 ** spots.length; i++) if (judge(3, unspell(3, DATA), spots.map((s, j) => `${s.id}=${i & (1 << j) ? 'x' : 'y'}`).join(' ')).won) named++;
    is('两个变量的写法', named, 2);

    /* at random */
    const r = rand(5);
    const won = [0, 0, 0, 0];
    for (const level of [0, 1, 2, 3])
        for (let i = 0; i < 1500; i++) {
            const most = level ? 4 + (i % 4) : 3;
            const some = every[level].map(a => ({ a, by: r() })).sort((a, b) => a.by - b.by).slice(0, most).map(x => x.a);
            // Most rings are as good as another: turned forward, more of them come to an end.
            const arrows = i % 3 ? some.map(a => (a.from < a.to ? a : { from: a.to, to: a.from })).filter((a, n, all) => all.findIndex(b => b.from === a.from && b.to === a.to) === n) : some;
            let names = '';
            for (const s of LEVELS[level].program) for (const n of [0, 1, 2] as const) for (let t = Math.floor(r() * 3); t > 0; t--) names = rename(level, names, s.id, n);
            if (sound(level, arrows, names) && !(i % 3)) won[level]++;
        }
    must(won.every(n => n / 500 < 0.02), `随机操作的过关次数过多：${won.join('、')}（各 500 次）`);
    must(LEVELS.every(l => l.hints.every(h => h.length <= 57)), '提示过长');
}
