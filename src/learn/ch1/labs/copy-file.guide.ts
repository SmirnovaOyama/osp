import type { GuideStep } from '../../types.ts';
import { BUFFER, COPY, judge, START } from './copy-file.sim.ts';

type Laid = Readonly<Record<string, string>>;
/** One program goes through all four levels, and what's told of it is the first disk it fails on. */
const tried = (level: number, d: Laid) => judge(level, d.copy ?? START);

const copying = (name: string, ...write: string[]) => [`out = creat("${name}");`, 'n = read(in);', 'while (n > 0) {', ...write, '  n = read(in);', '}'];
const program = (...lines: string[]) => ({ copy: lines.join('\n') });

export default [
    [
        { say: '照片有 150 KB，[[缓冲区|缓冲区是暂时存放数据的一块区域，读出的照片首先进入这里。图的左侧便是缓冲区。]]每次只能容纳 64 KB。执行之后，备份得到照片的哪一部分？', run: true, note: '一次读写只复制照片的前 64 KB' },
        {
            say: '[[n|n 是程序保存的一个数，等于最近一次读出的数量。「内存」一栏写着它的值。]] 记录每次读出的数量。照片的大小各不相同，n 等于多少时，照片必定已经读完？',
            pick: [['64', '第一次读出 64 KB 时，照片还剩 86 KB。'], ['22', '第二张磁盘上的照片有 480 KB，它的最后一段是 32 KB。'], ['0']],
            note: '读出 0 KB，表明照片已经读完',
        },
        {
            say: '[[CPU|CPU 是执行程序的部件。执行期间，行首的「CPU」标明它执行到哪一步。]] 由上至下执行一遍，只复制了一段。程序应当反复读写，直到照片读完，使整张照片都进入备份。',
            // All of it is there, with or without something after it, and it was the photograph that ended it, not a count.
            done: d => {
                const r = tried(0, d);
                const [head] = r.frames[r.frames.length - 1].files.find(f => f.name === COPY)?.data ?? [];
                return r.won || (r.frames.some(f => f.call.startsWith('read') && f.ret === 0) && head?.from === 0 && head.len >= r.photo);
            },
            such: program(...copying(COPY, `  write(out, ${BUFFER});`)),
            note: '程序反复读写，直到读出 0 KB',
            help: '`while` 的条件成立时，其中的步骤便反复执行，这几步构成一个循环。读出和写入都应当位于其中。',
        },
        {
            say: '最后一次只读出 22 KB，缓冲区的其余部分仍是上一次的数据。备份的末尾不应当多出这些数据。',
            note: '每次写入的数量等于实际读出的数量',
            help: '写入的数量不必固定为 64，`n` 记录着最近一次实际读出的数量。',
        },
    ],
    [
        { say: '上一关的程序依次在五张磁盘上执行，第二张磁盘上已有一份「备份」。执行之后，新的照片是否写入了磁盘？', run: true, note: '程序无法新建同名的文件，照片没有写入' },
        {
            say: '旧的「备份」使程序无法新建文件。第二张磁盘也应当得到完整的照片。',
            done: d => tried(1, d).won || tried(1, d).nth > 1,
            such: program(`unlink("${COPY}");`, ...copying(COPY, '  write(out, n);')),
            note: '旧文件删除之后，程序便能新建文件',
            help: '`unlink` 使磁盘上不再有这个文件，它应当在新建文件之前执行。',
        },
        {
            say: '再次执行之后，第三张磁盘写满，程序却仍然报告成功。它怎样才能得知空间不足？',
            pick: [['磁盘剩余 0 KB', '没有一步能够查明磁盘的剩余空间，程序无从得知这个数。'], ['实际数量小于 n'], ['n 小于 64', 'n 是读出的数量，照片的最后一段本来就只有 22 KB。']],
            note: '实际写入的数量不足，表明磁盘已满',
        },
        {
            say: '空间不足时，程序应当报告失败，磁盘上也不应当留下残缺的「备份」。',
            note: '程序如实报告失败，不留下残缺的文件',
            help: '`if` 的条件既写入一段，又比较实际数量，原来的写入因此不再需要。`exit(1);` 之后的步骤不再执行。',
        },
    ],
    [
        { say: '第一张磁盘剩余 70 KB，旧备份占用 75 KB，照片有 150 KB。执行之后，用户是否还有完整的备份？', run: true, note: '复制失败，旧备份也已经不存在' },
        {
            say: '程序在复制之前便删除了旧备份。它最早在何时才可以舍弃旧备份？',
            pick: [['写入第一段之后', '照片的其余 86 KB 能否写入，此时仍不可知。'], ['照片全部写入之后'], ['发现空间不足时', '复制此时已经失败，旧备份是用户仅有的一份。']],
            note: '新备份完整之后，旧备份才能舍弃',
        },
        {
            say: '旧备份占用「备份」这一名称，新的照片应当写入另一个文件。空间不足时，旧备份应当完好无损。',
            done: d => tried(2, d).won || tried(2, d).nth > 0,
            such: program(...copying('临时', '  if (write(out, n) < n) {', '    unlink("临时");', '    exit(1);', '  }')),
            note: '两个文件以不同的名称同时存在',
            help: '新建的文件可以名为「临时」。空间不足时，程序应当删除的残缺文件也是「临时」。',
        },
        {
            say: '程序报告成功，新的照片却仍然名为「临时」。照片全部写入之后，新文件应当取代旧的「备份」。',
            note: '改名使新备份取代旧备份',
            help: '`rename` 遇到同名的文件时，以新文件取代旧文件。重复停止，才表明照片已经全部写入。',
        },
    ],
    [
        { say: '断电可能发生在程序的任何两步之间。执行之后，「备份」变成了什么？', run: true, note: '改名之后断电，「备份」成为空文件' },
        {
            say: '写入的数据起初停留在[[内存|内存存放正在使用的数据，断电时其中的内容全部消失。图中浅色的部分仍在内存中。]]，稍后才到达磁盘。「备份」成为空文件，是由于哪一步过早？',
            pick: [['写入', '数据写入得再早，也仍然停留在内存中。'], ['改名'], ['新建文件', '新建「临时」并不改动旧的「备份」。']],
            note: '改名完成时，数据尚未到达磁盘',
        },
        {
            say: '任何时刻断电，磁盘上的「备份」都应当完整。它可以是旧的照片，也可以是新的照片。',
            note: '数据首先到达磁盘，新名称随后生效',
            help: '`fsync(out);` 一直等待，直到已经写入的数据全部到达磁盘。此后断电，这些数据不再丢失。',
        },
    ],
] satisfies GuideStep[][];
