import { blocksOf, boot, COMMANDS, look, put, session, sh, type Node, type Prog, type Setup, type Sys } from '../../lang/unix.ts';

/* A small disk, and a command line to it. A file lies there for as long as
   anything leads to it: a name in some directory, or a process that has it
   open. On each level something looks done with one command, and isn't, because
   something else still leads there. */

export const SIZE = 40;
const K = 1024;
const [FILM, PHOTO, PAPER, LOG] = [14 * K, 12 * K, 9 * K, 22 * K];

interface Verdict {
    won?: true;
    says?: string;
    /** Nothing has gone wrong yet. */
    calm?: true;
}
export interface Level {
    title: string;
    setup: Setup;
    /** What had been typed there before the reader came. */
    before?: readonly string[];
    learnt: string;
    hints: readonly string[];
    /** `was` is the system as it had been set up; `draft`, the last one the editor has saved. */
    look: (s: Sys, was: Sys, draft: number, save: (s: Sys) => void) => Verdict;
}

const last = (path: string) => path.split('/').pop()!;
const files = (s: Sys) => Object.values(s.disks[0].nodes).filter(n => n.kind === 'file' && n.names > 0);
/** The very file that stood at a path in the beginning, wherever its names have gone. */
const then = (s: Sys, was: Sys, path: string): Node | undefined => s.disks[0].nodes[look(was, path)!.id];
const alike = (a: Node | undefined, b: Node) => !!a && a.text === b.text && a.bulk === b.bulk;
const TEXT = '第一章\n第二章\n';

