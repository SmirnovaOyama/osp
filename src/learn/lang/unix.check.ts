import type { Must } from '../../../scripts/learn.ts';
import { blocksOf, boot, look, plainOf, sh, sizeOf, usedOn, type Prog, type Setup, type Sys } from './unix.ts';

/* The small Unix, checked by what's known of a real one: node scripts/learn.ts kit */

export default function check(must: Must): void {
    const is = (what: string, got: unknown, want: unknown) => {
        const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
        must(g === w, `${what}：得到 ${g}，应当是 ${w}`);
    };
    /** What the last of some commands says. */
    const says = (s: Sys, ...lines: string[]) => lines.map(l => sh(s, l).says.map(plainOf)).pop()!;
    const plain = (files: Setup['files'], more: Partial<Setup> = {}) => boot({ files, ...more });

    /* names and inodes */
    let s = plain({ a: 'one\ntwo', d: { dir: { b: 'three' } } });
    is('ls', says(s, 'ls'), ['a', 'd']);
    is('ls -l', says(s, 'ls -l'), ['-rw-r--r-- 1 root 8 a', 'drwxr-xr-x 2 root 1024 d']);
    is('cat', says(s, 'cat a d/b'), ['one', 'two', 'three']);
    is('cd and pwd', says(s, 'cd d', 'cd .', 'pwd'), ['/d']);
    is('up', says(s, 'cat ../a'), ['one', 'two']);
    is('mkdir counts', [says(s, 'cd /', 'mkdir d/e', 'ls -ld d'), says(s, 'rmdir d'), says(s, 'rmdir d/e', 'ls -ld d')], [['drwxr-xr-x 3 root 1024 d'], ['rmdir：不能删除「d」：目录不是空的'], ['drwxr-xr-x 2 root 1024 d']]);

    s = plain({ paper: 'old' });
    says(s, 'ln paper hard', 'ln -s paper soft', 'echo new > hard');
    is('one file, two names', says(s, 'cat paper soft'), ['new', 'new']);
    is('names counted', [look(s, '/paper')!.names, look(s, '/soft', false)!.kind], [2, 'link']);
    says(s, 'rm paper');
    is('a name less', [says(s, 'cat hard'), says(s, 'cat soft')], [['new'], ['cat：不能读取「soft」：没有这个文件或目录']]);
    says(s, 'echo again > soft');
    is('through a broken link', says(s, 'cat paper hard'), ['again', 'new']);
    is('links go by the way they are written', says(plain({ d: { dir: { x: 'x', y: { to: 'x' } } } }), 'mv d/y y', 'cat y'), ['cat：不能读取「y」：没有这个文件或目录']);
    is('round and round', says(plain({ a: { to: 'b' }, b: { to: 'a' } }), 'cat a'), ['cat：不能读取「a」：符号链接的层数过多']);
    is('no second name for a directory', says(plain({ d: { dir: {} } }), 'ln d e'), ['ln：不能建立「e」：目录不允许有硬链接']);
    s = plain({ a: 'A', b: 'B', c: { same: 'b' } });
    says(s, 'mv a b');
    is('mv takes the name, cp the contents', [says(s, 'cat b c'), says(s, 'cp b c', 'cat c'), look(s, '/c')!.names], [['A', 'B'], ['A'], 1]);
    s = plain({ a: 'A', b: 'B', l: { to: 'b' }, d: { dir: {} }, e: { to: 'd' }, r: { to: 'r' } });
    is('mv puts itself in a link\'s place, and goes into what a link to a directory leads to', [says(s, 'mv a l', 'ls'), says(s, 'cat b l'), says(s, 'mv l e', 'ls d'), says(s, 'mv b r', 'cat r')], [['b', 'd', 'e', 'l', 'r'], ['B', 'A'], ['l'], ['B']]);
    s = plain({ a: { dir: { 'x.log': '', y: '' } }, b: { dir: { 'z.log': '', '.h.log': '' } }, c: 'C', l: { to: 'a' } });
    is('stars anywhere in a path', [says(s, 'echo */*.log'), says(s, 'echo */y'), says(s, 'echo /?/z*'), says(s, 'echo */q *.txt'), says(s, 'echo "*"')], [['a/x.log b/z.log l/x.log'], ['a/y l/y'], ['/b/z.log'], ['*/q *.txt'], ['*']]);
    is('rm with stars', [says(s, 'rm */*.log'), says(s, 'ls a b')], [['rm：不能删除「l/x.log」：没有这个文件或目录'], ['a：', 'y', 'b：']]);
    is('no moving into oneself', says(plain({ d: { dir: { e: { dir: {} } } } }), 'mv d d/e'), ['mv：不能移动「d」：目录不能移入它自己']);

    /* a file that's gone but not free */
    const held = () => plain({ 日志: { text: 'x', bulk: 50 * 1024 - 2 }, 论文: 'hello' }, { disk: { blocks: 60 }, jobs: [{ name: 'server', open: ['/日志'], pid: 41 }] });
    s = held();
    const before = usedOn(s.disks[0]);
    says(s, 'rm 日志');
    is('deleted, still there', [usedOn(s.disks[0]) === before, says(s, 'ls'), says(s, 'lsof +L1')], [true, ['论文'], ['命令 进程 描述符 文件', 'server 41 3 /日志（已删除）']]);
    is('no room', says(s, 'truncate -s 20K 论文', 'cat 论文 > 副本', 'df')[1], 'sda1 60K 60K 0K /');
    s = held();
    s.disks[0].blocks = 120;
    is('got back', [says(s, 'rm 日志', 'cp /proc/41/fd/3 找回', 'ls'), says(s, 'kill 41', 'cat 找回')[0], usedOn(s.disks[0]) === before], [['找回', '论文'], 'x', true]);
    s = plain({ 论文: 'hello' });
    is('held by the reader', [says(s, 'tail -f 论文 &'), says(s, 'rm 论文', 'cat /proc/100/fd/3'), says(s, 'cp /proc/100/fd/3 论文', 'kill 100', 'cat 论文')], [['[1] 100'], ['hello'], ['hello']]);
    is('gone with the last one', (says(s, 'rm 论文'), usedOn(s.disks[0])), 1);
    is('a deaf one', (() => { const x = plain({}, { jobs: [{ name: 'd', deaf: true, pid: 9 }] }); says(x, 'kill 9'); const n = x.jobs.length; says(x, 'kill -9 9'); return [n, x.jobs.length]; })(), [1, 0]);

    /* rights */
    const two = { users: { 甲: '甲', 乙: '乙' }, su: ['甲', '乙'] };
    s = plain({ box: { dir: { secret: 'here', mine: { text: 'x', owner: '乙', mode: 0o600 } }, owner: '甲', mode: 0o711 } }, { ...two, user: '乙' });
    is('through, but not in', [says(s, 'ls box'), says(s, 'cat box/secret'), says(s, 'cd box', 'pwd')], [['ls：不能访问「box」：权限不够'], ['here'], ['/box']]);
    s = plain({ box: { dir: { f: { text: 'x', owner: '甲', mode: 0o600 } }, owner: '乙', mode: 0o755 } }, { ...two, user: '乙' });
    is('not to be read, but to be deleted', [says(s, 'cat box/f'), says(s, 'rm box/f', 'ls box')], [['cat：不能读取「box/f」：权限不够'], []]);
    s = plain({ tmp: { dir: { f: { text: 'x', owner: '甲' } }, mode: 0o1777 } }, { ...two, user: '乙' });
    is('sticky', [says(s, 'rm tmp/f'), says(s, 'su 甲', 'rm tmp/f', 'ls tmp')], [['rm：不能删除「tmp/f」：不允许的操作'], []]);
    s = plain({ d: { dir: { f: 'x' }, owner: '甲', mode: 0o744 } }, { ...two, user: '乙' });
    is('names without rights to go in', says(s, 'ls -l d'), ['????????? ? ? ? f']);
    is('chmod', (() => { const x = plain({ f: { text: '', mode: 0o644 } }); const at = (m: string) => { says(x, `chmod ${m} f`); return look(x, '/f')!.mode.toString(8); }; return [at('u+x'), at('go='), at('a+r,o-r'), at('750'), at('u+s')]; })(), ['744', '700', '740', '750', '4750']);
    is('not his to change', says(plain({ f: { text: '', owner: '甲' } }, { ...two, user: '乙' }), 'chmod 777 f'), ['chmod：不能更改「f」：不允许的操作']);
    const programs: Record<string, Prog> = { who: x => [x.user], put: (x, [text]) => sh(x, `echo ${text} >> /shadow`).says };
    s = plain({ shadow: { text: 'a', mode: 0o600 }, bin: { dir: { who: { does: 'who', mode: 0o4755 }, plainwho: { does: 'who' }, put: { does: 'put', mode: 0o4755 }, closed: { does: 'who', mode: 0o700 } } } }, { ...two, user: '乙' });
    is('as its owner', ['who', 'plainwho', 'put b', 'whoami', 'closed', 'none'].map(l => sh(s, l, programs).says.map(plainOf).join()), ['root', '乙', '', '乙', '不能执行「closed」：权限不够', '没有名为「none」的命令']);
    is('added', look(s, '/shadow')!.text, 'a\nb\n');

    /* the shell */
    s = plain({ a: 'pear\napple\npear', '-rf': 'x', b1: '1', b2: '2' });
    is('pipe', says(s, 'sort a | uniq -c | sort -rn'), ['2 pear', '1 apple']);
    is('emptied before it is read', [says(s, 'cp a c', 'sort c > c', 'cat c'), says(s, 'sort a | tee a', 'cat a')], [[], ['apple', 'pear', 'pear']]);
    is('a name like an option', [says(s, 'rm -rf'), says(s, 'rm -- -rf', 'ls')], [['rm：缺少操作对象'], ['a', 'b1', 'b2', 'c']]);
    is('stars', [says(s, 'echo b*'), says(s, 'echo "b*"'), says(s, 'echo z*')], [['b1 b2'], ['b*'], ['z*']]);
    is('and then', [says(s, 'cat none && echo yes'), says(s, 'cat b1 && echo yes'), says(s, 'cat none; echo yes')], [['cat：不能读取「none」：没有这个文件或目录'], ['1', 'yes'], ['cat：不能读取「none」：没有这个文件或目录', 'yes']]);
    is('in', says(s, 'wc -l < a'), ['3']);
    const own = plain({ a: 'A', b: 'B', d: { dir: {} } });
    is('its own output taken away', [says(own, 'rm a > a'), says(own, 'mv b c > c', 'cat c'), says(own, 'rm none > e; cat e'), says(own, 'ls'), says(own, 'df -i')[1], 'held' in own], [[], ['B'], ['rm：不能删除「none」：没有这个文件或目录'], ['c', 'd', 'e'], says(plain({ c: 'B', d: { dir: {} }, e: '' }), 'df -i')[1], false]);
    is('quotes', says(s, 'echo "a  b"\'c\' > "x y"', 'cat "x y"'), ['a  bc']);
    is('find', [says(s, 'find / -name "b?"'), says(s, 'ln b1 b3', 'find . -type f -links 2')], [['/b1', '/b2'], ['./b1', './b3']]);

    /* room */
    s = plain({}, { disk: { blocks: 8 } });
    says(s, 'truncate -s 1G big');
    is('long and empty', [sizeOf(look(s, '/big')!) === 1024 ** 3, blocksOf(look(s, '/big')!), says(s, 'du big')], [true, 0, ['0K big']]);
    is('zeros take room', [says(s, 'cp big copy'), says(s, 'cat big > full'), says(s, 'df')[1], says(s, 'rm full', 'df')[1]], [[], ['cat：设备上没有空间'], 'sda1 8K 8K 0K /', 'sda1 8K 1K 7K /']);
    s = plain({}, { disk: { blocks: 50, inodes: 4 } });
    is('room, but no inode', [says(s, 'touch a b c d'), says(s, 'df')[1], says(s, 'df -i')[1]], [['touch：不能建立「d」：设备上没有空间'], 'sda1 50K 1K 49K /', 'sda1 4 4 0 /']);

    /* another disk */
    s = plain({ mnt: { dir: { under: 'hidden' } }, home: { dir: { f: 'f' } } }, { more: [{ name: 'sdb1', files: { top: 'top' } }] });
    is('mounted over', [says(s, 'mount sdb1 /mnt', 'ls mnt'), says(s, 'ln home/f mnt/f'), says(s, 'cd mnt', 'umount /mnt'), says(s, 'cd ..', 'pwd'), says(s, 'umount /mnt', 'ls mnt')], [['top'], ['ln：不能建立「mnt/f」：硬链接不能跨越文件系统'], ['umount：「/mnt」不能卸载：设备正在使用'], ['/'], ['under']]);
    is('moved across', (() => { says(s, 'mount /dev/sdb1 mnt', 'ln home/f home/g', 'mv home/f mnt'); return [look(s, '/home/g')!.names, look(s, '/mnt/f')!.names, says(s, 'cat mnt/f')]; })(), [1, 1, ['f']]);
}
