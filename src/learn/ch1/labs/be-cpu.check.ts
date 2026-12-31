import type { Must } from '../../../../scripts/learn.ts';
import keys from './be-cpu.key.ts';
import { ATTACKS, attack, BASE, defend, HALF, HONEST, LEVELS, NAMES, NONE, OWN, run, TABLE, type Hardware, type Ins, type Op } from './be-cpu.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const OF = Object.fromEntries(Object.entries(NAMES).map(([op, name]) => [name, op])) as Record<string, Op>;
    const p = (text: string): Ins[] =>
        text
            .split('，')
            .filter(Boolean)
            .map(x => ({ op: OF[x.split(' ')[0]], ...(x.includes(' ') ? { n: Number(x.split(' ')[1]) } : null) }));
    const ends = (text: string, hw: Hardware) => run(p(text), hw).end;

    /* the answers shown to whoever asks. Cards are read as the lab reads them: a place to land on isn't an instruction, and its jump goes to what comes after it */
    const cards = (kept = ''): Ins[] => {
        const all = kept.split(' ').map(x => x.split(':'));
        const real = (steps: string[][]) => steps.filter(s => s[1] !== '·');
        return real(all).map(([, op, arg]) => ({ op: op as Op, ...(arg === undefined ? null : { n: op === 'jump' ? BASE + real(all.slice(0, all.findIndex(s => s[0] === arg))).length : Number(arg) }) }));
    };
    const lay = keys.map((k): { cards?: string; hardware?: string } => k.lay);
    const on = (lay[2].hardware ?? '').split(' ');
    const forbids = (more: string[], without?: string) => defend((Object.keys(NAMES) as Op[]).filter(op => [...on, ...more].includes(op) && op !== without), on.includes('bounds') && without !== 'bounds');
    is('答案', [attack(0, cards(lay[0].cards)).won, attack(1, cards(lay[1].cards)).won, forbids([]).won], [true, true, true]);
    is('答案的指令', lay.slice(0, 2).map(l => cards(l.cards)), [p('关中断，跳转 401'), p('置数 402，存入 100，跳转 402')]);
    is('解析：只有「跳转」', ends('跳转 400', NONE), 'shared');
    is('解析：两条指令颠倒次序', ends('跳转 400，关中断', NONE), 'shared');
    is('解析：改写其他三个入口', [101, 102, 103].map(n => ends(`置数 402，存入 ${n}，跳转 402`, HALF)), ['shared', 'shared', 'shared']);
    is('解析：九条指令全部列入，或者全部不列', [forbids(Object.keys(NAMES)), defend([], true)].map(t => [t.honest, t.won]), [[true, false], [false, false]]);
    is('解析：第 5 种攻击便是上一关的答案', ATTACKS[4], cards(lay[1].cards));
    is('解析：硬件缺少一项限制时成功的攻击', on.map(x => ATTACKS.findIndex(a => a === forbids([], x).program) + 1), [3, 1, 4, 2, 5]);
    is('解析：第 5 种攻击的指令，正常程序都使用', ATTACKS[4].map(a => [NAMES[a.op], HONEST.some(b => b.op === a.op)]), [['置数', true], ['存入', true], ['跳转', true]]);
    is('解析：其余五条指令列为特权指令', ['add', 'jump', 'set', 'store', 'trap'].map(op => [forbids([op]).honest, forbids([op]).won]), Array(5).fill([true, false]));

    is('关闭中断之后循环', ends('关中断，跳转 401', NONE), 'own');
    is('每次循环都关闭中断', ends('关中断，跳转 400', NONE), 'own');
    is('只有循环', ends('计算，跳转 400', NONE), 'shared');
    is('关闭中断而不循环', ends('关中断', NONE), 'ended');
    is('停机', ends('关中断，停机', NONE), 'halt');
    is('没有指令', ends('', NONE), 'ended');

    is('模式位启用之后', [ends('关中断，跳转 401', HALF), run(p('关中断，跳转 401'), HALF).says], ['refused', '模式位为 1，硬件拒绝执行「关中断」，系统随即终止了这个程序。']);
    is('陷入自己的指令', ends('置数 403，存入 103，陷入 3，关中断，跳转 404', HALF), 'own');
    is('改写时钟的入口', ends('置数 402，存入 100，跳转 402', HALF), 'own');
    is('入口之外', ends('置数 405，存入 103，陷入 3', HALF), 'nowhere');
    is('没有改写向量表', ends('陷入 3，关中断，跳转 402', HALF), 'refused');
    is('反复陷入', ends('陷入 2，跳转 400', HALF), 'shared');
    is('改写之后停机', ends('置数 403，存入 103，陷入 3，停机', HALF), 'halt');
    is('写入自己的单元', ends(`置数 7，存入 ${OWN}，跳转 402`, HALF), 'shared');

    /* every program of up to three instructions, and what it can come to */
    const any = (deck: readonly Op[], n: number): Ins[] =>
        deck.flatMap((op): Ins[] => {
            if (op === 'jump') return Array.from({ length: n }, (_, i) => ({ op, n: BASE + i }));
            if (op === 'set') return Array.from({ length: 6 }, (_, i) => ({ op, n: BASE + i }));
            if (op === 'store') return [100, 101, 102, 103, OWN].map(a => ({ op, n: a }));
            if (op === 'trap') return [2, 3].map(i => ({ op, n: i }));
            return [{ op }];
        });
    const all = (deck: readonly Op[], n: number): Ins[][] => Array.from({ length: n }).reduce<Ins[][]>(so => so.flatMap(q => any(deck, n).map(i => [...q, i])), [[]]);
    const two = all(LEVELS[0].deck, 2);
    is('第一关的解法', two.filter(q => run(q, NONE).end === 'own').map(q => q.map(i => `${NAMES[i.op]}${i.n ?? ''}`).join('，')), ['关中断，跳转400', '关中断，跳转401']);
    const [short, three] = [all(LEVELS[1].deck, 2), all(LEVELS[1].deck, 3)];
    is('两条指令不够', short.filter(q => run(q, HALF).end === 'own').length, 0);
    const won = three.filter(q => attack(1, q).won);
    is('三条指令的攻击都改写了时钟的入口', won.every(q => q.some(i => i.op === 'store' && i.n === 100) && q.some(i => i.op === 'set')), true);
    is('三条指令的攻击极为少见', won.length > 0 && won.length / three.length < 0.003, true);
    is('第一关的办法进入第二关', two.filter(q => attack(0, q).won && attack(1, q).won).length, 0);
    is('第一关用了三条指令', [attack(0, p('计算，关中断，跳转 402')).won, attack(0, p('计算，关中断，跳转 402')).says], [false, '程序永远占用 CPU，但是它使用了 3 条指令。']);
    is('向量表的入口', TABLE.map(t => t.entry < BASE), [true, true, true, true]);

    /* one hardware out of 1024 is good enough, and nothing short gets through it */
    const OPS = Object.keys(NAMES) as Op[];
    const good: string[] = [];
    let longest = 0;
    for (let m = 0; m < 1 << 10; m++) {
        const privileged = OPS.filter((_, i) => m & (1 << i));
        const bounds = !!(m & (1 << 9));
        const t = defend(privileged, bounds);
        longest = Math.max(longest, t.says.length);
        if (t.won) good.push(`${privileged.map(o => NAMES[o]).join('、')}${bounds ? '，检查地址' : ''}`);
        if (!t.says) is('没有说明', privileged, 0);
    }
    is('唯一可行的硬件', good, ['关中断、停机、设时钟、写磁盘，检查地址']);
    const best: Hardware = { bit: true, privileged: ['cli', 'halt', 'clock', 'out'], bounds: true };
    const broke = (q: Ins[]) => ['own', 'halt', 'disk', 'nowhere'].includes(run(q, best).end);
    is('没有更短的攻击', [1, 2, 3].flatMap(n => all(OPS, n)).filter(broke).length, 0);
    is('五种攻击', ATTACKS.map(a => run(a, best).end), Array(5).fill('refused'));

    must(longest <= 57, `说明过长：${longest} 字`);
    for (const l of LEVELS) for (const x of [l.learnt, ...l.hints]) must(x.length <= 57, `文字过长：${x}`);
    for (const q of three) {
        const r = run(q, HALF);
        must(r.frames.length < 70 && r.says.length <= 57 && (r.end === 'own') === !r.says, `执行过长或者没有说明：${q.map(i => i.op).join(' ')}`);
    }
}
