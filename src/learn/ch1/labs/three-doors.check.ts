import type { Must } from '../../../../scripts/learn.ts';
import { oneOf, rand, shuffled } from '../../kit/rand.ts';
import { CAT, FRESH, POOL, SOURCE, WORDS, command, expand, logs, overnight, putBack, toBin, typed, type Card } from './three-doors.sim.ts';

export default function check(must: Must) {
    must(FRESH.dirs.length === 8 && logs(FRESH).length === 8 && FRESH.dirs.every(d => logs(FRESH).some(f => f.startsWith(`${d}/`))), '八个文件夹里应当各有一个日志');
    const run = (line: string) => command(FRESH, line.split(' '));
    const right = run('rm */ *.log');
    must(typed(['rm', '*/', '*.log']) === 'rm */*.log', `组成的命令是 ${typed(['rm', '*/', '*.log'])}`);
    must(!!right.clean && right.did === 8 && right.disk.files.length === FRESH.files.length - 8 && right.disk.files.includes(CAT), `rm */*.log 应当恰好删除 8 个日志，实际删除了 ${right.did} 个`);
    must(run('rm *.log').disk === FRESH && run('rm -r *.log').disk === FRESH, '*.log 只匹配当前目录，不应当匹配任何文件');
    must(run('rm */').disk.dirs.length === 8 && run('rm */').disk.files.length === FRESH.files.length, 'rm 不加 -r 时不应当删除文件夹');
    const star = run('rm *').disk;
    must(!star.files.includes(CAT) && !star.files.includes(SOURCE) && logs(star).length === 8, 'rm * 应当删除当前目录中的文件，并保留文件夹');
    must(run('rm -r *').disk.files.length === 0, 'rm -r * 应当删除全部文件');
    must(run('ls */ *.log').disk === FRESH && run('ls */ *.log').did === 8, 'ls 只显示名称，不应当删除文件');
    must(putBack(toBin(FRESH, CAT), CAT).files.join() === FRESH.files.join(), '文件恢复之后，磁盘应当与原来相同');

    must(command(run('rm 猫.jpg').disk, ['rm', '*']).why.startsWith(`${SOURCE} 已被删除`), '猫的照片先前已被删除时，提示应当写明这次删除的文件');
    must(!command(right.disk, ['rm', '*.log']).why.includes('日志都在'), '日志全部删除之后，提示不应当再说日志在下一级文件夹中');
    must(putBack({ dirs: [], files: [], bin: ['照片/相机.log'] }, '照片/相机.log').dirs.join() === '照片', '文件恢复之后，它所在的文件夹也应当恢复');

    const r = rand(11);
    const lines = new Set<string>();
    for (let n = 0; n < 3000; n++) {
        const words = Array.from({ length: 1 + Math.floor(r() * 4) }, () => oneOf(r, WORDS));
        const t = command(FRESH, words);
        const only = t.disk.dirs.length === 8 && logs(t.disk).length === 0 && t.disk.files.length === FRESH.files.length - 8;
        must(!!t.clean === only, `「${typed(words)}」的判定结果是 ${t.clean}`);
        must(words[0] === 'rm' || t.disk === FRESH, `「${typed(words)}」不应当删除文件`);
        if (t.clean) lines.add(typed(words));
    }
    must(lines.has('rm */*.log') && [...lines].every(l => l.includes('*/*.log')), `能够恰好删除全部日志的命令：${[...lines].join('；')}`);
    must(expand(FRESH, '*/*').length === 16, '每个文件夹里有两个文件');

    // Every sheet there is: the three steps in their order, begun and ended.
    const walk = (sheet: Card[]) => {
        const night = overnight(sheet, FRESH);
        const end = sheet.indexOf('END');
        const good = end >= 0 && sheet.slice(0, end).join() === 'JOB,COMPILE,RUN,PRINT';
        must(night.done === good, `${sheet.join(' ')} 的判定结果是 ${night.done}`);
        must(night.lines.length <= 6, `${sheet.join(' ')} 的运行记录过长`);
        POOL.filter(c => !sheet.includes(c)).forEach(c => walk([...sheet, c]));
    };
    walk([]);
    const sheet: Card[] = ['JOB', 'COMPILE', 'RUN', 'PRINT', 'END'];
    must(!overnight(sheet, star).done, '源程序已被删除，编译不应当成功');
    must(shuffled(POOL, r).length === 6, '作业语句应当有六条');
}
