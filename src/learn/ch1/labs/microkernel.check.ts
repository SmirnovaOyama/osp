import type { Must } from '../../../../scripts/learn.ts';
import keys from './microkernel.key.ts';
import { ALL, BLOCKS, columns, FILE, isPlan, kernelSize, LEVELS, mates, move, perAsk, perFetch, ROOM, run, SERVICES, START, tidy } from './microkernel.sim.ts';

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const each = (r: ReturnType<typeof run>) => r.frames[r.frames.length - 1].crossed / BLOCKS;

    /* every plan there is: the kernel and five services make 203 */
    const plans = [...new Set(Array.from({ length: 6 ** 5 }, (_, n) => tidy(n.toString(6).padStart(5, '0'))))];
    is('布局的种数', [plans.length, plans.every(isPlan), ALL], [203, true, 62]);
    is('第一关的解法', plans.filter(p => run(0, p).won), ['01234', '01233', '01232', '01223', '01222'].sort((a, b) => plans.indexOf(a) - plans.indexOf(b)));
    is('第二关的解法', plans.filter(p => run(1, p).won), ['11234']);
    const third = plans.flatMap(p => Array.from({ length: 64 }, (_, n) => [p, 1 + (n >> 3), 1 + (n & 7)] as const)).filter(([p, a, b]) => run(2, p, a, b).won);
    is('第三关的解法', [third.length, third.every(([p, a, b]) => a === 4 && b === 4 && mates(p, 1).length === 1 && !p.includes('0'))], [15, true]);

    /* the crossings, one block at a time, in the order everybody learns them */
    is('每块的切换', ['00000', '01000', '10000', '12000', '11000'].map(p => perAsk(p) + perFetch(p)), [2, 4, 6, 8, 4]);
    is('各项服务分开', each(run(1, '12345')), 8);
    is('只有磁盘成批', each(run(2, '12345', 1, 4)), 5);
    is('只有客户成批', each(run(2, '12345', 4, 1)), 5);
    is('两段都成批', each(run(2, '12345', 4, 4)), 2);

    is('全部在内核', run(0, START).says, '磁盘驱动在内核中崩溃，破坏了内核的内存，整个系统停止运行，客户只读到 4 块。');
    is('只移出磁盘驱动', run(0, '01000').says, '每块只切换 4 次，然而内核有 48 千行，超过了 18 千行的限度。');
    is('第一关便合并', run(0, '11200').says, '磁盘驱动崩溃，同一进程中的文件服务也随之终止，丢失了已打开文件的记录，客户只读到 4 块。');
    is('五项合为一个进程', run(1, '11111').says, '网络协议崩溃，同一进程中的文件服务也随之终止，丢失了已打开文件的记录，客户只读到 2 块。');
    is('网络与存储合并', run(1, '11223').says, '网络协议崩溃，同一进程中的虚拟存储器也随之终止。');
    is('全部分开', run(1, '12345').says, '客户请求 8 次，每次切换 4 次；文件服务请求磁盘 8 次，每次切换 4 次。平均每块切换 8 次。');
    is('上一关的布局', [run(1, '01234').says, run(2, '11234').says], ['每块只切换 4 次，然而内核有 18 千行，超过了 8 千行的限度。', '磁盘驱动崩溃，同一进程中的文件服务也随之终止，丢失了已打开文件的记录，客户只读到 4 块。']);
    is('只有磁盘成批的说明', run(2, '12345', 1, 4).says, '客户请求 8 次，每次切换 4 次；文件服务请求磁盘 2 次，每次切换 4 次。平均每块切换 5 次。');
    is('预读 8 块', run(2, '12345', 1, 8).says, `缓冲区只有 ${ROOM} 格。第 5 块覆盖了第 1 块，而客户尚未取得第 1 块，读取因此失败。`);
    is('两段没有对齐', run(2, '12345', 3, 4).says, `缓冲区只有 ${ROOM} 格。第 8 块覆盖了第 4 块，而客户尚未取得第 4 块，读取因此失败。`);

    /* the answers shown to whoever asks, and what they say of them and of others */
    const lay = keys.map((k): { plan: string; ask?: string; ahead?: string } => k.lay);
    is('答案', lay.map((l, i) => isPlan(l.plan) && run(i, l.plan, Number(l.ask ?? 1), Number(l.ahead ?? 1)).won), [true, true, true]);
    is('解析：内核的大小', [START, lay[0].plan, '12300', lay[1].plan].map(kernelSize), [62, 18, 18, 8]);
    is('解析：两次往返各自的切换', [lay[0].plan, lay[1].plan, lay[2].plan].map(p => [perAsk(p), perFetch(p)]), [[2, 2], [4, 0], [4, 4]]);
    const over = Array.from({ length: 64 }, (_, n) => [1 + (n >> 3), 1 + (n & 7)]).filter(([a, b]) => a > ROOM || b > ROOM);
    is('解析：数目超过 4', over.filter(([a, b]) => !run(2, lay[2].plan, a, b).says.startsWith('缓冲区只有 4 格')), []);

    /* whatever is chosen, a run ends, and holds together on the way */
    for (const [level] of LEVELS.entries())
        for (const p of plans)
            for (let n = 0; n < (LEVELS[level].groups ? 64 : 1); n++) {
                const [a, b] = LEVELS[level].groups ? [1 + (n >> 3), 1 + (n & 7)] : [1, 1];
                const r = run(level, p, a, b);
                const [asks, fetches] = [Math.ceil(BLOCKS / a), Math.ceil(BLOCKS / b)];
                const last = r.frames[r.frames.length - 1];
                must(r.says.length <= 57 && r.frames.length <= 100, `说明过长或者执行过长：${r.says}，${r.frames.length} 帧`);
                must(r.frames.every(f => f.held.length <= ROOM && f.upto < f.path.length && f.got <= f.fetched), `${p} 的执行前后矛盾`);
                if (last.got === BLOCKS) must(last.crossed === asks * perAsk(p) + fetches * perFetch(p), `${p}、${a}、${b} 的切换次数为 ${last.crossed}`);
                must(!r.won || (kernelSize(p) <= LEVELS[level].size && last.got === BLOCKS), `${p} 不应过关`);
            }
    for (const p of plans) {
        const at = columns(p);
        is(`${p} 的各列`, [...at].sort(), [0, 1, 2, 3, 4]);
        // Those of one process stand side by side, and the file service comes first.
        for (const i of SERVICES.keys()) if (p[i] !== '0') is(`${p} 的进程`, Math.max(...mates(p, i).map(m => at[m])) - Math.min(...mates(p, i).map(m => at[m])), mates(p, i).length - 1);
        must(at[FILE] === 0, `${p} 中文件服务不在首列`);
    }
    is('移动', [move('00000', 1, 'alone'), move('01000', 0, 1), move('11000', 0, 'alone'), move('11000', 1, 'kernel'), move('12000', 0, 'alone')], ['01000', '11000', '12000', '10000', '12000']);
    for (const l of LEVELS) for (const x of [l.learnt, ...l.hints]) must(x.length <= 57, `文字过长：${x}`);
}
