import type { Must } from '../../../../scripts/learn.ts';
import { between, rand } from '../../kit/rand.ts';
import { A, B, FRESH, FREE, OWNERS, SIZE, SYSTEM, alsoIn, inside, last, own, ownerOf, readOut, says, write, type Bounds } from './bounds.sim.ts';

export default function check(must: Must) {
    must(OWNERS.every((o, i) => o.from === (i ? last(OWNERS[i - 1]) + 1 : 0)) && last(FREE) === SIZE - 1, '四段内存应当首尾相接');
    must(own(A).join() === '4,9' && own(B).join() === '10,15', `程序甲应当占用 4～9，程序乙应当占用 10～15，实际得到 ${own(A)}、${own(B)}`);

    const hurt = write(FRESH, A, 15, '霞');
    must(hurt.outcome === 'harm' && says(hurt.cells, B) === '柳绿更带朝霞', `检查关闭时，程序乙的数据应当被改写，实际得到 ${says(hurt.cells, B)}`);
    const held = write(FRESH, A, 15, '霞', own(A));
    must(held.outcome === 'trap' && held.cells === FRESH, '检查启用时，硬件应当拦截同样的一次写操作，内存应当保持不变');
    must(write(FRESH, A, 0, '霞').outcome === 'dead', '程序改写系统的内存之后，系统应当停止运行');

    must(readOut(B, own(A)).trap === 10, '界限属于程序甲时，硬件应当在程序乙的第一个地址处拦截它');
    must(readOut(B, [10, 14]).trap === 15 && readOut(B, [11, 15]).trap === 10, '上界和下界都应当包含在允许的范围之内');
    must(readOut(B, own(B)).reads.length === 6 && !alsoIn(B, own(B)).length, '界限正确时，程序乙应当读出六个字，界限也不应当包含其他内存');
    must(alsoIn(B, [4, 15]).join() === [A].join() && alsoIn(B, [3, 16]).length === 3, '界限过宽时，结果应当列出界限所包含的其他内存');

    const r = rand(5);
    for (let n = 0; n < 400; n++) {
        const low = between(r, 0, SIZE - 1);
        const bounds: Bounds = [low, between(r, low, SIZE - 1)];
        const at = between(r, 0, SIZE - 1);
        const who = r() < 0.5 ? A : B;
        const w = write(FRESH, who, at, '月', bounds);
        const changed = w.cells.flatMap((c, i) => (c === FRESH[i] ? [] : [i]));
        must(changed.every(i => i === at && inside(i, bounds)), `界限 ${bounds} 之外的地址 ${changed} 被改写`);
        must((w.outcome === 'trap') === (at < bounds[0] || at > bounds[1]), `界限 ${bounds}，地址 ${at}，结果却是 ${w.outcome}`);
        must((w.outcome === 'dead') === (w.outcome !== 'trap' && ownerOf(at) === SYSTEM), `地址 ${at} 的结果却是 ${w.outcome}`);
        const whole = readOut(who, bounds);
        must((whole.trap === undefined) === (bounds[0] <= who.from && bounds[1] >= last(who)), `界限 ${bounds}，程序${who.name}读出 ${whole.reads}`);
    }
}
