import type { Must } from '../../../../scripts/learn.ts';
import { FILES, FITS, SIZE, call, clean, copied, owned, sizeOf, start, type Disk, type State, type Thing, type Verb } from './copy-file.sim.ts';

type Step = [Verb, Thing | null];
const EVERY: Step[] = (Object.keys(FITS) as Verb[]).flatMap((v): Step[] => (FITS[v].length ? FITS[v].map((t): Step => [v, t]) : [[v, null]]));
const go = (disk: Disk, steps: Step[]) => steps.reduce((s, [v, t]) => call(s, v, t), start(disk));

const ASK: Step[] = [['write', 'screen'], ['read', 'keys']];
const READY: Step[] = [...ASK, ['open', 'src'], ['creat', 'out'], ['alloc', 'memory']];
const COPY: Step[] = [...READY, ['read', 'src'], ['close', 'src'], ['write', 'out'], ['close', 'out'], ['write', 'screen'], ['exit0', null]];

/** Fewest calls from the start to where `goal` holds, trying every order there is. */
function fewest(disk: Disk, goal: (s: State) => boolean, keep: (s: State) => boolean, deep: number) {
    let now = [start(disk)];
    const seen = new Set<string>();
    for (let n = 0; n <= deep; n++) {
        if (now.some(goal)) return n;
        const next: State[] = [];
        for (const s of now) {
            for (const [v, t] of EVERY) {
                const to = call(s, v, t);
                if (to === s || !keep(to)) continue;
                const key = JSON.stringify({ ...to, calls: 0 });
                if (!seen.has(key)) {
                    seen.add(key);
                    next.push(to);
                }
            }
        }
        now = next;
    }
    return NaN;
}

export default function check(must: Must) {
    const s = go('plain', COPY);
    must(clean(s) && s.calls.length === 11, `标准的次序应当进行 11 次调用，并且没有失误，实际得到 ${s.calls.length} 次，${s.calls.find(c => c.bad)?.says}`);
    const early: Step[] = [['alloc', 'memory'], ...COPY.filter(([v]) => v !== 'alloc')];
    must(clean(go('plain', early)), '程序先申请缓冲区再打开文件，这一次序也应当正确');
    must(!clean(go('plain', COPY.filter(([v, t]) => !(v === 'close' && t === 'src')))), '程序没有关闭文件就退出，不应当判为没有失误');

    const good = (x: State) => x.calls.every(c => !c.bad);
    must(fewest('plain', clean, good, 12) === 11, '磁盘正常时，最少的调用次数应当是 11 次');
    must(fewest('same', clean, good, 13) === 12, '磁盘上有同名文件时，最少的调用次数应当是 12 次，其中多一次删除');
    must(fewest('full', owned, x => x.calls.filter(c => c.bad).length <= 1, 10) === 9, '磁盘写满时，程序最少用 9 次调用报告错误并退出');
    must(Number.isNaN(fewest('full', copied, good, 14)), '磁盘空间不足时，复制不应当成功');

    const same = go('same', READY);
    must(same.calls[3].failed && same.files.out.holds?.[0] === 'old', '磁盘上已有同名文件时，creat 应当失败，旧文件应当保持不变');
    const again: Step[] = [['unlink', 'out'], ['creat', 'out'], ...COPY.slice(5)];
    must(copied([...again].reduce((x, [v, t]) => call(x, v, t), same)), '程序删除旧文件之后再创建新文件，复制应当成功');

    const full = go('full', COPY.slice(0, 8));
    must(full.noRoom && full.calls[7].failed && sizeOf(full.files.out) === SIZE / 2 && full.room === 0, '磁盘空间不足时，write 应当失败，并且只写入一半');
    must(!owned(call(full, 'exit1', null)) && !owned(call(call(full, 'write', 'screen'), 'exit0', null)) && owned(call(call(full, 'write', 'screen'), 'exit1', null)), '程序应当先报告错误，并且退出码不应当为 0');
    const gone = go('full', [...COPY.slice(0, 8), ['unlink', 'src'], ['write', 'screen'], ['exit1', null]]);
    must(gone.told === 'full' && gone.exit === 1 && !owned(gone), '程序删除了用户的原图，即使报告了错误，也不应当判为妥善处理');

    for (const [steps, why] of [
        [[['open', 'src']], '程序没有文件名就打开文件'],
        [[...ASK, ['read', 'src']], '程序没有打开文件就读取'],
        [[...ASK, ['open', 'src'], ['read', 'src']], '程序没有缓冲区就读取'],
        [[...ASK, ['alloc', 'memory'], ['write', 'out']], '程序没有创建文件就写入'],
        [[...READY, ['write', 'src']], '程序向只读的文件写入数据'],
    ] as [Step[], string][]) {
        const x = go('plain', steps);
        must(x.calls[x.calls.length - 1].failed, `${why}，内核应当返回错误`);
    }
    const zeros = go('plain', [...READY, ['write', 'out']]);
    must(!zeros.calls[5].failed && zeros.calls[5].bad && zeros.files.out.holds?.[0] === 'zero', '程序没有读取就写入，内核不报告错误，写入的内容应当是 0');

    const old = [...ASK, ['open', 'out'], ['alloc', 'memory'], ['read', 'out'], ['close', 'out'], ['unlink', 'out'], ['creat', 'out'], ['write', 'out']] as Step[];
    must(go('same', old).calls[8].says.includes('不是用户要的那张'), '缓冲区中存放着旧的图片，说明不应当称其内容全部是 0');
    const told = go('same', [...ASK, ['creat', 'out'], ['write', 'screen'], ['exit1', null]]);
    must(!told.calls[4].bad && !owned(told), '磁盘上有同名文件时，程序可以报告错误并退出，但这不应当判为磁盘写满');

    let seed = 7;
    const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let game = 0; game < 400; game++) {
        let x = start((['plain', 'same', 'full'] as const)[game % 3]);
        const whole = x.room + FILES.reduce((n, f) => n + sizeOf(x.files[f]), 0);
        for (let i = 0; i < 40; i++) {
            const [v, t] = EVERY[r(EVERY.length - (i < 30 ? 2 : 0))];
            const was = x;
            x = call(x, v, t);
            must(x.calls.length === was.calls.length + (was.exit === null ? 1 : 0), '程序退出之前，每次调用都应当进入一次内核；程序退出之后，调用不应当再进入内核');
            must(x.room >= 0 && x.room + FILES.reduce((n, f) => n + sizeOf(x.files[f]), 0) === whole, `磁盘空间的总量前后不一致：${x.calls.map(c => c.text)}`);
            const fds = FILES.flatMap(f => x.files[f].open?.fd ?? []);
            must(new Set(fds).size === fds.length && FILES.every(f => !x.files[f].open || x.files[f].holds), '两个文件使用了同一个文件号，或者不存在的文件处于打开状态');
            must(!x.calls[x.calls.length - 1].failed || (JSON.stringify(x.files) === JSON.stringify(was.files) || x.noRoom), '失败的调用不应当改动文件');
        }
    }
}
