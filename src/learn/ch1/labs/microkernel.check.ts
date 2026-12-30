import type { Must } from '../../../../scripts/learn.ts';
import { ALL, CORE, DISK, FILE, SERVICES, kernelSize, reached, trip } from './microkernel.sim.ts';

export default function check(must: Must) {
    must(ALL === 62 && CORE === 8, `全部服务都在内核中时，内核应当有 62 千行，实际是 ${ALL} 千行`);
    const fine = SERVICES.map(() => false);
    const x = [25, 75, 125] as const;
    const want = [2, 4, 6, 8];
    const small: string[] = [];
    for (let n = 0; n < 1 << SERVICES.length; n++) {
        const out = SERVICES.map((_, i) => !!(n & (1 << i)));
        const t = trip(out, fine, x);
        const cost = want[(out[FILE] ? 2 : 0) + (out[DISK] ? 1 : 0)];
        must(t.ok && t.crossings.length === cost, `文件服务在${out[FILE] ? '用户态' : '内核态'}、磁盘驱动在${out[DISK] ? '用户态' : '内核态'}时，CPU 切换了 ${t.crossings.length} 次`);
        if (kernelSize(out) <= 20 && t.crossings.length <= 4) small.push(out.map(Number).join(''));
        // It only ever goes on, stops at each crossing, and gets there in time.
        let was = 0;
        for (let ms = 0; ms <= t.ms + 1; ms += 7) {
            const now = reached(t, ms);
            must(now >= was && now <= t.length, `线条在 ${ms} ms 时后退了`);
            was = now;
        }
        must(Math.abs(reached(t, t.ms) - t.length) < 0.01, '规定的时间结束时，线条应当到达终点');
        // Someone who's down answers nobody, and the client still hears of it.
        for (const i of [FILE, DISK]) {
            const lost = trip(out, fine.map((_, k) => k === i), x);
            const back = lost.way[lost.way.length - 1];
            must(!lost.ok && lost.crossings.length % 2 === 0 && back.x === x[0] - 9, '服务出错之后，客户应当收到应答');
            must(lost.crossings.length === (i === FILE ? 2 : out[FILE] ? 6 : 2), `有服务停止运行时，CPU 切换了 ${lost.crossings.length} 次`);
        }
    }
    must(small.join() === '01111', `内核不超过 20 千行并且切换不超过 4 次的安排是 ${small}`);
}
