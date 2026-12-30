import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import { FIRST, INIT, SHELL, SIZE, START, exit, find, fork, kids, pick, press, questions, rows, say, setAll, wait, type Game, type Table } from './zombie.sim.ts';

const shape = (t: Table) => t.procs.map(p => `${p.pid}<${p.ppid}${p.state[0]}`).join(' ');
/** The same table whatever its processes are numbered. */
const plain = (t: Table): string => {
    const go = (pid: number): string => `${find(t, pid)!.state[0]}(${kids(t, pid).map(k => go(k.pid)).sort().join('')})`;
    return go(INIT);
};
/** A call with every question answered as it should be. */
const right = (g: Game, pid: number, call: 'wait' | 'exit') => {
    let s = press(pick(g, pid), call);
    for (const q of questions(s)) s = say(s, q.id, q.right);
    return s;
};
/** About how wide it is, in Chinese characters. */
const width = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.56 : 1), 0);

export default function check(must: Must) {
    // Known cases.
    const one = fork(FIRST, 3)!;
    must(shape(exit(one, 4, false).table) === '1<0w 2<1w 3<2r 4<3z', '父进程没有等待，子进程该成为僵尸');
    must(shape(wait(exit(one, 4, false).table, 3).table) === shape(FIRST), 'wait 该回收僵尸');
    must(shape(exit(exit(one, 4, false).table, 3, false).table) === '1<0w 2<1r', '父进程终止，1 号进程该回收僵尸');
    must(shape(exit(one, 3, false).table) === '1<0w 2<1r 4<1r', '孤儿的 PPID 该是 1');
    must(shape(exit(wait(one, 3).table, 4, false).table) === shape(FIRST), '等待的父进程该立即回收并恢复运行');
    must(wait(FIRST, 3).how === 'none', '没有子进程，wait 该返回 −1');
    const line = fork(fork(one, 4)!, 5)!;
    must(shape(exit(line, 4, true).table) === '1<0w 2<1w 3<2r 4<3z', '整棵子树该一并终止');
    must(shape(exit(line, 4, false).table) === '1<0w 2<1w 3<2r 4<3z 5<1r 6<5r', '只有子进程由 1 号进程收养，孙进程不变');

    // Every table that can come about.
    const seen = new Map([[plain(FIRST), FIRST]]);
    for (const t of seen.values()) {
        const live = t.procs.filter(p => p.state === 'run');
        must(live.length > 0, `没有进程能够执行：${shape(t)}`);
        must(t.procs.length <= SIZE && rows(t).length === t.procs.length, `进程表不成一棵树：${shape(t)}`);
        must(t.procs.every(p => p.state !== 'zombie' || (p.ppid !== INIT && p.ppid !== SHELL && !kids(t, p.pid).length)), `僵尸的位置不对：${shape(t)}`);
        must(t.procs.every(p => p.state !== 'wait' || p.pid === INIT || kids(t, p.pid).some(k => k.state !== 'zombie')), `进程空等：${shape(t)}`);
        for (const { pid } of live) {
            const born = fork(t, pid);
            must(!born === (t.procs.length === SIZE), '表满时 fork 才失败');
            const next = [...(born ? [born] : []), wait(t, pid).table];
            if (pid !== SHELL)
                for (const all of [false, true]) {
                    const e = exit(t, pid, all);
                    must(e.table.procs.length === t.procs.length - e.killed.length - e.cleared.length - Number(e.reaped), '表项的数目对不上');
                    next.push(e.table);
                    const g = right({ ...START, table: t, all }, pid, 'exit');
                    must(g.tone === 'good', `照答案回答却判错：${shape(t)}`);
                    must(questions(press(pick({ ...START, table: t, all }, pid), 'exit')).every(q => q.options.some(o => o.id === q.right)), '答案不在选项里');
                }
            for (const n of next) if (!seen.has(plain(n))) seen.set(plain(n), n);
        }
    }
    must(seen.size > 100, `只走到 ${seen.size} 种进程表`);

    // The tasks, done as they should be.
    let g = right(press(START, 'fork'), 4, 'exit');
    g = right(g, 3, 'wait');
    must(g.ways.join() === 'wait' && !g.met[0], '只用一种方式，不该完成');
    const slip = say(press(pick(g, 3), 'wait'), 'wait', 'reap');
    must(slip.tone === 'bad' && slip.told.startsWith('wait 的结果不是「回收子进程」。'), '判断有误，该说明错在哪里');
    must(!say(press(pick(right(press(pick(g, 3), 'fork'), 5, 'exit'), 3), 'wait'), 'wait', 'none').met[0], '判断有误，不该算作一种方式');
    g = right(press(pick(g, 3), 'fork'), 5, 'exit');
    g = right(g, 3, 'exit');
    must(g.met.join() === 'true,false,false', `两种方式：${g.met}`);
    g = right(press(press(pick(g, SHELL), 'fork'), 'fork'), SHELL, 'wait');
    must(right(press(START, 'fork'), 3, 'exit').met.join() === 'false,true,false', '该收养孤儿');
    const deep = press(pick(press(START, 'fork'), 4), 'fork');
    must(right(setAll(deep, true), 3, 'exit').met.join() === 'false,false,true', '该一并终止');
    must(!right(setAll(press(START, 'fork'), true), 3, 'exit').met[2], '只有一代子孙，不该完成');

    // Pressed at random.
    const r = rand(5);
    let won = 0;
    let widest = '';
    const GAMES = 1500;
    for (let n = 0; n < GAMES; n++) {
        let s = START;
        for (let i = 0; i < 160; i++) {
            const acts: (() => Game)[] = [...s.table.procs.map(p => () => pick(s, p.pid)), ...(['fork', 'wait', 'exit'] as const).map(c => () => press(s, c)), () => setAll(s, !s.all), ...questions(s).flatMap(q => q.options.map(o => () => say(s, q.id, o.id)))];
            s = oneOf(r, acts)();
            if (width(s.told) > width(widest)) widest = s.told;
        }
        if (s.met.every(Boolean)) won++;
    }
    must(won / GAMES < 0.02, `乱点也有 ${((won / GAMES) * 100).toFixed(1)}% 完成全部任务`);
    must(width(widest) <= 76, `说明太长（${width(widest).toFixed(0)} 字）：${widest}`);
}
