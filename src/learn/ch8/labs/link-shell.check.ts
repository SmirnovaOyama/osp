import type { Must } from '../../../../scripts/learn.ts';
import keys from './link-shell.key.ts';
import { judge, LEVELS, SIZE } from './link-shell.sim.ts';

/** How wide it is set, in Chinese characters. */
const wide = (t: string) => [...t.replace(/`/g, '')].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);

export default function check(must: Must) {
    const is = (what: string, got: unknown, want: unknown) => must(JSON.stringify(got) === JSON.stringify(want), `${what}：结果为 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`);
    const tried = (level: number, ...lines: string[]) => {
        const v = judge(level, lines);
        must(wide(v.says ?? '') <= 57, `关 ${level + 1}：说明过长：${v.says}`);
        must(v.runs.reduce((n, r) => n + r.len, 0) === v.used && v.used <= SIZE, `关 ${level + 1}：盘块的数目不符：${lines.join('；')}`);
        return v;
    };
    const ends = (level: number, ...lines: string[]) => {
        const v = tried(level, ...lines);
        return v.won ? 'won' : v.says;
    };
    const printed = (level: number, ...lines: string[]) => tried(level, ...lines).turns.pop()!.says.map(l => (typeof l === 'string' ? l : 'row' in l ? l.row.join(' ') : l.text));

    /* the answers shown to whoever asks, and what their reasons say */
    is('答案', keys.map(({ lay }: { lay: Record<string, string> }, i) => ends(i, ...lay[i].split('\n'))), ['won', 'won', 'won', 'won']);
    is('答案 2：编号与链接数', printed(1, ...keys[1].lay['1'].split('\n')), ['14 -rw-r--r-- 1 甲 9246 论文', '12 -rw-r--r-- 1 甲 9236 /归档/旧稿']);
    is('答案 3：链接通向自己', ends(2, 'ln -s 论文 桌面/论文'), '桌面的「论文」已经建立，系统却无法打开它。');
    is('答案 4：剩余的盘块', [SIZE - judge(3, []).used, judge(3, ['kill 57', 'kill 63', 'cp /proc/41/fd/3 论文', 'kill 41']).used - judge(3, ['kill 57', 'kill 63', 'kill 41']).used], [6, 10]);

    /* one: the space comes back with the last name */
    is('关 1：编号与链接数', printed(0, 'ls -li . /归档'), ['.：', '12 -rw-r--r-- 2 甲 14336 录像', '17 -rw-r--r-- 1 甲 7168 照片', '13 -rw-r--r-- 1 甲 10 论文', '/归档：', '12 -rw-r--r-- 2 甲 14336 会议', '15 -rw-r--r-- 1 甲 14336 讲座']);
    is('关 1：磁盘已满', printed(0), ['cp：不能复制「/相机/照片」：设备上没有空间']);
    is('关 1：只删除一个名称', ends(0, 'rm 录像'), '「录像」这个名称已经消失，它的 14 个盘块却仍被占用。');
    is('关 1：空间没有增加', [judge(0, []).used, judge(0, ['rm 录像']).used, judge(0, ['rm 录像 /归档/会议']).used], [40, 40, 26]);
    is('关 1：删错了文件', ends(0, 'rm 录像', 'rm /归档/讲座', 'cp /相机/照片 .'), '「讲座」是另一个文件，它的内容已经无法取回。');
    is('关 1：全部删除', ends(0, 'rm /归档/* 录像', 'cp /相机/照片 .'), '「讲座」是另一个文件，它的内容已经无法取回。');
    is('关 1：查找编号', printed(0, 'find / -inum 12'), ['/归档/会议', '/甲/录像']);
    for (const way of [['rm 录像', 'rm /归档/会议', 'cp /相机/照片 .'], ['cp /相机/照片 .', 'rm /归档/会议 录像', 'cp /相机/照片 .'], ['truncate -s 0 录像', 'cp /相机/照片 .'], ['cd /归档', 'rm 会议 ../甲/录像', 'cp /相机/照片 照片']]) is(`关 1：${way.join('；')}`, ends(0, ...way), 'won');

    /* two: two names aren't two files */
    is('关 2：直接改写', ends(1, 'echo 第三章 >> 论文'), '归档中的「旧稿」也随之改变，它已经不是原来的文字。');
    is('关 2：两个名称通向同一文件', printed(1, 'cp 论文 /归档/旧稿'), ['cp：不能复制「论文」：二者是同一个文件']);
    is('关 2：无权删除', printed(1, 'rm /归档/旧稿'), ['rm：不能删除「/归档/旧稿」：权限不够']);
    is('关 2：删去名称', ends(1, 'rm 论文'), '「论文」这个名称已经消失，「旧稿」仍能读出全文。');
    is('关 2：只剩一行', ends(1, 'rm 论文', 'echo 第三章 >> 论文'), '「旧稿」没有改变，「论文」却失去了原有的内容。');
    for (const way of [['cp 论文 新稿', 'mv 新稿 论文', 'echo 第三章 >> 论文'], ['cp 论文 新稿', 'echo 第三章 >> 新稿', 'mv 新稿 论文'], ['rm 论文', 'cp /归档/旧稿 论文', 'echo 第三章 >> 论文']]) is(`关 2：${way.join('；')}`, ends(1, ...way), 'won');

    /* three: a link that follows the name */
    is('关 3：编辑器', printed(2, 'save', 'cat 论文'), ['第 2 稿', '（9216 字节，不是文字）']);
    is('关 3：编号改变', [printed(2, 'ls -i 论文'), printed(2, 'save', 'ls -i 论文')], [['12 论文'], ['16 论文']]);
    is('关 3：硬链接', [ends(2, 'ln 论文 桌面/论文'), ends(2, 'ln 论文 桌面/论文', 'save', 'save')], ['桌面的「论文」与原文一致，编辑器还没有保存新稿。', '编辑器已经保存第 3 稿，桌面的「论文」仍是第 1 稿。']);
    is('关 3：副本', ends(2, 'save', 'cp 论文 桌面/'), '桌面的「论文」现在是第 2 稿，编辑器再次保存以后，它又会成为旧稿。');
    is('关 3：链接通向自身', [ends(2, 'ln -s 论文 桌面/论文'), printed(2, 'ln -s 论文 桌面/论文', 'cat 桌面/论文')], ['桌面的「论文」已经建立，系统却无法打开它。', ['cat：不能读取「桌面/论文」：符号链接的层数过多']]);
    for (const way of [['ln -s ../论文 桌面/论文', 'save'], ['ln -s /甲/论文 桌面', 'save'], ['cd 桌面', 'ln -s ../论文', 'save'], ['save', 'ln -s /甲/论文 桌面/论文'], ['rm -r 桌面', 'ln -s . 桌面', 'save']]) is(`关 3：${way.join('；')}`, ends(2, ...way), 'won');

    /* four: a file without a name */
    is('关 4：没有名称', [printed(3), printed(3, 'ls'), judge(3, []).used], [[], [], 34]);
    is('关 4：打开文件的进程', printed(3, 'lsof'), ['命令 进程 描述符 文件', 'editor 41 3 /甲/论文（已删除）', 'server 57 3 /甲/日志（已删除）', 'tail 63 3 /甲/日志（已删除）']);
    is('关 4：没有空间', ends(3, 'cat /proc/41/fd/3 > 论文'), '磁盘已经写满，取回的文件并不完整。');
    is('关 4：终止编辑器', ends(3, 'kill 41'), 'editor 已经终止，论文的盘块随之收回，全文无法取回。');
    is('关 4：只终止一个进程', [ends(3, 'kill 57'), judge(3, ['kill 57']).used, judge(3, ['kill 57 63']).used], ['一个进程已经终止，日志的 22 个盘块却仍未收回。', 34, 12]);
    for (const way of [['kill 57 63', 'cat /proc/41/fd/3 > 论文'], ['kill 63', 'kill 57', 'cp /proc/41/fd/3 论文'], ['cp /proc/41/fd/3 论文', 'kill 57 63', 'cp /proc/41/fd/3 论文', 'kill 41']]) is(`关 4：${way.join('；')}`, ends(3, ...way), 'won');

    /* whoever only tries commands gets nowhere: every two of them, one after the other */
    const PLAIN = [
        ['ls', 'df', 'cp /相机/照片 .', 'cp /相机/照片 录像', 'rm 录像', 'rm 论文', 'rm /归档/会议', 'rm /归档/讲座', 'rm /归档/*', 'rm *', 'mv 录像 /相机', 'cp 录像 /相机'],
        ['ls', 'cat 论文', 'cp 论文 新稿', 'cp 论文 /归档/旧稿', 'cp /归档/旧稿 论文', 'mv 新稿 论文', 'mv 论文 新稿', 'rm 论文', 'rm /归档/旧稿', 'echo 第三章 >> 论文', 'echo 第三章 > 论文', 'echo 第三章 >> 新稿', 'ln 论文 新稿'],
        ['ls', 'save', 'cp 论文 桌面/论文', 'cp 论文 桌面', 'ln 论文 桌面/论文', 'ln 论文 桌面', 'ln -s 论文 桌面/论文', 'ln -s 论文 桌面', 'ln -s 桌面/论文 论文', 'mv 论文 桌面', 'cd 桌面', 'ln -s ../论文 桌面/论文'],
        ['ls', 'ps', 'lsof', 'df', 'kill 41', 'kill 57', 'kill 63', 'cat /proc/41/fd/3', 'cat /proc/41/fd/3 > 论文', 'cat /proc/57/fd/3 > 论文', 'cp /proc/41/fd/3 论文', 'rm 论文'],
    ];
    const short = PLAIN.map((all, i) => all.flatMap(a => all.map(b => [a, b])).filter(two => judge(i, two).won).length);
    is('两条命令便过关的组合', short, [0, 0, 2, 0]);

    must(LEVELS.every(l => wide(l.title) <= 23 && [l.learnt, ...l.hints].every(t => wide(t) <= 57)), `文字过长：${LEVELS.flatMap(l => [l.title, l.learnt, ...l.hints]).filter(t => wide(t) > 57).join(' / ')}`);
}
