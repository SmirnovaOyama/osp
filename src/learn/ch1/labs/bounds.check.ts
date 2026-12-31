import type { Must } from '../../../../scripts/learn.ts';
import { FRESH, LEVELS, pins, run, SIZE, spell, START, unspell, type Link } from './bounds.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const w = (text: string) => unspell(text);
    const ONE = 'cpu.addr>ge1.a reg.low>ge1.b ge1.out>mem.ok';
    const TWO = 'cpu.addr>ge1.a reg.low>ge1.b reg.high>ge2.a cpu.addr>ge2.b ge1.out>and1.a ge2.out>and1.b and1.out>mem.ok';
    const THREE = `${TWO} cpu.mode>and2.a cpu.ask>and2.b and2.out>reg.let`;
    const FOUR = `${THREE.replace('and1.out>mem.ok', 'and1.out>or1.a')} cpu.mode>or1.b or1.out>mem.ok`;
    is('单元数', [SIZE, FRESH.length], [19, 19]);
    is('各关的解法', [ONE, `${START} ${TWO}`, THREE, FOUR].map((t, i) => run(i, w(t)).won), [true, true, true, true]);
    is('线路的文字', spell(w(THREE)), THREE);

    is('没有任何线路', run(0, []).says, '程序甲写入自己的 4 号单元，硬件却拒绝执行。');
    is('地址直接接到放行', run(0, w('cpu.addr>mem.ok')).says, '程序甲改写了 1 号单元中系统的程序，整台计算机停止运行。');
    is('与上界比较', run(0, w('cpu.addr>ge1.a reg.high>ge1.b ge1.out>mem.ok')).says, '程序甲写入自己的 4 号单元，硬件却拒绝执行。');
    is('比较的两端颠倒', run(0, w('cpu.addr>ge1.b reg.low>ge1.a ge1.out>mem.ok')).says, '程序甲改写了 0 号单元中系统的程序，整台计算机停止运行。');
    is('只有下界', run(1, w(ONE)).says, '程序甲改写了 10 号单元，程序乙的诗句因此改变。');
    is('第二个比较器颠倒', run(1, w(TWO.replace('reg.high>ge2.a cpu.addr>ge2.b', 'reg.high>ge2.b cpu.addr>ge2.a'))).says, '程序甲写入自己的 4 号单元，硬件却拒绝执行。');
    is('上一关的线路', [run(1, w(ONE)).won, run(2, w(`${START} ${TWO}`)).won, run(3, w(THREE)).won], [false, false, false]);
    is('程序甲改动上界', run(2, w(`${START} ${TWO}`)).says, '程序甲把上界改为 18，比较器仍然输出 1，它因此写入了 10 号单元。');
    is('只接模式', run(2, w(`${TWO} cpu.mode>reg.let`)).says, '系统执行普通指令时，界限寄存器也被改写，程序甲因此写入了 0 号单元。');
    is('不接改写', run(2, w(TWO)).says, '界限寄存器没有装入程序甲的界限，硬件因此准许它写入 0 号单元。');
    is('系统被拒绝', run(3, w(THREE)).says, '系统写入 1 号单元，硬件却拒绝执行。系统必须能够访问全部内存。');
    is('模式直接放行', run(3, w(THREE.replace('and1.out>mem.ok', 'cpu.mode>mem.ok'))).won, false);

    /* any wiring at all of the first level; for the others, some thousands of them */
    const every = (level: number, i: number, so: Link[]): Link[][] => {
        const [ins, outs] = [pins(level, 'in'), pins(level, 'out')];
        return i === ins.length ? [so] : [undefined, ...outs].flatMap(from => every(level, i + 1, from ? [...so, { from, to: ins[i] }] : so));
    };
    const first = every(0, 0, []);
    is('第一关随意接线', [first.length, first.filter(l => run(0, l).won).length], [125, 1]);
    let seed = 11;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const luck = [1, 2, 3].map(level => {
        const [ins, outs] = [pins(level, 'in'), pins(level, 'out')];
        let won = 0;
        for (let n = 0; n < 4000; n++) {
            const r = run(level, ins.map(to => ({ from: outs[Math.floor(next() * outs.length)], to })));
            if (r.won) won++;
            must(r.frames.length <= 80 && r.says.length <= 57, `执行过长或者说明过长：${r.frames.length} 帧，${r.says}`);
        }
        return won;
    });
    must(luck.every(n => n < 8), `随意接线过于容易：${luck}`);
    for (const l of LEVELS) for (const x of [l.learnt, ...l.hints]) must(x.length <= 57, `文字过长：${x}`);
}