export const LEVELS: readonly Level[] = [
    {
        title: '相机中的照片需要 12 个盘块',
        setup: {
            disk: { blocks: SIZE },
            files: {
                甲: { dir: { 录像: { bulk: FILM }, 论文: '第一章' }, owner: '甲' },
                归档: { dir: { 会议: { same: '/甲/录像' }, 讲座: { bulk: FILM } }, owner: '甲' },
                相机: { dir: {} },
            },
            more: [{ name: 'sdb1', blocks: 16, files: { 照片: { bulk: PHOTO } }, on: '/相机' }],
            users: { 甲: '甲' },
            user: '甲',
            here: '/甲',
        },
        before: ['cp /相机/照片 .'],
        learnt: '「录像」和「会议」是同一个文件的两个名称。系统每删除一个名称，链接数便减 1；链接数变为 0，系统才收回盘块。',
        hints: ['`ls -l` 的第二列是链接数，它表示有多少个名称通向这个文件。', '两个名称如果通向同一个文件，`ls -i` 显示的索引结点编号便相同。', '`find / -inum` 之后写上编号，系统便列出这个文件的全部名称。'],
        look: (s, was) => {
            const lost = ['/归档/讲座', '/甲/论文'].find(path => !(then(s, was, path)?.names && alike(then(s, was, path), look(was, path)!)));
            if (lost) return { says: `「${last(lost)}」是另一个文件，它的内容已经无法取回。` };
            const film = then(s, was, '/甲/录像');
            const kept = Object.values(s.disks[0].nodes).some(n => n.list?.照片 !== undefined && s.disks[0].nodes[n.list.照片].bulk === PHOTO);
            if (kept && film?.bulk !== FILM) return { won: true };
            if (film?.bulk === FILM && !look(s, '/甲/录像')) return { says: `「录像」这个名称已经消失，它的 ${blocksOf(film)} 个盘块却仍被占用。` };
            return {};
        },
    },
    {
        title: '归档目录属于 root，用户甲只能读取',
        setup: {
            disk: { blocks: SIZE },
            files: {
                甲: { dir: { 论文: { text: TEXT, bulk: PAPER } }, owner: '甲' },
                归档: { dir: { 旧稿: { same: '/甲/论文' } } },
            },
            users: { 甲: '甲' },
            user: '甲',
            here: '/甲',
        },
        learnt: '硬链接是同一个索引结点的另一个名称，不是副本。`cp` 建立新的索引结点，两份内容从此互不影响。',
        hints: ['`ls -li` 显示，「论文」和「旧稿」的索引结点编号相同，它们是同一个文件。', '用户甲无权改动归档目录中的名称，却有权改动自己目录中的名称。', '`cp` 为一个新的名称建立新的索引结点，`mv` 能够使它取代旧的名称。'],
        look: (s, was) => {
            const old = look(was, '/甲/论文')!;
            const [paper, kept] = [look(s, '/甲/论文'), look(s, '/归档/旧稿')];
            if (!alike(kept, old)) return { says: '归档中的「旧稿」也随之改变，它已经不是原来的文字。' };
            if (!paper) return { says: '「论文」这个名称已经消失，「旧稿」仍能读出全文。', calm: true };
            if (alike(paper, old)) return {};
            if (paper.bulk === PAPER && paper.text.startsWith(TEXT)) return { won: true };
            return { says: '「旧稿」没有改变，「论文」却失去了原有的内容。' };
        },
    },
    {
        title: '编辑器 save 写好新的文件，再用它取代「论文」',
        setup: {
            disk: { blocks: SIZE },
            files: {
                甲: { dir: { 论文: { text: '第 1 稿', bulk: PAPER }, 桌面: { dir: {} } }, owner: '甲' },
                bin: { dir: { save: { does: 'save' } } },
            },
            users: { 甲: '甲' },
            user: '甲',
            here: '/甲',
        },
        learnt: '符号链接保存一段路径，它跟随名称。硬链接跟随索引结点，编辑器换用新的文件以后，它仍然通向旧稿。',
        hints: ['`ls -i` 显示，编辑器每次保存之后，「论文」的索引结点编号都会改变。', '硬链接通向一个索引结点；`ln -s` 建立的符号链接只保存一段路径。', '系统从符号链接所在的目录开始解释它的路径，而不是从当前目录开始。'],
        look: (s, _, draft, save) => {
            const desk = '/甲/桌面/论文';
            if (!look(s, desk, false) && !look(s, desk)) return {};
            const drafted = (x: Sys) => Number(/^第 (\d+) 稿\n$/.exec(look(x, desk)?.text ?? '')?.[1] ?? 0);
            if (!look(s, desk)) return { says: '桌面的「论文」已经建立，系统却无法打开它。' };
            if (drafted(s) !== draft) return { says: `编辑器已经保存第 ${draft} 稿，桌面的「论文」${drafted(s) ? `仍是第 ${drafted(s)} 稿` : '却是别的文字'}。` };
            if (draft < 2) return { says: '桌面的「论文」与原文一致，编辑器还没有保存新稿。', calm: true };
            const later = structuredClone(s);
            save(later);
            save(later);
            return drafted(later) === draft + 2 ? { won: true } : { says: `桌面的「论文」现在是第 ${draft} 稿，编辑器再次保存以后，它又会成为旧稿。` };
        },
    },
    {
        title: '有人误用一条命令，删除了全部文件',
        setup: {
            disk: { blocks: SIZE },
            files: { 甲: { dir: { 论文: { text: TEXT, bulk: PAPER }, 日志: { bulk: LOG } }, owner: '甲' } },
            users: { 甲: '甲' },
            user: '甲',
            here: '/甲',
            jobs: [
                { name: 'editor', user: '甲', pid: 41, open: ['/甲/论文'] },
                { name: 'server', user: '甲', pid: 57, open: ['/甲/日志'] },
                { name: 'tail', user: '甲', pid: 63, open: ['/甲/日志'] },
            ],
        },
        before: ['rm *'],
        learnt: '名称全部消失以后，进程打开的文件仍然占有索引结点和盘块。最后一个进程关闭它，系统才收回空间。',
        hints: ['`lsof` 列出各个进程打开的文件，其中的文件已经没有名称，却仍然存在。', '`/proc/41/fd/3` 是一条路径，它通向 41 号进程的 3 号描述符所打开的文件。', '日志占用 22 个盘块。所有打开它的进程都终止以后，系统才收回这些盘块。'],
        look: (s, was) => {
            const [paper, log] = ['/甲/论文', '/甲/日志'].map(path => look(was, path)!);
            if (files(s).some(n => alike(n, paper))) return { won: true };
            if (!s.disks[0].nodes[paper.id]) return { says: 'editor 已经终止，论文的盘块随之收回，全文无法取回。' };
            if (files(s).some(n => n.bulk > 0 && n.bulk < PAPER)) return { says: '磁盘已经写满，取回的文件并不完整。' };
            if (s.disks[0].nodes[log.id] && s.jobs.length < 3) return { says: `一个进程已经终止，日志的 ${blocksOf(log)} 个盘块却仍未收回。` };
            return {};
        },
    },
];

