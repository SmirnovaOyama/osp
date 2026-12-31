import type { Must } from '../../../../scripts/learn.ts';
import { answer, DEVICES, run, spell, trials, unspell, type Link, type Plan } from './vectors.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const links = (s: string): Link[] => s.split(' ').filter(Boolean).map(x => ({ from: x.split('>')[0], to: x.split('>')[1] }));
    const plan = (enter: string, leave: string): Plan => ({ enter: links(enter), leave: links(leave) });
    const good = (p: Plan, nested = false) => trials(p, nested).every(r => r.verdict === 'ok');
    const first = (p: Plan, nested = false) => trials(p, nested).find(r => r.verdict !== 'ok')?.verdict;

    /* the table */
    const table = links('c102.out>keys.in c100.out>net.in c101.out>clock.in');
    is('正确的向量表', DEVICES.map(d => answer(table, d.id).says), [undefined, undefined, undefined]);
    const straight = links('c100.out>keys.in c101.out>net.in c102.out>clock.in');
    is('依次相连的向量表', DEVICES.map(d => !!answer(straight, d.id).says), [true, true, true]);
    is('空的单元', answer([], 'net').to, undefined);

    /* the whole */
    const cells = plan('pc>c1 mode>c2 r>c3 vec>pc', 'c1>pc c2>mode c3>r');
    const stack = plan('pc>stack mode>stack r>stack vec>pc', 'stack>r stack>mode stack>pc');
    is('三个单元', [good(cells), first(cells, true)], [true, 'again']);
    is('单元的次序可以任选', good(plan('r>c1 mode>c3 pc>c2 vec>pc', 'c3>mode c1>r c2>pc')), true);
    is('最后保存 R', good(plan('pc>c1 mode>c2 vec>pc r>c3', 'c1>pc c2>mode c3>r')), true);
    is('栈', [good(stack), good(stack, true)], [true, true]);
    is('弹出的次序颠倒', first(plan('pc>stack mode>stack r>stack vec>pc', 'stack>pc stack>mode stack>r')), 'nowhere');
    is('没有接通向量', first(plan('pc>c1 mode>c2 r>c3', 'c1>pc c2>mode c3>r')), 'unserved');
    is('先装入向量', first(plan('vec>pc pc>c1 mode>c2 r>c3', 'c1>pc c2>mode c3>r')), 'again');
    is('模式位保存过迟', first(plan('pc>c1 vec>pc mode>c2 r>c3', 'c1>pc c2>mode c3>r')), 'mode');
    is('漏存 R', first(plan('pc>c1 mode>c2 vec>pc', 'c1>pc c2>mode')), 'sum');
    is('漏存模式位', first(plan('pc>c1 r>c3 vec>pc', 'c1>pc c3>r')), 'mode');
    is('没有返回的线路', first(plan('pc>c1 mode>c2 r>c3 vec>pc', '')), 'lost');
    is('没有任何线路', first(plan('', '')), 'unserved');
    is('返回时接错', first(plan('pc>c1 mode>c2 r>c3 vec>pc', 'c2>pc c1>mode c3>r')), 'nowhere');
    is('漏压模式位', first(plan('pc>stack r>stack vec>pc', 'stack>r stack>mode stack>pc')), 'nowhere');
    is('单元与栈并用', first(plan('pc>stack mode>c2 r>stack vec>pc', 'stack>r c2>mode stack>pc'), true), 'mode');
    is('保存的线路', [unspell(spell(stack), true), unspell(spell(stack), false).leave.length, unspell('', true)], [stack, 0, { enter: [], leave: [] }]);
    is('说明的长度', trials(cells, true).every(r => r.says.length > 0 && r.says.length <= 57), true);
    for (const p of [cells, stack, plan('vec>pc pc>c1', 'c1>pc'), plan('', '')]) for (const n of [false, true]) for (const r of trials(p, n)) is('执行必定结束', r.frames.length < 200 && r.says.length <= 60, true);

    /* wired at random, it doesn't work */
    let seed = 11;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = <T,>(a: readonly T[]) => a[Math.floor(next() * a.length)];
    const wired = (froms: string[], tos: string[]) => {
        const out: Link[] = [];
        for (let i = 0; i < 4 + Math.floor(next() * 3); i++) {
            const l = { from: pick(froms), to: pick(tos) };
            const rest = l.to === 'stack' ? out : out.filter(x => x.to !== l.to);
            out.length = 0;
            out.push(...rest, l);
        }
        return out;
    };
    let [two, three] = [0, 0];
    for (let t = 0; t < 6000; t++) {
        const p = { enter: wired(['pc', 'mode', 'r', 'vec'], ['c1', 'c2', 'c3', 'pc']), leave: wired(['c1', 'c2', 'c3'], ['pc', 'mode', 'r']) };
        if (good(p)) two++;
        const q = { enter: wired(['pc', 'mode', 'r', 'vec'], ['c1', 'c2', 'c3', 'pc', 'stack']), leave: wired(['c1', 'c2', 'c3', 'stack'], ['pc', 'mode', 'r']) };
        if (good(q, true)) three++;
    }
    is('随机接线', [two / 60 < 1, three / 60 < 1], [true, true]);
    is('中断的次数', run(cells, 3).frames.filter(f => f.knock).length, 1);
}
