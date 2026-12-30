import type { Must } from '../../../../scripts/learn.ts';
import { rand } from '../../kit/rand.ts';
import { PIPELINE, STATEMENTS, path, ring, run, stands, works, type Edge, type Plan } from './precedence.sim.ts';

export default function check(must: Must) {
    must(PIPELINE.need.length === 12, `流水线应当有 12 支箭头，实际有 ${PIPELINE.need.length} 支`);
    const s = run(STATEMENTS, STATEMENTS.need);
    must(s.exact && s.stop === 3 && s.start.S1 === 0 && s.start.S2 === 0, `四条语句应当在 3 步内完成，实际用了 ${s.stop} 步`);
    const p = run(PIPELINE, PIPELINE.need);
    must(p.exact && p.stop === 5, `流水线应当在 5 步内完成，实际用了 ${p.stop} 步`);
    must(['输入 3', '计算 2', '打印 1'].every(t => stands(p, t, 2) === 'at it'), '第 3 步应当有三个事件同时进行');
    // What the sentences say of S1 to S4 is what the statements work out.
    must(works('S3', () => true).asks === 'c = 3 + 6' && works('S4', () => true).asks === 'd = 9 + 6' && works('S3', t => t === 'S1').asks === 'c = 3 + ?', '四条语句的算式有误');

    const all = (plan: Plan): Edge[] => plan.tasks.flatMap(a => plan.tasks.filter(b => b !== a).map((b): Edge => [a, b]));
    for (const plan of [STATEMENTS, PIPELINE]) {
        // Left out, any one of them shows; and one too many is told for what it is.
        for (const gone of plan.need) {
            const r = run(plan, plan.need.filter(e => e !== gone));
            must(!!r.early && !r.exact, `前趋图缺少 ${gone.join('→')}，程序没有发现`);
        }
        for (const more of all(plan).filter(e => !plan.need.some(n => n[0] === e[0] && n[1] === e[1]))) {
            const r = run(plan, [...plan.need, more]);
            const back = !!path(plan.need, more[1], more[0]);
            must(back === !!r.ring && !r.exact, `程序误判了 ${more.join('→')} 是否构成环路`);
            if (!back) must(r.spare.length + r.idle.length === 1 && !r.early, `程序误判了多余的箭头 ${more.join('→')}`);
        }
        const r = rand(7);
        for (let i = 0; i < 600; i++) {
            const some = all(plan).filter(() => r() < 0.12 + (i % 5) * 0.05);
            const x = run(plan, some);
            const round = ring(plan, some);
            must(!!round === !!x.ring, '程序没有正确识别环路');
            if (round) must(round[0] === round[round.length - 1] && round.slice(1).every((t, n) => some.some(e => e[0] === round[n] && e[1] === t)), '程序给出的环路不完整');
            const holds = plan.need.every(e => path(some, e[0], e[1]));
            if (!round) must(holds === !x.early, holds ? '前趋关系已经完整，程序仍然报告某个事件过早开始' : '某个事件过早开始，程序没有发现');
            if (x.early) must(x.start[x.early[1]] === x.stop && x.end[x.early[0]] > x.stop, '执行停止的时刻不是该事件过早开始的时刻');
        }
    }
}
