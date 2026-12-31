import type { GuideStep } from '../../types.ts';
import { look } from '../../lang/unix.ts';
import { judge } from './link-shell.sim.ts';

type Drafts = Readonly<Record<string, string>>;
/** What has come of everything typed on a level. */
const typed = (level: number, d: Drafts) => judge(level, (d[level] ?? '').split('\n').filter(Boolean));
const lines = (level: number, ...all: string[]) => ({ [level]: all.join('\n') });
/** Whether some answer of the system had all of these words in one line. */
const read = (r: ReturnType<typeof judge>, ...words: string[]) =>
    r.turns.some(t =>
        t.says.some(l => {
            const text = typeof l === 'string' ? l : 'row' in l ? l.row.join(' ') : l.text;
            return words.every(w => text.includes(w));
        }),
    );
const DESK = '/甲/桌面/论文';

export default [
    [
        {
            say: '照片需要 12 个[[盘块|盘块是磁盘存取的最小单位，每个文件占用整数个盘块。]]，磁盘却已全部占用。`rm 录像` 删除录像之后，磁盘空出多少盘块？',
            done: d => !look(typed(0, d).s, '/甲/录像'),
            such: lines(0, 'rm 录像'),
            note: '录像已经删除，磁盘却没有空出任何盘块',
        },
        {
            say: '图中 12 号文件的链接数由 2 变为 1。链接数表示什么？',
            pick: [['文件占用的盘块数', '12 号文件始终占用 14 个盘块，它的链接数却已经改变。'], ['通向文件的名称数'], ['打开文件的次数', '没有程序打开录像，它的链接数却仍然是 1。']],
            note: '还有一个名称通向 12 号文件',
        },
        {
            say: '12 是文件的编号，同一个文件的全部名称都对应这一编号。怎样查出其余的名称？',
            done: d => {
                const r = typed(0, d);
                return !!r.won || read(r, '/归档/会议') || read(r, '12', '会议');
            },
            such: lines(0, 'rm 录像', 'find / -inum 12'),
            note: '「会议」也是 12 号文件的名称',
            help: '`find / -inum` 在整个磁盘中查找对应某一编号的名称，编号写在它的后面。',
        },
        {
            say: '归档目录中的「讲座」是 15 号文件，它必须保留。怎样使系统收回录像的盘块，从而存入照片？',
            note: '全部名称都已删除，系统才收回盘块',
            help: '`rm` 之后写上路径，便删除其中的名称。`cp /相机/照片 .` 复制照片，其中的 `.` 表示当前目录。',
        },
    ],
    [
        {
            say: '`echo 结论 >> 论文` 在论文末尾增加「结论」一行。执行之后，归档目录中的「旧稿」是否改变？',
            done: d => {
                const r = typed(1, d);
                return !!r.won || !!look(r.s, '/归档/旧稿')?.text.includes('结论');
            },
            such: lines(1, 'echo 结论 >> 论文'),
            note: '旧稿也增加了「结论」一行',
        },
        {
            say: '命令只写明了论文，旧稿为什么也会改变？',
            pick: [['旧稿是论文的副本', '副本占用另外的盘块，图中却只有一个文件，它的链接数是 2。'], ['系统更新了旧稿', '系统只执行键入的命令，不会自行更新其他文件。'], ['二者是同一个文件']],
            note: '论文与旧稿是同一个文件的两个名称',
        },
        {
            say: '「结论」已经写入旧稿，这条命令应当撤销。怎样使磁盘上出现另一个内容相同的文件？',
            done: d => {
                const r = typed(1, d);
                const kept = look(r.s, '/归档/旧稿');
                return !!r.won || (!!kept && !kept.text.includes('结论') && Object.values(r.s.disks[0].nodes).filter(n => n.kind === 'file' && n.bulk === kept.bulk).length > 1);
            },
            such: lines(1, 'cp 论文 新稿'),
            note: '新稿是另一个文件，它有自己的编号',
            help: '`cp` 复制文件的内容。它的后面依次写上原来的名称和新的名称。',
        },
        {
            say: '归档目录属于 [[root|root 是系统的管理员，其他用户不能改动属于它的目录。]]，「旧稿」这个名称不能改动。怎样使「论文」通向另一个文件，并且只有它增加一行？',
            note: '「论文」通向新的文件，旧稿一字未改',
            help: '`mv` 改动名称。它的后面依次写上现有的名称和新的名称，原来使用新名称的文件便失去这个名称。',
        },
    ],
    [
        {
            say: '`ln 论文 桌面/` 在桌面建立论文的另一个名称，`save` 使编辑器保存第 2 稿。二者依次执行之后，桌面的论文是第几稿？',
            done: d => {
                const r = typed(2, d);
                return !!r.won || /仍是第 \d+ 稿/.test(r.says ?? '');
            },
            such: lines(2, 'ln 论文 桌面/', 'save'),
            note: '桌面的论文仍是第 1 稿',
        },
        {
            say: '编辑器每次都写成一个新的文件。桌面应当保存什么，才能始终得到最新的论文？',
            pick: [['论文的文件编号', '新的文件有新的编号，原来的编号仍然通向旧稿。'], ['论文所在的路径'], ['论文的全部内容', '编辑器再次保存以后，这份内容便成为旧稿。']],
            note: '编辑器更换文件，论文的路径始终不变',
        },
        {
            say: '`ln -s` 建立[[符号链接|符号链接是一个只保存路径的小文件。系统打开它时，再依照路径查找文件。]]。怎样使桌面的论文成为一个符号链接？',
            done: d => look(typed(2, d).s, DESK, false)?.kind === 'link',
            such: lines(2, 'ln 论文 桌面/', 'save', 'rm 桌面/论文', 'ln -s 论文 桌面/论文'),
            note: '桌面的论文如今只保存一段路径',
            help: '桌面原有的论文应当首先删除。`ln -s` 的后面依次写上路径和链接的名称，例如 `桌面/论文`。',
        },
        {
            say: '链接中的路径如果只写「论文」，系统从哪个目录开始查找它？',
            pick: [['当前目录', '当前目录随时可能改变，链接的含义却必须始终相同。'], ['根目录', '路径以 `/` 开头，系统才从根目录开始查找。'], ['链接所在的目录']],
            note: '系统从桌面目录开始解释这段路径',
        },
        {
            say: '论文位于桌面的上一级目录。链接应当保存怎样的路径，才能使桌面的论文始终最新？',
            note: '系统每次依照路径查找，得到的总是新稿',
            help: '`..` 表示上一级目录，`../` 之后可以写上其中的名称。编辑器随后还应当再保存一次。',
        },
    ],
    [
        {
            say: '两个文件的链接数都是 0，盘块却仍未收回。`lsof` 列出各个[[进程|进程是正在执行的程序，每个进程都有一个编号。]]打开的文件。哪些进程仍然打开着它们？',
            done: d => {
                const r = typed(3, d);
                return !!r.won || read(r, 'editor', '论文');
            },
            such: lines(3, 'lsof'),
            note: 'editor 打开着论文，另外两个打开着日志',
        },
        {
            say: '论文是 41 号进程的 3 号[[描述符|进程每打开一个文件，系统便给出一个编号，它称为描述符。]]，路径 `/proc/41/fd/3` 通向它。怎样读出论文的内容？',
            done: d => {
                const r = typed(3, d);
                return !!r.won || read(r, '绪论');
            },
            such: lines(3, 'lsof', 'cat /proc/41/fd/3'),
            note: '论文没有名称，全文仍能读出',
            help: '`cat` 显示一个文件的内容，它的后面写上文件的路径。',
        },
        {
            say: '取回论文需要 10 个盘块，磁盘却只剩 6 个。哪些进程应当终止？',
            pick: [['editor', '论文只由它打开。它一旦终止，系统便收回论文的盘块。'], ['server 和 tail'], ['三个进程', 'editor 也在其中。它一旦终止，论文便无法取回。']],
            note: '日志的 22 个盘块可以收回，论文必须保留',
        },
        {
            say: '日志的盘块收回之后，磁盘便有足够的空间。怎样使论文重新拥有一个名称？',
            note: '进程打开的文件失去名称，仍能完整取回',
            help: '`kill` 终止一个进程，它的后面写上进程的编号。`cp` 能够把 `/proc/41/fd/3` 的内容复制到新的名称之下。',
        },
    ],
] satisfies GuideStep[][];
