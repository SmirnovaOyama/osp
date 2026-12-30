import type { Must } from '../../../../scripts/learn.ts';
import { FIXES, LEAST, MOST, SHAPE_COUNT, births, counted, fixText, fixed, isStar, printed, run, sites, tree, written, type Proc, type Stmt } from './fork-tree.sim.ts';

const end = (code: Stmt[], x = 0) => run(code, x).slice(-1)[0];
const kids = (all: Proc[], id: number) => all.filter(p => p.parent === id).length;

export default function check(must: Must) {
    // n forks one after another, or in a loop: 2^n.
    for (let n = 1; n <= 5; n++) {
        const row = end(Array.from({ length: n }, (): Stmt => ({ do: 'fork' })));
        const loop = end([{ do: 'for', times: n, body: [{ do: 'fork' }] }]);
        must(row.length === 2 ** n && loop.length === 2 ** n, `${n} 个 fork 得到 ${row.length} 和 ${loop.length} 个进程`);
        must(kids(row, 1) === n && kids(loop, 1) === n, `${n} 个 fork，最初的进程应当有 ${n} 个子进程`);
        // The kth fork is carried out by 2^(k-1) of them.
        must(sites(loop).map(s => loop.filter(p => p.by?.i === s.i).length).join() === Array.from({ length: n }, (_, k) => 2 ** k).join(), `${n} 轮循环各轮创建的进程数不对`);
    }

    // The four lines that can go in the loop.
    const count = Object.fromEntries(FIXES.map(f => [f, end(fixed(f))]));
    must(FIXES.map(f => `${f}${count[f].length}`).join() === 'wait8,parent4,failed8,child4', `四种修改得到 ${FIXES.map(f => `${f}${count[f].length}`)}`);
    must(end(fixed()).length === 8, '原程序应当有 8 个进程');
    must(FIXES.filter(f => isStar(count[f])).join() === 'child', '只有一种修改使一个父进程拥有三个子进程');
    must(count.parent.every(p => kids(count.parent, p.id) <= 1), '父进程退出循环时，四个进程应当连成一条链');
    must(fixText('child') === 'if (pid == 0) break;' && fixText('wait') === 'wait(NULL);', '语句的写法不对');
    // While a parent waits, its child makes the whole of its own branch: one birth at a time.
    must(births(run(fixed('wait'))).length === 8 && births(run(fixed())).length === 4, 'wait 没有使父进程等待');

    // Programs to be counted: every shape, and any three on end unlike.
    const answers: Record<number, number> = {};
    const shapes = new Set<number>();
    for (let seed = 1; seed <= 150; seed++) {
        const three: number[] = [];
        for (let n = 0; n < 12; n++) {
            const { shape, code } = counted(seed, n);
            const all = end(code);
            const { lines } = written(code);
            const spot = [...tree(all).values()];
            three.push(shape);
            shapes.add(shape);
            answers[all.length] = (answers[all.length] ?? 0) + 1;
            must(new Set(three.slice(-3)).size === Math.min(3, n + 1), '相邻的三段程序结构相同');
            must(all.length >= LEAST && all.length <= MOST, `有 ${all.length} 个进程`);
            must(lines.length <= 6 && lines.every(l => l.length <= 26), `程序过长：${lines.length} 行`);
            must(sites(all).length <= 3 && spot.every(s => s.deep <= 3), '进程树过深');
            must(all.every(p => p.id === 1 || p.parent < p.id) && all.every(p => !p.todo.length), '进程没有执行完毕');
            const rows = new Map<number, number[]>();
            for (const s of spot) rows.set(s.deep, [...(rows.get(s.deep) ?? []), s.x]);
            must([...rows.values()].every(xs => xs.every((x, i) => xs.every((y, j) => i === j || Math.abs(x - y) > 0.24))), '同一层的两个进程离得太近');
        }
    }
    const total = Object.values(answers).reduce((a, b) => a + b, 0);
    must(shapes.size === SHAPE_COUNT && Math.max(...Object.values(answers)) < total * 0.45, `答案过于集中：${JSON.stringify(answers)}`);
    // Known by hand.
    const known: [Stmt[], number][] = [
        [[{ do: 'fork', keep: true }, { do: 'if', test: '== 0', then: [{ do: 'fork' }] }], 3],
        [[{ do: 'fork', keep: true }, { do: 'if', test: '== 0', then: [{ do: 'fork' }] }, { do: 'fork' }], 6],
        [[{ do: 'fork', keep: true }, { do: 'if', test: '> 0', then: [{ do: 'fork' }, { do: 'fork' }] }], 5],
        [[{ do: 'for', times: 2, body: [{ do: 'fork', keep: true }] }, { do: 'if', test: '== 0', then: [{ do: 'fork' }] }], 6],
        // A fork whose result isn't kept leaves pid as it was.
        [[{ do: 'fork', keep: true }, { do: 'fork' }, { do: 'if', test: '== 0', then: [{ do: 'fork' }] }], 6],
    ];
    for (const [code, want] of known) must(end(code).length === want, `${written(code).lines.join(' ')} 得到 ${end(code).length} 个进程，应当是 ${want}`);

    // x = 1; the child adds 2, the parent multiplies by 5: 3 and 5, whoever goes first.
    const plain: Stmt[] = [{ do: 'let' }, { do: 'fork', keep: true }, { do: 'if', test: '== 0', then: [{ do: 'set', op: '+', by: 2 }], or: [{ do: 'set', op: '*', by: 5 }] }, { do: 'print' }];
    must(end(plain, 1).map(p => p.out).join() === '5,3', `父子进程输出 ${end(plain, 1).map(p => p.out)}`);
    const does = (s: Stmt, x: number) => (s.do !== 'set' ? x : s.op === '+' ? x + s.by : s.op === '-' ? x - s.by : x * s.by);
    for (let seed = 1; seed <= 500; seed++) {
        const { code, x, out, leak } = printed(seed);
        // The same again without the machine: each works through the lines on a number of its own.
        const branch = code[2];
        if (branch.do !== 'if') continue;
        const alone = (pid: number, from: number) => {
            const mine = (branch.test === '== 0') === (pid === 0) ? branch.then : (branch.or ?? []);
            return [...mine, ...code.slice(3)].reduce((n, s) => does(s, n), from);
        };
        must(alone(1, x) === out[0] && alone(0, x) === out[1], `输出算错了：${written(code, x).lines.join(' ')}`);
        must(alone(1, out[1]) === leak[0] && alone(0, out[0]) === leak[1], '共用一个 x 时的结果算错了');
        must(out[0] !== out[1] && leak[0] !== out[0] && leak[1] !== out[1], '两种理解得到同一个答案');
        must(out.every(v => v > 0 && v < 50) && written(code, x).lines.length <= 7, `数据不合适：${out}`);
    }
}
