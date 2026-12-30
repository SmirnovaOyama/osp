import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import { DATA, REGS, canSwap, done, open, over, right, save, saved, step, swap, type Reg, type Sim } from './context-switch.sim.ts';

/** About how many characters' room a sentence takes: Latin ones are half as wide. */
const wide = (text: string) => [...text].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.55 : 1), 0);

export default function check(must: Must) {
    must(DATA.A.want === 2 && DATA.B.want === 7, '正确的输出应当是 2 和 7');
    let longest = '';
    const heard = (s: Sim) => {
        if (s.says && wide(s.says) > wide(longest)) longest = s.says;
        must(!/undefined|NaN/.test(s.says ?? ''), `句子里缺少内容：${s.says}`);
        return s;
    };
    const have = (s: Sim) => REGS.filter(r => s.cpu[r]);
    const off = (s: Sim, skip: readonly Reg[]) => heard(swap(have(s).filter(r => !skip.includes(r) && !saved(s, r)).reduce((t, r) => heard(save(t, r)), s)));

    // Everything saved: at every moment the reader may switch or not, and nothing ever goes wrong.
    let runs = 0;
    const whole = (s: Sim, just: boolean) => {
        if (over(s)) {
            runs++;
            must(right(s, 'A') && right(s, 'B') && !s.misses.length, `全部保存之后，结果是 ${s.out.A} 和 ${s.out.B}`);
            must(done(s)[0] === s.broke && !done(s)[1] && !done(s)[2], '全部保存之后，任务判定有误');
            return;
        }
        whole(heard(step(s)), false);
        if (canSwap(s) && !just) whole(off(s, []), true);
    };
    whole(open(), false);
    must(runs > 500, `全部保存的走法只有 ${runs} 种`);

    // Any registers left out, over at most two switches.
    const harmful = new Set<Reg>();
    const harmless = new Set<Reg>();
    const some = (s: Sim, left: number) => {
        if (over(s)) {
            const [first, second, third] = done(s);
            const [m] = s.misses;
            must(!first || !s.misses.length, '漏存之后仍然完成了第一个任务');
            must(!(second && third), '一局同时完成了两个相反的任务');
            if (s.misses.length === 1) {
                const other = m.who === 'A' ? 'B' : 'A';
                must(right(s, other), `漏存 ${m.who} 的 ${m.reg}，${other} 却出错了`);
                must(right(s, m.who) || m.got !== undefined, `${m.who} 没有读取 ${m.reg}，却出错了`);
                if (second) harmful.add(m.reg);
                if (third) harmless.add(m.reg);
            }
            return;
        }
        some(heard(step(s)), left);
        if (!left || !canSwap(s)) return;
        const all = have(s);
        for (let bits = 0; bits < 1 << all.length; bits++)
            some(
                off(
                    s,
                    all.filter((_, i) => bits & (1 << i)),
                ),
                left - 1,
            );
    };
    some(open(), 2);
    must(harmful.size === 4, `漏存之后能使 A 输出错误结果的寄存器只有 ${[...harmful]}`);
    must(harmless.has('R2') && harmless.has('PSW'), `漏存之后可以不出错的寄存器只有 ${[...harmless]}`);

    // The cases worked out by hand.
    const go = (s: Sim, n: number) => Array.from({ length: n }).reduce<Sim>(t => step(t), s);
    const lone = (n: number, skip: Reg) => go(off(go(open(), n), [skip]), 12);
    must(lone(3, 'R1').out.A === 7, `漏存 R1，A 输出 ${lone(3, 'R1').out.A}`);
    must(lone(4, 'PSW').out.A === 12, `漏存 PSW，A 输出 ${lone(4, 'PSW').out.A}`);
    must(lone(2, 'R2').out.A === 10, `漏存 R2，A 输出 ${lone(2, 'R2').out.A}`);
    must(lone(3, 'PC').out.A === null, '漏存 PC，A 应当越过程序的末尾');
    must(done(lone(3, 'R2'))[2] && done(lone(5, 'PSW'))[2], '相加之后的 R2、减法之后的 PSW 应当可以漏存');

    // A copy taken too early is as good as none.
    const early = step(save(step(open()), 'PC'));
    must(!saved(early, 'PC') && swap(early).misses.some(m => m.reg === 'PC'), '过时的 PC 被当成了保存过的');

    // Pressing about: it always ends, it never reads what isn't there, and the tasks don't do themselves.
    const met = [0, 0, 0];
    let every = 0;
    for (let seed = 1; seed <= 400; seed++) {
        const r = rand(seed);
        const got = [false, false, false];
        let s = open();
        for (let i = 0; i < 160; i++) {
            // As many buttons as there are to press: the registers, a step, a switch, a new run.
            const press = oneOf(r, [...(over(s) ? [] : [...have(s), 'step', ...(canSwap(s) ? ['swap'] : [])]), 'new']);
            s = press === 'new' ? open() : heard(press === 'step' ? step(s) : press === 'swap' ? swap(s) : save(s, press as Reg));
            done(s).forEach((d, k) => (got[k] ||= d));
        }
        got.forEach((d, k) => (met[k] += Number(d)));
        every += Number(got.every(Boolean));
        let n = 0;
        for (; !over(s); n++) s = heard(step(s));
        must(n <= 14, `两个进程执行了 ${n} 步还没有结束`);
    }
    must(every === 0, `乱按 400 局，有 ${every} 局完成了全部任务（各任务 ${met}）`);
    must(wide(longest) <= 56, `最长的一句占 ${wide(longest).toFixed(1)} 字：${longest}`);
}