/* ── where it all lies ── */

/** A stretch of one file. */
export interface Run {
    id: number;
    from: number;
    len: number;
    names: number;
    /** Its colour. A directory has none. */
    k?: number;
    /** The longest one of its file: it's written on. */
    told: boolean;
}
/** Which file has each block. A new one goes into the first gap that holds all of it, or else wherever there's room. */
function settle(cells: readonly number[], s: Sys): number[] {
    const { nodes } = s.disks[0];
    const next = cells.map(id => (nodes[id] ? id : 0));
    for (const n of Object.values(nodes)) {
        const mine = next.flatMap((id, i) => (id === n.id ? [i] : []));
        const want = blocksOf(n);
        mine.slice(want).forEach(i => (next[i] = 0));
        let need = want - mine.length;
        if (need <= 0) continue;
        const gap = next.findIndex((_, i) => i + need <= SIZE && next.slice(i, i + need).every(id => !id));
        const from = mine.length ? mine[mine.length - 1] + 1 : Math.max(0, gap);
        for (let i = 0; i < SIZE && need; i++) {
            const at = (from + i) % SIZE;
            if (next[at]) continue;
            next[at] = n.id;
            need--;
        }
    }
    return next;
}
function runsOf(cells: readonly number[], s: Sys, seen: readonly number[]): Run[] {
    const runs: Run[] = [];
    cells.forEach((id, from) => {
        const now = runs[runs.length - 1];
        if (now && now.id === id && now.from + now.len === from) now.len++;
        else if (id) {
            const n = s.disks[0].nodes[id];
            runs.push({ id, from, len: 1, names: n.names, told: false, ...(n.kind !== 'dir' && { k: 1 + (seen.indexOf(id) % 10) }) });
        }
    });
    for (const id of new Set(runs.map(r => r.id))) runs.filter(r => r.id === id && r.k).sort((a, b) => b.len - a.len).slice(0, 1).forEach(r => (r.told = true));
    return runs;
}

/** Everything typed so far, and what has become of the disk. */
export function judge(level: number, lines: readonly string[]) {
    const l = LEVELS[level];
    let draft = 1;
    const save: Prog = s => {
        try {
            put(s, '/甲/.论文', `第 ${draft + 1} 稿\n`, PAPER);
        } catch (e) {
            COMMANDS.rm(s, ['-f', '/甲/.论文'], {});
            throw e;
        }
        const bad = COMMANDS.mv(s, ['/甲/.论文', '/甲/论文'], {});
        return bad.length ? bad : [`第 ${++draft} 稿已经保存`];
    };
    const was = boot(l.setup);
    let cells = settle(Array<number>(SIZE).fill(0), was);
    const seen: number[] = [];
    const meet = (s: Sys) => {
        for (const n of Object.values(s.disks[0].nodes)) if (n.kind !== 'dir' && !seen.includes(n.id)) seen.push(n.id);
    };
    meet(was);
    const { s, turns, prompt } = session(l.setup, [...(l.before ?? []), ...lines], { save }, now => {
        meet(now);
        cells = settle(cells, now);
    });
    const drafted = draft;
    const verdict = l.look(s, was, drafted, x => void sh(x, 'save', { save }));
    return { s, turns, prompt, runs: runsOf(cells, s, seen), used: cells.filter(Boolean).length, won: !!verdict.won, says: verdict.won ? l.learnt : verdict.says, calm: verdict.calm };
}
