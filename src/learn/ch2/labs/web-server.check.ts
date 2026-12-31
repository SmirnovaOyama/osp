import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import keys from './web-server.key.ts';
import { extra, judge, LATEST, LEVELS, LONGEST, pack, serve, set, START, STEP, unpack, type Kind, type Request } from './web-server.sim.ts';

const KINDS: readonly Kind[] = ['single', 'process', 'thread', 'pool'];

/** The same server, a tenth of a millisecond at a time, with nothing worked out beforehand. */
function slowly(kind: Kind, all: readonly Request[]): number[] {
    const most = { single: 1, process: 99, thread: 99, pool: 3 }[kind];
    const [make, swap] = { single: [0, 0], process: [30, 5], thread: [1, 1], pool: [0, 1] }[kind];
    const p = all.map(r => ({ is: 'away', since: r.at * 10, left: 0, asked: 0 }));
    const ends: number[] = [];
    let on: number | undefined;
    let threads = most;
    /** When a thread was let go of with none left before it. */
    let freed = 0;
    for (let t = 0; p.some(x => x.is !== 'over'); t++) {
        // Whoever is through, first; then those whose time has come.
        for (let again = true; again; ) {
            again = false;
            if (on !== undefined && p[on].left === 0) {
                const x = p[on];
                if (x.is === 'first' && all[on].db) Object.assign(x, { is: 'db', since: t + all[on].db * 10, asked: t });
                else if (x.is === 'first') {
                    Object.assign(x, { is: 'last', left: swap });
                    again = true;
                    continue;
                } else {
                    x.is = 'over';
                    ends[on] = t / 10;
                    threads++;
                }
                on = undefined;
            }
            if (on !== undefined) break;
            const back = p.map((_, i) => i).filter(i => p[i].is === 'db' && p[i].since <= t).sort((a, b) => p[a].since - p[b].since || p[a].asked - p[b].asked)[0];
            const come = p.map((_, i) => i).filter(i => p[i].is === 'away' && p[i].since <= t).sort((a, b) => p[a].since - p[b].since)[0];
            const room = threads > 0 && come !== undefined;
            // A thread that has just been let go of counts from now on; one there all along, from the request's coming.
            if (back !== undefined && (!room || p[back].since <= Math.max(p[come].since, freed))) {
                Object.assign(p[back], { is: 'last', left: swap });
                on = back;
                again = !swap;
            } else if (room) {
                threads--;
                Object.assign(p[come], { is: 'first', left: make + swap + all[come].cpu * 10 });
                on = come;
            }
            if (threads === 0) freed = Infinity;
            if (threads > 0 && freed === Infinity) freed = t;
        }
        if (on !== undefined) p[on].left--;
    }
    return ends;
}
export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const ends = (text: string, ...kinds: Kind[]) => kinds.map(k => serve(k, unpack(text)).end);
    const same = (cpu: number, db: number) => [0, 1, 2, 3].map(() => `0,${cpu},${db}`).join(';');
    const says = (level: number, text: string) => {
        const { won, says } = judge(level, unpack(text));
        return won ? '过关' : says;
    };

    is('每个请求的开销', KINDS.map(extra), [0, 4, 0.3, 0.2]);
    is('四个请求同时到达', ends(same(1, 11), 'single', 'thread', 'process', 'pool'), [48, 15.9, 29.5, 24.4]);
    is('只有计算', ends(same(6, 0), 'single', 'thread', 'process'), [24, 25.2, 40]);

    /* the answers shown to whoever asks, and the numbers told there */
    const answers = keys.map(({ lay }: { lay: Record<string, string | undefined> }, i) => judge(i, unpack(lay[i] ?? '')));
    is('答案', answers.map(a => a.won), [true, true, true, true]);
    is('答案的用时', answers.map(a => a.runs.map(r => r.end)), [[48, 15.9], [30, 30.3], [20, 22.5, 8.9], [14.7, 14.4]]);
    is('第二关的答案', answers[1].marks.map(m => m.text), Array(4).fill('推迟 0.3 ms'));
    is('第四关的答案', [answers[3].runs[1].waited, answers[3].runs[0].rows[3].at(-1)?.to], [[0, 1.1, 2.2, 8.2], 5.3]);
    const till = (level: number, server: number, who: number, what: string) => answers[level].runs[server].rows[who].filter(p => p.what === what).at(-1)?.to;
    is('答案中计算与查询结束的时刻', [till(0, 1, 3, 'cpu'), till(0, 1, 3, 'db'), till(3, 1, 2, 'cpu')], [4.8, 15.8, 3.3]);
    is('第四关中等待不足的安排', ['0,1,11;0,1,11;0,1,11;6,1,0', '0,1,10;0,1,11;0,1,11;4,1,0'].map(t => judge(3, unpack(t)).runs[1].waited[3]), [6.2, 7.2]);
    is('第四关中请求 D 的到达时刻', [0, 2, 4, 6, 8].map(at => judge(3, unpack(`0,1,11;0,1,11;0,1,11;${at},1,0`)).won), [false, false, true, false, false]);

    /* what each level's solution does, and what comes of the ways that fail */
    const spread = '0,1,5;8,1,5;16,1,5;24,1,5';
    const last = '0,1,11;0,1,10;0,1,9;4,1,0';
    is('解法', [says(0, same(1, 11)), says(1, spread), says(2, same(1, 4)), says(2, same(1, 3)), says(3, last)], Array(5).fill('过关'));
    is('上一关的解法', [judge(1, unpack(same(1, 11))).won, judge(2, unpack(same(1, 11))).won, judge(2, unpack(spread)).won, judge(3, unpack(same(1, 4))).won, judge(0, unpack(spread)).won], Array(5).fill(false));
    is('起初的请求', LEVELS.map((_, i) => judge(i, unpack(START)).won), Array(4).fill(false));
    is('第一关的说明', [says(0, START), says(0, same(1, 10)), says(0, same(6, 0)), says(0, spread)], [
        '单线程用时 32 ms，是多线程的 1.52 倍。四个请求的计算合计 16 ms，这部分时间不能重叠。',
        '单线程用时 44 ms，是多线程的 2.95 倍。四次查询合计 40 ms，能够重叠的等待有限。',
        '单线程用时 24 ms，是多线程的 0.95 倍。四个请求的计算合计 24 ms，这部分时间不能重叠。',
        '单线程用时 30 ms，是多线程的 0.99 倍。其中 6 ms 没有任何请求可以处理。',
    ]);
    is('第二关的说明', [says(1, same(1, 11)), says(1, '0,1,5;4,1,5;12,1,5;18,1,5'), says(1, '0,1,5;8,1,4;16,1,5;24,1,5')], [
        '请求 B 在单线程服务器中等待了 12 ms。多线程服务器缩短了这段等待，使它提前 10.5 ms 完成。',
        '请求 B 在单线程服务器中等待了 2 ms。多线程服务器缩短了这段等待，使它提前 1.7 ms 完成。',
        '请求 B 只查询 4 ms，不足 5 ms。',
    ]);
    is('第三关的说明', [says(2, same(1, 11)), says(2, same(1, 5)), says(2, same(1, 2)), says(2, spread)], [
        '多进程的开销合计 16 ms，它省去的等待却更多，因此用时 29.5 ms，少于单线程的 48 ms。',
        '多进程的开销合计 16 ms，它省去的等待却更多，因此用时 23.5 ms，少于单线程的 24 ms。',
        '多线程用时 6.9 ms，超过单线程 12 ms 的一半。四次查询合计 8 ms，能够重叠的等待有限。',
        '多线程用时 30.3 ms，超过单线程 30 ms 的一半。其中 6 ms 没有任何请求可以处理。',
    ]);
    is('第四关的说明', [says(3, same(1, 11)), says(3, '0,1,11;0,1,11;0,1,11;0,1,0'), says(3, '0,1,11;0,1,11;0,1,0;4,1,11'), says(3, '0,1,8;0,1,8;0,1,8;4,1,0'), says(3, '0,12,0;0,12,0;0,12,0;0,1,0'), says(3, '0,1,11;2,1,11;4,1,0;6,1,11')], [
        '四个请求之中，没有一个只需 1 ms 便能完成。',
        '请求 D 等待了 12.2 ms，然而 CPU 并非一直空闲，它在此期间工作了 3.4 ms。',
        '请求 C 等待了 2.2 ms，然而 CPU 并非一直空闲，它在此期间工作了 2.2 ms。',
        '请求 D 只等待了 5.2 ms，CPU 几乎一直空闲。此时一个线程完成查询，该请求随即得到执行。',
        '请求 D 等待了 36.6 ms，然而 CPU 并非一直空闲，它在此期间工作了 36.6 ms。',
        '请求 C 在 4 ms 到达时，线程池中还有空闲的线程，CPU 也处于空闲状态，该请求立即得到执行。',
    ]);

    /* four alike, all at once: how narrow the third level is */
    const alike: string[] = [];
    for (let cpu = 1; cpu <= LONGEST; cpu++) for (let db = 0; db <= LONGEST - cpu; db++) if (judge(2, unpack(same(cpu, db))).won) alike.push(`${cpu}+${db}`);
    is('第三关中四个相同的请求', alike, ['1+3', '1+4']);

    /* requests at random: every rule of the servers, and how far luck goes */
    const r = rand(7);
    const roll = (n: number) => Math.floor(r() * n);
    const won = [0, 0, 0, 0];
    const N = 40000;
    for (let n = 0; n < N; n++) {
        const all = [0, 1, 2, 3].map(i => {
            const cpu = 1 + roll(LONGEST);
            return { at: i ? roll(LATEST / STEP + 1) * STEP : 0, cpu, db: roll(LONGEST - cpu + 1) };
        });
        const text = pack(all);
        if (n < 2000)
            for (const k of KINDS) {
                const { rows, took, end } = serve(k, all);
                const other = slowly(k, all);
                if (took.some((x, i) => Math.abs(x + all[i].at - other[i]) > 0.001)) is(`${text} 在 ${k} 中的结束时刻`, took.map((x, i) => x + all[i].at), other);
                const on = rows.flat().filter(p => p.what === 'cpu' || p.what === 'cost').sort((a, b) => a.from - b.from);
                if (on.some((p, i) => i && p.from < on[i - 1].to - 1e-9)) is(`${text} 在 ${k} 中同时占用 CPU`, on, []);
                if (rows.some((row, i) => row[0].from !== all[i].at || row.some((p, j) => j && p.from !== row[j - 1].to))) is(`${text} 在 ${k} 中的间断`, rows, []);
                if (Math.abs(on.reduce((t, p) => t + p.to - p.from, 0) - all.reduce((t, q) => t + q.cpu + extra(k), 0)) > 1e-6 || !end) is(`${text} 在 ${k} 中的 CPU 时间`, on, []);
            }
        LEVELS.forEach((l, i) => {
            const j = judge(i, all);
            if (j.won) won[i]++;
            if (j.end > l.axis || j.says.length > 57 || !j.says) is(`第 ${i + 1} 关 ${text}`, [j.end, j.says.length, j.says], 'ok');
        });
        // Slower for everyone only where nobody had to wait.
        const [one] = judge(1, all.map(q => ({ ...q, cpu: Math.min(q.cpu, 7), db: Math.max(5, Math.min(q.db, LONGEST - Math.min(q.cpu, 7))) }))).runs;
        const j = judge(1, all.map(q => ({ ...q, cpu: Math.min(q.cpu, 7), db: Math.max(5, Math.min(q.db, LONGEST - Math.min(q.cpu, 7))) })));
        if (j.won !== one.waited.every(w => !w)) is(`第二关 ${text}`, [j.won, one.waited], '');
    }
    must(won.every(n => n / N < 0.001), `随机的请求过关过多：${won}`);
    is('说明与提示', LEVELS.flatMap(l => [l.learnt, ...l.hints]).filter(x => x.length > 57), []);
    is('最长的时间轴', [Math.max(...ends('0,12,0;24,12,0;24,12,0;24,12,0', 'single', 'thread', 'pool')) <= LEVELS[0].axis, ends('0,12,0;24,12,0;24,12,0;24,12,0', 'process')[0] <= LEVELS[2].axis], [true, true]);

    is('读回', pack(unpack(START)), START);
    is('错误的存档', pack(unpack('6,20,3;x,,2;99,2,40')), '0,12,0;0,1,2;24,2,10;0,1,0');
    is('计算与查询互相让出时间', [pack(set(unpack(same(4, 4)), 1, 'db', 11)), pack(set(unpack(same(1, 11)), 0, 'cpu', 5))], [`0,4,4;0,1,11;0,4,4;0,4,4`, '0,5,7;0,1,11;0,1,11;0,1,11']);
}
