import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand } from '../../kit/rand.ts';
import keys from './zombie.key.ts';
import { CALLS, follow, INIT, kids, LEVELS, met, pack, refusal, rows, SHELL, SIZE, step, unpack, type Op, type Table } from './zombie.sim.ts';

const shape = (t: Table) => t.procs.map(p => `${p.pid}<${p.ppid}${p.state[0]}`).join(' ');
/** The same table however its processes are numbered; only the first three are told apart. */
const plain = (t: Table): string => {
    const go = (pid: number): string => `${pid < 4 ? pid : ''}${t.procs.find(p => p.pid === pid)!.state[0]}(${kids(t, pid).map(k => go(k.pid)).sort().join('')})`;
    return go(INIT);
};
/** '3 fork, 4 exit' as calls. */
const ops = (text: string): Op[] => unpack(text.replaceAll(' ', ''));
const every = (t: Table): Op[] => t.procs.flatMap(p => CALLS.map(call => ({ pid: p.pid, call }))).filter(o => !refusal(t, o));

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const play = (level: number, text: string) => {
        const wanted = ops(text);
        const r = follow(LEVELS[level], wanted);
        is(`第 ${level + 1} 关「${text}」的步数`, r.ops.length, wanted.length);
        const f = r.frames[r.frames.length - 1];
        return [r.won, shape(f.table), f.says];
    };

    /* the answers shown to whoever asks: read as the lab reads them, with no call left over */
    is('答案', keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => [play(i, lay[i] ?? '')[0], unpack(lay[i] ?? '').length]), LEVELS.map(l => [true, l.most]));

    /* the rules, one at a time */
    const after = (text: string) => shape(ops(text).reduce((t, o) => step(t, o).table, LEVELS[0].from));
    is('父进程没有等待', after('3 fork, 4 exit'), '1<0w 2<1w 3<2r 4<3z');
    is('wait 回收僵尸', after('3 fork, 4 exit, 3 wait'), '1<0w 2<1w 3<2r');
    is('等待的父进程恢复运行', after('3 fork, 3 wait, 4 exit'), '1<0w 2<1w 3<2r');
    is('1 号进程回收僵尸', after('3 fork, 4 exit, 3 exit'), '1<0w 2<1r');
    is('1 号进程收养孤儿', after('3 fork, 3 exit'), '1<0w 2<1r 4<1r');
    is('孙进程的父进程不变', after('3 fork, 4 fork, 5 fork, 4 exit'), '1<0w 2<1w 3<2r 4<3z 5<1r 6<5r');

    /* the ways through, and the ways that fail */
    is('第一关', play(0, '3 fork, 3 fork, 3 fork, 3 fork, 4 exit, 5 exit, 6 exit, 7 exit'), [true, shape(LEVELS[1].from), LEVELS[0].learnt]);
    is('一串等待的进程', play(0, '3 fork, 3 wait, 4 fork, 4 wait, 5 fork, 5 wait, 6 fork, 6 wait').slice(1), ['1<0w 2<1w 3<2w 4<3w 5<4w 6<5w 7<6r', '八步已经用完。P3 以外还有 1 个进程正在运行。']);
    is('僵尸失去父进程', play(0, '3 fork, 4 fork, 4 fork, 5 exit, 6 exit, 4 exit, 3 fork, 7 exit')[2], '八步已经用完。进程表仍有 2 个空闲表项。');
    is('表满之后的 fork', follow(LEVELS[1], ops('3 fork')).frames[1].says, '七个表项全部被占用，P3 的 fork 返回 −1，系统没有创建进程。');
    is('逐一回收', play(1, '3 wait, 3 wait, 3 wait, 3 wait, 3 fork, 3 fork')[2], '六步已经用完。只有 3 个进程正在运行，shell 仍在等待子进程终止。');
    is('第二关', play(1, '3 exit, 2 fork, 2 fork, 2 fork, 2 fork, 2 fork')[0], true);
    is('第三关', ['2 fork, 3 fork, 3 fork, 3 exit, 2 wait', '2 fork, 2 wait, 3 fork, 3 fork, 3 exit'].map(x => play(2, x)[0]), [true, true]);
    is('直接创建', play(2, '2 fork, 2 fork, 3 exit, 4 exit, 2 wait')[2], '五步已经用完。P4 仍是 shell 的子进程，正在运行的后代一个也没有。');
    is('中间进程没有回收', play(2, '2 fork, 3 fork, 3 fork, 3 fork, 3 exit')[2], '五步已经用完。P3 仍是 shell 的子进程。');
    is('第四关', play(3, '3 fork, 3 exit, 7 fork, 7 fork, 7 fork, 7 fork, 7 exit')[0], true);
    is('第三关的办法进入第四关', play(3, '3 exit, 2 fork, 7 fork, 7 fork, 7 fork, 7 fork, 7 exit')[2], '七步已经用完。P7 仍是僵尸。');
    is('P3 逐一回收', play(3, '3 wait, 3 wait, 3 wait, 3 fork, 3 fork, 3 fork, 3 fork')[2], '七步已经用完。1 号进程只有 2 个子进程。');

    /* every table within the steps: how few steps do, how likely chance is, and by which calls */
    const found = LEVELS.map(l => {
        let now = new Map([[plain(l.from), { t: l.from, p: 1, how: new Set(['']) }]]);
        let luck = 0;
        let least = 0;
        const calls = new Set<string>();
        for (let n = 1; n <= l.most; n++) {
            const next: typeof now = new Map();
            for (const { t, p, how } of now.values()) {
                const can = every(t);
                must(can.length > 0, `没有进程能够执行：${shape(t)}`);
                must(t.procs.length <= SIZE && rows(t).length === t.procs.length, `进程表不成一棵树：${shape(t)}`);
                must(t.procs.every(x => x.state !== 'zombie' || (x.ppid !== INIT && !kids(t, x.pid).length)), `僵尸的位置不对：${shape(t)}`);
                must(t.procs.every(x => x.state !== 'wait' || x.pid === INIT || (kids(t, x.pid).length > 0 && kids(t, x.pid).every(k => k.state !== 'zombie'))), `进程空等：${shape(t)}`);
                for (const o of can) {
                    const to = step(t, o).table;
                    // Only how often each call was made is kept.
                    const ways = [...how].map(h => [...h, o.call[0]].sort().join(''));
                    if (met(l, to)) {
                        luck += p / can.length;
                        least ||= n;
                        ways.forEach(w => calls.add(w));
                        continue;
                    }
                    const key = plain(to);
                    const at = next.get(key);
                    if (at) {
                        at.p += p / can.length;
                        ways.forEach(w => at.how.add(w));
                    } else next.set(key, { t: to, p: p / can.length, how: new Set(ways) });
                }
            }
            now = next;
        }
        must(luck < 0.01, `随机操作的过关率为 ${(luck * 100).toFixed(2)}%`);
        return [least, [...calls].sort(), (luck * 100).toPrecision(2)];
    });
    is('最少的步数、所用的调用与随机的过关率（%）', found, [
        [8, ['eeeeffff'], '0.0058'],
        [6, ['efffff'], '0.32'],
        [5, ['efffw'], '0.46'],
        [7, ['eefffff'], '0.000024'],
    ]);
    const more = { ...LEVELS[3], most: 8 };
    is('多用一步的办法', ['3 exit, 2 fork, 7 fork, 7 fork, 7 fork, 7 fork, 7 exit, 2 wait', '3 wait, 3 wait, 3 wait, 3 fork, 3 fork, 3 fork, 3 fork, 3 exit'].map(x => follow(more, ops(x)).won), [true, true]);

    /* anything at all */
    const r = rand(7);
    let longest = '';
    for (let n = 0; n < 6000; n++) {
        const l = LEVELS[n % LEVELS.length];
        let done: Op[] = [];
        for (let run = follow(l, done); !run.over; run = follow(l, done)) {
            const t = run.frames[done.length].table;
            const any = { pid: oneOf(r, t.procs).pid, call: oneOf(r, CALLS) };
            const no = refusal(t, any);
            if (no && no.length > longest.length) longest = no;
            done = [...done, oneOf(r, every(t))];
        }
        for (const f of follow(l, done).frames) if ((f.says ?? '').length > longest.length) longest = f.says!;
        if (n < 40) is('存档', pack(unpack(pack(done))), pack(done));
    }
    must(longest.length <= 57, `说明有 ${longest.length} 字：${longest}`);
    must(LEVELS.every(l => [l.learnt, ...l.hints].every(x => x.length <= 57)), '提示超过 57 字');
    is('无法读懂的存档', follow(LEVELS[0], unpack('9fork,x,3wait')).ops.length, 0);
    is('shell 不终止', !!refusal(LEVELS[2].from, { pid: SHELL, call: 'exit' }), true);
}
