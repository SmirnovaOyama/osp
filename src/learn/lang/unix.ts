/* A small Unix, as far as files go: inodes and the names that lead to them,
   rights, files that processes hold open, mounted disks, and a shell that knows
   some thirty commands. What happens is what would happen on a real one. A lab
   boots it, types in every command so far from the beginning, and looks at
   what has become of it. */

export interface Node {
    id: number;
    kind: 'file' | 'dir' | 'link';
    /** The nine bits, and before them 0o1000: who may write here may still not delete what isn't his; 0o4000: whoever runs it acts as its owner. */
    mode: number;
    owner: string;
    group: string;
    /** How many names lead to it. */
    names: number;
    /** What's written in it. For a link, where it points. */
    text: string;
    /** Bytes in it besides, which nobody could read. */
    bulk: number;
    /** Bytes of its length that were never written, and take no room. */
    hole: number;
    /** What a directory holds, by name. */
    list?: Record<string, number>;
    up?: number;
    /** What it does when it's run: one of the programs the lab provides. */
    does?: string;
}
export interface Disk {
    name: string;
    /** How many blocks and inodes it has. */
    blocks: number;
    inodes: number;
    nodes: Record<number, Node>;
    next: number;
}
/** One inode on one disk. */
export interface Spot {
    disk: number;
    id: number;
}
export interface Open extends Spot {
    fd: number;
    /** The name it was opened by. */
    path: string;
}
export interface Job {
    pid: number;
    name: string;
    user: string;
    open: Open[];
    here?: Spot;
    /** It pays no heed to a plain `kill`. */
    deaf?: boolean;
}
export interface Sys {
    disks: Disk[];
    mounts: { on: Spot; disk: number; path: string }[];
    /** Everybody, and the group each belongs to. */
    users: Record<string, string>;
    /** Whom one may become with `su`, root apart, who may become anybody. */
    su: string[];
    user: string;
    /** Those who are waiting for `exit`. */
    before: string[];
    here: Spot;
    /** The way to it, as `pwd` tells it. */
    path: string;
    jobs: Job[];
    /** What the shell has opened for the commands that are running, to write into. */
    held?: Spot[];
    pid: number;
}
export type Line =
    | string
    | { text: string; tone: 'bad' }
    /** One line of a table: those that follow one another stand in columns. */
    | { row: string[] }
    /** So many bytes that aren't text. */
    | { raw: number };
/** What a program is handed: `in` is what came through the pipe. It returns what it prints, or throws a Trouble. */
export type Prog = (s: Sys, args: string[], io: { in?: string[] }) => Line[];
export interface Ran {
    says: Line[];
    ok: boolean;
}

/** Something that can't be done, and why. */
export class Trouble extends Error {}
const no = (why: string): never => {
    throw new Trouble(why);
};
export const WHY = {
    lost: '没有这个文件或目录',
    rights: '权限不够',
    forbidden: '不允许的操作',
    there: '文件已经存在',
    notDir: '它不是目录',
    isDir: '它是一个目录',
    full: '设备上没有空间',
    notEmpty: '目录不是空的',
    round: '符号链接的层数过多',
    across: '硬链接不能跨越文件系统',
    busy: '设备正在使用',
};

export const BLOCK = 1024;
const ROOT = 2;
const [R, W, X] = [4, 2, 1];
const bytes = (text: string) => new TextEncoder().encode(text).length;
export const sizeOf = (n: Node) => (n.kind === 'dir' ? BLOCK : bytes(n.text) + n.bulk + n.hole);
export const blocksOf = (n: Node) => (n.kind === 'dir' ? 1 : n.kind === 'link' ? 0 : Math.ceil((bytes(n.text) + n.bulk) / BLOCK));
export const usedOn = (d: Disk) => Object.values(d.nodes).reduce((sum, n) => sum + blocksOf(n), 0);
const inodesOn = (d: Disk) => Object.keys(d.nodes).length;

/* ── setting it up ── */

export type Tree = { [name: string]: string | Seed };
export interface Seed extends Partial<Pick<Node, 'mode' | 'owner' | 'group' | 'text' | 'bulk' | 'hole' | 'does'>> {
    /** A directory, and what's in it. */
    dir?: Tree;
    /** A symbolic link, and where it points. */
    to?: string;
    /** Another name of the file this path leads to, which has to stand before it. */
    same?: string;
}
export interface Setup {
    files: Tree;
    disk?: { name?: string; blocks?: number; inodes?: number };
    /** Other disks, with the directory each is mounted on, if it is. */
    more?: { name: string; blocks?: number; inodes?: number; files: Tree; on?: string }[];
    users?: Record<string, string>;
    su?: string[];
    user?: string;
    here?: string;
    jobs?: { name: string; user?: string; pid?: number; open?: string[]; here?: string; deaf?: boolean }[];
}
const blank = (name: string, blocks = 100, inodes = 64): Disk => ({ name, blocks, inodes, nodes: { [ROOT]: { id: ROOT, kind: 'dir', mode: 0o755, owner: 'root', group: 'root', names: 2, text: '', bulk: 0, hole: 0, list: {}, up: ROOT } }, next: 11 });

function plant(s: Sys, disk: number, at: number, tree: Tree, owner: string) {
    const d = s.disks[disk];
    for (const [name, x] of Object.entries(tree)) {
        const seed: Seed = typeof x === 'string' ? { text: x } : x;
        const dir = d.nodes[at];
        if (seed.same) {
            const it = find({ ...s, user: 'root', here: { disk, id: ROOT } }, seed.same).spot!;
            dir.list![name] = it.id;
            d.nodes[it.id].names++;
            continue;
        }
        const by = seed.owner ?? owner;
        const n: Node = {
            id: d.next++,
            kind: seed.dir ? 'dir' : seed.to !== undefined ? 'link' : 'file',
            mode: seed.mode ?? (seed.dir ? 0o755 : seed.to !== undefined ? 0o777 : seed.does ? 0o755 : 0o644),
            owner: by,
            group: seed.group ?? s.users[by] ?? by,
            names: seed.dir ? 2 : 1,
            text: seed.to ?? (seed.text === undefined || seed.text === '' || seed.text.endsWith('\n') ? seed.text ?? '' : `${seed.text}\n`),
            bulk: seed.bulk ?? 0,
            hole: seed.hole ?? 0,
            ...(seed.does && { does: seed.does }),
            ...(seed.dir && { list: {}, up: at }),
        };
        d.nodes[n.id] = n;
        dir.list![name] = n.id;
        if (seed.dir) {
            dir.names++;
            plant(s, disk, n.id, seed.dir, by);
        }
    }
}
export function boot({ files, disk = {}, more = [], users = {}, su = [], user = 'root', here = '/', jobs = [] }: Setup): Sys {
    const s: Sys = { disks: [blank(disk.name ?? 'sda1', disk.blocks, disk.inodes)], mounts: [], users: { root: 'root', ...users }, su, user: 'root', before: [], here: { disk: 0, id: ROOT }, path: '/', jobs: [], pid: 100 };
    plant(s, 0, ROOT, files, 'root');
    more.forEach((m, i) => {
        s.disks.push(blank(m.name, m.blocks, m.inodes));
        plant(s, i + 1, ROOT, m.files, 'root');
        if (m.on) s.mounts.push({ on: find(s, m.on).spot!, disk: i + 1, path: m.on });
    });
    for (const j of jobs) {
        const pid = j.pid ?? s.pid;
        s.pid = Math.max(s.pid, pid) + 7;
        s.jobs.push({ pid, name: j.name, user: j.user ?? 'root', open: (j.open ?? []).map((path, i) => ({ fd: i + 3, path, ...find(s, path).spot! })), ...(j.here && { here: find(s, j.here).spot! }), ...(j.deaf && { deaf: true }) });
    }
    s.here = find(s, here).spot!;
    s.path = here;
    s.user = user;
    return s;
}

/* ── finding one's way ── */

export const nodeAt = (s: Sys, at: Spot) => s.disks[at.disk].nodes[at.id];
const equal = (a: Spot, b: Spot) => a.disk === b.disk && a.id === b.id;
const may = (s: Sys, n: Node, what: number) => {
    if (s.user === 'root') return what !== X || n.kind === 'dir' || !!(n.mode & 0o111);
    const three = s.user === n.owner ? n.mode >> 6 : s.users[s.user] === n.group ? n.mode >> 3 : n.mode;
    return (three & what) === what;
};
/** Down through whatever is mounted there. */
const into = (s: Sys, at: Spot): Spot => {
    const m = [...s.mounts].reverse().find(x => equal(x.on, at));
    return m ? into(s, { disk: m.disk, id: ROOT }) : at;
};
const above = (s: Sys, at: Spot): Spot => {
    const m = at.id === ROOT ? s.mounts.find(x => x.disk === at.disk) : undefined;
    return m ? above(s, m.on) : { disk: at.disk, id: nodeAt(s, at).up ?? at.id };
};
export interface Found {
    /** What the path leads to, if there is anything. */
    spot?: Spot;
    /** The directory its last name stands in, or would stand in. */
    dir: Spot;
    name: string;
}
/** Where a path leads. `follow`: a symbolic link at the very end is gone through, too. */
export function find(s: Sys, path: string, follow = true): Found {
    const held = /^\/proc\/(\d+)\/fd\/(\d+)$/.exec(path);
    if (held) {
        const job = s.jobs.find(j => j.pid === +held[1]);
        const it = job?.open.find(o => o.fd === +held[2]);
        if (!job || !it) return no(WHY.lost);
        if (s.user !== 'root' && s.user !== job.user) no(WHY.rights);
        return { spot: { disk: it.disk, id: it.id }, dir: s.here, name: '' };
    }
    const root = into(s, { disk: 0, id: ROOT });
    let here = path.startsWith('/') ? root : s.here;
    let left = path.split('/').filter(Boolean);
    if (!path) no(WHY.lost);
    let [dir, name, hops] = [here, '', 0];
    while (left.length) {
        const n = nodeAt(s, here);
        if (n.kind !== 'dir') no(WHY.notDir);
        if (!may(s, n, X)) no(WHY.rights);
        const word = left.shift()!;
        if (word === '.') continue;
        if (word === '..') {
            here = above(s, here);
            continue;
        }
        const id = n.list![word];
        [dir, name] = [here, word];
        if (id === undefined) return left.length ? no(WHY.lost) : { dir, name };
        const next = into(s, { disk: here.disk, id });
        const m = nodeAt(s, next);
        if (m.kind === 'link' && (left.length || follow)) {
            if (++hops > 8) no(WHY.round);
            left = [...m.text.split('/').filter(Boolean), ...left];
            if (m.text.startsWith('/')) here = root;
            continue;
        }
        here = next;
    }
    return { spot: here, dir, name };
}
/** What stands at a path, whoever may see it: for a lab to look. */
export function look(s: Sys, path: string, follow = true): Node | undefined {
    try {
        const { spot } = find({ ...s, user: 'root', here: { disk: 0, id: ROOT } }, path, follow);
        return spot && nodeAt(s, spot);
    } catch {
        return undefined;
    }
}

/* ── changing things ── */

const free = (d: Disk) => d.blocks - usedOn(d);
/** A name that isn't there yet, and what it leads to. */
function create(s: Sys, { dir, name }: Found, kind: Node['kind'], mode: number, more: Partial<Node> = {}): Spot {
    const d = s.disks[dir.disk];
    const up = nodeAt(s, dir);
    if (!name) no(WHY.there);
    if (!may(s, up, W | X)) no(WHY.rights);
    if (inodesOn(d) >= d.inodes || (kind === 'dir' && free(d) < 1)) no(WHY.full);
    const n: Node = { id: d.next++, kind, mode, owner: s.user, group: s.users[s.user] ?? s.user, names: kind === 'dir' ? 2 : 1, text: '', bulk: 0, hole: 0, ...(kind === 'dir' && { list: {}, up: dir.id }), ...more };
    d.nodes[n.id] = n;
    up.list![name] = n.id;
    if (kind === 'dir') up.names++;
    return { disk: dir.disk, id: n.id };
}
const isOpen = (s: Sys, at: Spot) => !!s.held?.some(h => equal(h, at)) || s.jobs.some(j => j.open.some(o => equal(o, at)));
/** Nobody has a name for it any more, and nobody holds it open: only then is it gone. */
const drop = (s: Sys, at: Spot) => {
    const n = nodeAt(s, at);
    if (n && n.names <= 0 && !isOpen(s, at)) delete s.disks[at.disk].nodes[at.id];
};
function unlink(s: Sys, { dir, name }: Found) {
    const up = nodeAt(s, dir);
    const at = { disk: dir.disk, id: up.list![name] };
    const n = nodeAt(s, at);
    if (!may(s, up, W | X)) no(WHY.rights);
    if (up.mode & 0o1000 && ![n.owner, up.owner, 'root'].includes(s.user)) no(WHY.forbidden);
    if (s.mounts.some(m => equal(m.on, at))) no(WHY.busy);
    delete up.list![name];
    n.names -= n.kind === 'dir' ? 2 : 1;
    if (n.kind === 'dir') up.names--;
    drop(s, at);
}
/** What's written goes to the disk as long as there's room. */
function write(s: Sys, at: Spot, text: string, { append = false, bulk = 0, hole = 0 } = {}) {
    const n = nodeAt(s, at);
    if (n.kind === 'dir') no(WHY.isDir);
    const next = append ? { text: n.text + text, bulk: n.bulk + bulk, hole: n.hole + hole } : { text, bulk, hole };
    const room = free(s.disks[at.disk]) + blocksOf(n);
    if (blocksOf({ ...n, ...next }) > room) {
        // It writes until the last block is full, and only then does it notice.
        const was = append ? n.text : '';
        Object.assign(n, { text: was, bulk: Math.max(0, room * BLOCK - bytes(was)), hole: 0 });
        no(WHY.full);
    }
    Object.assign(n, next);
}
/** Opened for writing, and made if it wasn't there. */
function target(s: Sys, path: string): Spot {
    const f = find(s, path);
    if (!f.spot) return create(s, f, 'file', 0o644);
    const n = nodeAt(s, f.spot);
    if (n.kind === 'dir') no(WHY.isDir);
    if (!may(s, n, W)) no(WHY.rights);
    return f.spot;
}
/** What a program does that writes a file: it's made if it isn't there. */
export const put = (s: Sys, path: string, text: string, bulk = 0) => write(s, target(s, path), text, { bulk });
/** Opened for reading. */
function source(s: Sys, path: string) {
    const { spot } = find(s, path);
    if (!spot) return no(WHY.lost);
    const n = nodeAt(s, spot);
    if (n.kind === 'dir') no(WHY.isDir);
    if (!may(s, n, R)) no(WHY.rights);
    return { spot, n };
}
const linesOf = (text: string) => (text ? text.replace(/\n$/, '').split('\n') : []);
const textOf = (lines: readonly string[]) => lines.map(l => `${l}\n`).join('');

/* ── the commands ── */

const base = (path: string) => path.replace(/\/+$/, '').split('/').pop() || '/';
const modeOf = (n: Node) => {
    const bits = [...'rwxrwxrwx'].map((c, i) => (n.mode & (0o400 >> i) ? c : '-'));
    if (n.mode & 0o4000) bits[2] = bits[2] === 'x' ? 's' : 'S';
    if (n.mode & 0o1000) bits[8] = bits[8] === 'x' ? 't' : 'T';
    return { file: '-', dir: 'd', link: 'l' }[n.kind] + bits.join('');
};
const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const whole = (n: number) => (n >= 1024 ** 3 && n % 1024 ** 3 === 0 ? `${n / 1024 ** 3}G` : n >= 1024 ** 2 && n % 1024 ** 2 === 0 ? `${n / 1024 ** 2}M` : String(n));
const amount = (word: string) => {
    const m = /^([+-]?)(\d+)([KMG]?)$/i.exec(word);
    if (!m) return no(`长度「${word}」无效`);
    return { sign: m[1], n: +m[2] * 1024 ** ' KMG'.indexOf(m[3].toUpperCase() || ' ') };
};
/** The letters after a dash, and the rest. After `--` everything is a name. */
function letters(args: readonly string[], known: string) {
    const flags = new Set<string>();
    const rest: string[] = [];
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '--') return { flags, rest: [...rest, ...args.slice(i + 1)] };
        if (/^-./.test(a) && !/^-\d+$/.test(a)) for (const c of a.slice(1)) known.includes(c) ? flags.add(c) : no(`不认识选项「-${c}」`);
        else rest.push(a);
    }
    return { flags, rest };
}
/** Every one of them in turn: what goes wrong with one doesn't keep the others from being done. */
function each(cmd: string, paths: readonly string[], verb: string, act: (path: string) => Line[] | void): Line[] {
    if (!paths.length) no('缺少操作对象');
    return paths.flatMap(path => {
        try {
            return act(path) ?? [];
        } catch (e) {
            if (e instanceof Trouble) return [{ text: `${cmd}：不能${verb}「${path}」：${e.message}`, tone: 'bad' as const }];
            throw e;
        }
    });
}
/** Where `cp`, `mv` and `ln` put something: under the name given, or under its own in the directory given. */
function place(s: Sys, to: string, from: string, follow = true): Found {
    // A link to a directory is as good as the directory, whatever `follow` says of other links.
    const isDir = (() => {
        try {
            const { spot } = find(s, to);
            return !!spot && nodeAt(s, spot).kind === 'dir';
        } catch (e) {
            if (e instanceof Trouble && !follow) return false;
            throw e;
        }
    })();
    return find(s, isDir ? `${to.replace(/\/+$/, '')}/${base(from)}` : to, follow);
}
function copy(s: Sys, from: string, to: Found, deep: boolean) {
    const { spot } = find(s, from);
    if (!spot) return no(WHY.lost);
    const n = nodeAt(s, spot);
    if (n.kind === 'dir') {
        if (!deep) no(WHY.isDir);
        if (!may(s, n, R | X)) no(WHY.rights);
        const made = to.spot ?? create(s, to, 'dir', n.mode & 0o777);
        for (const name of Object.keys(n.list!)) {
            const inner = nodeAt(s, made).list![name];
            copy(s, `${from}/${name}`, { dir: made, name, ...(inner !== undefined && { spot: { disk: made.disk, id: inner } }) }, deep);
        }
        return;
    }
    if (!may(s, n, R)) no(WHY.rights);
    if (to.spot && equal(to.spot, spot)) no('二者是同一个文件');
    if (to.spot && nodeAt(s, to.spot).kind === 'dir') no(WHY.isDir);
    if (to.spot && !may(s, nodeAt(s, to.spot), W)) no(WHY.rights);
    write(s, to.spot ?? create(s, to, 'file', n.mode & 0o777), n.text, { bulk: n.bulk, hole: n.hole });
}
function remove(s: Sys, f: Found) {
    const at = f.spot!;
    const n = nodeAt(s, at);
    if (n.kind === 'dir') {
        if (Object.keys(n.list!).length && !may(s, n, R | W | X)) no(WHY.rights);
        for (const name of Object.keys(n.list!)) remove(s, { dir: at, name, spot: { disk: at.disk, id: n.list![name] } });
    }
    unlink(s, f);
}
const leave = (s: Sys, job: Job) => {
    s.jobs = s.jobs.filter(j => j !== job);
    job.open.forEach(o => drop(s, o));
};
function sift(s: Sys, args: string[], io: { in?: string[] }): string[] {
    if (!args.length) return io.in ?? [];
    return args.flatMap(p => (p === '-' ? io.in ?? [] : linesOf(source(s, p).n.text)));
}
function under(s: Sys, at: Spot, path: string, act: (path: string, at: Spot, n: Node) => void) {
    const n = nodeAt(s, at);
    act(path, at, n);
    if (n.kind !== 'dir' || !may(s, n, R | X)) return;
    for (const name of Object.keys(n.list!).sort(byName)) under(s, into(s, { disk: at.disk, id: n.list![name] }), `${path === '/' ? '' : path}/${name}`, act);
}
const onlyRoot = (s: Sys) => {
    if (s.user !== 'root') no(WHY.forbidden);
};

export const COMMANDS: Record<string, Prog> = {
    pwd: s => [s.path],
    whoami: s => [s.user],
    cd: (s, [to = '/']) => {
        const { spot } = find(s, to);
        if (!spot) return no(`${WHY.lost}：「${to}」`);
        if (nodeAt(s, spot).kind !== 'dir') no(`「${to}」不能进入：${WHY.notDir}`);
        if (!may(s, nodeAt(s, spot), X)) no(`「${to}」不能进入：${WHY.rights}`);
        const way = to.startsWith('/') ? [] : s.path.split('/').filter(Boolean);
        for (const w of to.split('/').filter(Boolean)) w === '..' ? way.pop() : w !== '.' && way.push(w);
        s.here = spot;
        s.path = `/${way.join('/')}`;
        return [];
    },
    ls: (s, args) => {
        const { flags, rest } = letters(args, 'laid');
        const show = (name: string, at: Spot | undefined): Line => {
            const n = at && nodeAt(s, at);
            if (!flags.has('l')) return flags.has('i') ? { row: [n ? String(n.id) : '?', name] } : name;
            const no = flags.has('i') ? [n ? String(n.id) : '?'] : [];
            if (!n) return { row: [...no, '?????????', '?', '?', '?', name] };
            return { row: [...no, modeOf(n), String(n.names), n.owner, whole(sizeOf(n)), n.kind === 'link' ? `${name} -> ${n.text}` : name] };
        };
        const paths = rest.length ? rest : ['.'];
        return each('ls', paths, '访问', path => {
            const fds = /^\/proc\/(\d+)\/fd\/?$/.exec(path);
            if (fds) {
                const job = s.jobs.find(j => j.pid === +fds[1]) ?? no(WHY.lost);
                if (s.user !== 'root' && s.user !== job.user) no(WHY.rights);
                return job.open.map(o => `${o.fd} -> ${o.path}${nodeAt(s, o).names > 0 ? '' : '（已删除）'}`);
            }
            const { spot } = find(s, path, !flags.has('l') || path.endsWith('/'));
            if (!spot) return no(WHY.lost);
            const n = nodeAt(s, spot);
            if (n.kind !== 'dir' || flags.has('d')) return [show(path, spot)];
            if (!may(s, n, R)) no(WHY.rights);
            const names = Object.keys(n.list!).filter(x => flags.has('a') || !x.startsWith('.')).sort(byName);
            const inside = may(s, n, X);
            const rows = names.map(x => show(x, inside ? into(s, { disk: spot.disk, id: n.list![x] }) : undefined));
            if (flags.has('a')) rows.unshift(show('.', spot), show('..', above(s, spot)));
            return paths.length > 1 ? [`${path}：`, ...rows] : rows;
        });
    },
    cat: (s, args, io) => {
        const { rest } = letters(args, 'n');
        if (!rest.length) return io.in ?? no('缺少操作对象');
        return each('cat', rest, '读取', path => {
            const { n } = source(s, path);
            return [...linesOf(n.text), ...(n.bulk || n.hole ? [{ raw: n.bulk + n.hole }] : [])];
        });
    },
    echo: (_, args) => [args.join(' ')],
    touch: (s, args) =>
        each('touch', letters(args, '').rest, '建立', path => {
            const f = find(s, path);
            if (!f.spot) create(s, f, 'file', 0o644);
        }),
    mkdir: (s, args) =>
        each('mkdir', letters(args, 'p').rest, '建立目录', path => {
            const f = find(s, path, false);
            if (f.spot) no(WHY.there);
            create(s, f, 'dir', 0o755);
        }),
    rmdir: (s, args) =>
        each('rmdir', letters(args, '').rest, '删除', path => {
            const f = find(s, path, false);
            if (!f.spot) return no(WHY.lost);
            const n = nodeAt(s, f.spot);
            if (n.kind !== 'dir') no(WHY.notDir);
            if (Object.keys(n.list!).length) no(WHY.notEmpty);
            if (!f.name || equal(f.spot, s.here)) no(WHY.busy);
            unlink(s, f);
        }),
    rm: (s, args) => {
        const { flags, rest } = letters(args, 'rf');
        return each('rm', rest, '删除', path => {
            const f = find(s, path, false);
            if (!f.spot) return flags.has('f') ? [] : no(WHY.lost);
            if (nodeAt(s, f.spot).kind === 'dir') {
                if (!flags.has('r')) no(WHY.isDir);
                if (!f.name) no(WHY.busy);
            }
            remove(s, f);
            return [];
        });
    },
    cp: (s, args) => {
        const { flags, rest } = letters(args, 'r');
        const to = rest.pop() ?? '';
        if (!rest.length) no('缺少目标');
        return each('cp', rest, '复制', path => copy(s, path, place(s, to, path), flags.has('r')));
    },
    mv: (s, args) => {
        const { rest } = letters(args, 'f');
        const to = rest.pop() ?? '';
        if (!rest.length) no('缺少目标');
        return each('mv', rest, '移动', path => {
            const from = find(s, path, false);
            if (!from.spot) return no(WHY.lost);
            if (!from.name) no(WHY.busy);
            const n = nodeAt(s, from.spot);
            const f = place(s, to, path, false);
            const there = f.dir ? nodeAt(s, f.dir).list![f.name] : undefined;
            const old = there === undefined ? undefined : { disk: f.dir.disk, id: there };
            if (old && equal(old, from.spot)) no('二者是同一个文件');
            for (let up = f.dir; n.kind === 'dir'; up = above(s, up)) {
                if (equal(up, from.spot)) no('目录不能移入它自己');
                if (equal(up, above(s, up))) break;
            }
            for (const d of [from.dir, f.dir]) if (!may(s, nodeAt(s, d), W | X)) no(WHY.rights);
            if (from.dir.disk !== f.dir.disk) {
                // Another disk: it's written there anew, and only then taken away here.
                copy(s, path, { ...f, ...(old && { spot: old }) }, true);
                remove(s, from);
                return;
            }
            const up = nodeAt(s, from.dir);
            if (up.mode & 0o1000 && ![n.owner, up.owner, 'root'].includes(s.user)) no(WHY.forbidden);
            if (old) {
                if (nodeAt(s, old).kind === 'dir') no(WHY.there);
                unlink(s, { ...f, spot: old });
            }
            delete up.list![from.name];
            nodeAt(s, f.dir).list![f.name] = n.id;
            if (n.kind === 'dir') {
                up.names--;
                nodeAt(s, f.dir).names++;
                n.up = f.dir.id;
            }
        });
    },
    ln: (s, args) => {
        const { flags, rest } = letters(args, 's');
        const [from, to = base(from ?? '')] = rest;
        if (!from) no('缺少操作对象');
        return each('ln', [to], '建立', () => {
            const f = place(s, to, from, false);
            if (f.spot) no(WHY.there);
            if (flags.has('s')) return void create(s, f, 'link', 0o777, { text: from });
            const { spot } = find(s, from, false);
            if (!spot) return no(`「${from}」不存在`);
            const n = nodeAt(s, spot);
            if (n.kind === 'dir') no('目录不允许有硬链接');
            if (spot.disk !== f.dir.disk) no(WHY.across);
            if (!may(s, nodeAt(s, f.dir), W | X)) no(WHY.rights);
            nodeAt(s, f.dir).list![f.name] = spot.id;
            n.names++;
        });
    },
    chmod: (s, [mode = '', ...paths]) => {
        const sum = (letters: string) => [...letters].reduce((m, c) => m | { r: 0o444, w: 0o222, x: 0o111, t: 0o1000, s: 0o4000 }[c]!, 0);
        const parts = mode.split(',').map(m => /^([ugoa]*)([+=-])([rwxts]*)$/.exec(m));
        if (!/^[0-7]{3,4}$/.test(mode) && parts.includes(null)) no(`模式「${mode}」无效`);
        return each('chmod', paths, '更改', path => {
            const { spot } = find(s, path);
            if (!spot) return no(WHY.lost);
            const n = nodeAt(s, spot);
            if (s.user !== 'root' && s.user !== n.owner) no(WHY.forbidden);
            if (/^\d+$/.test(mode)) return void (n.mode = parseInt(mode, 8));
            for (const [, who, how, what] of parts as RegExpExecArray[]) {
                const whom = !who || who.includes('a') ? 0o7777 : [...who].reduce((m, c) => m | { u: 0o4700, g: 0o70, o: 0o1007 }[c]!, 0);
                const bits = sum(what) & whom;
                n.mode = how === '+' ? n.mode | bits : how === '-' ? n.mode & ~bits : (n.mode & ~(whom & 0o777)) | bits;
            }
        });
    },
    chown: (s, [who = '', ...paths]) => {
        if (!(who in s.users)) no(`没有名为「${who}」的用户`);
        return each('chown', paths, '更改', path => {
            const { spot } = find(s, path);
            if (!spot) return no(WHY.lost);
            onlyRoot(s);
            Object.assign(nodeAt(s, spot), { owner: who, group: s.users[who], mode: nodeAt(s, spot).mode & 0o1777 });
        });
    },
    su: (s, [who = 'root']) => {
        if (!(who in s.users)) no(`没有名为「${who}」的用户`);
        if (s.user !== 'root' && !s.su.includes(who)) no(`用户 ${s.user} 不能成为 ${who}`);
        s.before.push(s.user);
        s.user = who;
        return [];
    },
    exit: s => {
        const was = s.before.pop();
        if (!was) return no('这已经是最初的用户');
        s.user = was;
        return [];
    },
    ps: s => [{ row: ['进程', '用户', '命令'] }, ...s.jobs.map(j => ({ row: [String(j.pid), j.user, j.name] }))],
    kill: (s, args) => {
        const hard = args.some(a => a === '-9' || a === '-KILL');
        return each('kill', args.filter(a => !a.startsWith('-')), '终止', pid => {
            const job = s.jobs.find(j => String(j.pid) === pid) ?? no('没有这个进程');
            if (s.user !== 'root' && s.user !== job.user) no(WHY.forbidden);
            if (!job.deaf || hard) leave(s, job);
        });
    },
    lsof: (s, args) => {
        const gone = args.includes('+L1');
        const paths = args.filter(a => a !== '+L1');
        const only = paths.map(p => find(s, p).spot ?? no(`「${p}」${WHY.lost}`));
        const rows = s.jobs.flatMap(j => (s.user === 'root' || s.user === j.user ? j.open.map(o => ({ j, o, n: nodeAt(s, o) })) : [])).filter(({ o, n }) => (!gone || n.names < 1) && (!only.length || only.some(x => equal(x, o))));
        return rows.length ? [{ row: ['命令', '进程', '描述符', '文件'] }, ...rows.map(({ j, o, n }) => ({ row: [j.name, String(j.pid), String(o.fd), `${o.path}${n.names > 0 ? '' : '（已删除）'}`] }))] : [];
    },
    df: (s, args) => {
        const { flags } = letters(args, 'ih');
        const of = [{ d: s.disks[0], path: '/' }, ...s.mounts.map(m => ({ d: s.disks[m.disk], path: m.path }))];
        const rows = of.map(({ d, path }) => {
            const [all, used] = flags.has('i') ? [d.inodes, inodesOn(d)] : [d.blocks, usedOn(d)];
            return { row: [d.name, ...[all, used, all - used].map(n => (flags.has('i') ? String(n) : `${n}K`)), path] };
        });
        return [{ row: ['磁盘', ...(flags.has('i') ? ['inode'] : ['容量']), '已用', '可用', '目录'] }, ...rows];
    },
    du: (s, args) => {
        const paths = letters(args, 'sh').rest;
        return each('du', paths.length ? paths : ['.'], '统计', path => {
            const { spot } = find(s, path, false);
            if (!spot) return no(WHY.lost);
            const seen = new Map<string, number>();
            under(s, spot, path, (_, at, n) => seen.set(`${at.disk} ${at.id}`, blocksOf(n)));
            return [{ row: [`${[...seen.values()].reduce((a, b) => a + b, 0)}K`, path] }];
        });
    },
    stat: (s, args) =>
        each('stat', args, '查看', path => {
            const { spot } = find(s, path, false);
            if (!spot) return no(WHY.lost);
            const n = nodeAt(s, spot);
            return [{ row: ['文件', n.kind === 'link' ? `${path} -> ${n.text}` : path] }, { row: ['inode', `${n.id}（${s.disks[spot.disk].name}）`] }, { row: ['名称', `${n.names} 个`] }, { row: ['长度', `${whole(sizeOf(n))} 字节`] }, { row: ['盘块', `${blocksOf(n)} 个`] }];
        }),
    find: (s, args) => {
        const from = args[0] && !args[0].startsWith('-') ? args.shift()! : '.';
        const tests: ((name: string, n: Node) => boolean)[] = [];
        while (args.length) {
            const [what, v = ''] = args.splice(0, 2);
            const count = (x: number) => (v.startsWith('+') ? x > +v.slice(1) : v.startsWith('-') ? x < +v.slice(1) : x === +v);
            if (what === '-name') tests.push(name => glob(v).test(name));
            else if (what === '-inum') tests.push((_, n) => count(n.id));
            else if (what === '-links') tests.push((_, n) => count(n.names));
            else if (what === '-user') tests.push((_, n) => n.owner === v);
            else if (what === '-type') tests.push((_, n) => ({ f: 'file', d: 'dir', l: 'link' })[v] === n.kind);
            else no(`不认识条件「${what}」`);
        }
        const { spot } = find(s, from);
        if (!spot) return no(`${WHY.lost}：「${from}」`);
        const out: Line[] = [];
        under(s, spot, from, (path, _, n) => void (tests.every(t => t(base(path), n)) && out.push(path)));
        return out;
    },
    mount: (s, [name, on]) => {
        if (!name) return [{ d: s.disks[0], path: '/' }, ...s.mounts.map(m => ({ d: s.disks[m.disk], path: m.path }))].map(({ d, path }) => ({ row: [d.name, path] }));
        onlyRoot(s);
        const disk = s.disks.findIndex(d => d.name === name.replace(/^\/dev\//, ''));
        if (disk < 0) no(`没有名为「${name}」的磁盘`);
        if (!disk || s.mounts.some(m => m.disk === disk)) no(`「${name}」已经挂载`);
        const { spot } = find(s, on ?? '');
        if (!spot) return no(WHY.lost);
        if (nodeAt(s, spot).kind !== 'dir') no(WHY.notDir);
        s.mounts.push({ on: spot, disk, path: on.startsWith('/') ? on : `${s.path === '/' ? '' : s.path}/${on}` });
        return [];
    },
    umount: (s, [what = '']) => {
        onlyRoot(s);
        const at = find(s, what).spot;
        const i = s.mounts.findIndex(m => s.disks[m.disk].name === what.replace(/^\/dev\//, '') || (at && at.id === ROOT && at.disk === m.disk));
        if (i < 0) no(`「${what}」没有挂载`);
        const { disk } = s.mounts[i];
        if (s.here.disk === disk || s.held?.some(h => h.disk === disk) || s.jobs.some(j => j.here?.disk === disk || j.open.some(o => o.disk === disk))) no(`「${what}」不能卸载：${WHY.busy}`);
        s.mounts.splice(i, 1);
        return [];
    },
    truncate: (s, args) => {
        const i = args.indexOf('-s');
        if (i < 0) no('缺少选项「-s」');
        const [, size] = args.splice(i, 2);
        const { sign, n } = amount(size ?? '');
        return each('truncate', args, '改变', path => {
            const at = target(s, path);
            const x = nodeAt(s, at);
            const long = Math.max(0, sign === '+' ? sizeOf(x) + n : sign === '-' ? sizeOf(x) - n : n);
            const text = new TextDecoder().decode(new TextEncoder().encode(x.text).slice(0, long)).replace(/�+$/, '');
            const bulk = Math.min(x.bulk, Math.max(0, long - bytes(text)));
            Object.assign(x, { text, bulk, hole: Math.max(0, long - bytes(text) - bulk) });
        });
    },
    tail: (s, args, io) => {
        const follow = args.includes('-f');
        const { many, rest } = count(args.filter(a => a !== '-f'), 10);
        if (follow && !rest.length) no('缺少操作对象');
        return sift(s, rest, io).slice(-many);
    },
    head: (s, args, io) => {
        const { many, rest } = count(args, 10);
        return sift(s, rest, io).slice(0, many);
    },
    sort: (s, args, io) => {
        const { flags, rest } = letters(args, 'rnu');
        const all = sift(s, rest, io).sort((a, b) => (flags.has('n') ? parseFloat(a) - parseFloat(b) || byName(a, b) : byName(a, b)));
        if (flags.has('r')) all.reverse();
        return flags.has('u') ? [...new Set(all)] : all;
    },
    uniq: (s, args, io) => {
        const { flags, rest } = letters(args, 'cd');
        const runs: [string, number][] = [];
        for (const l of sift(s, rest, io)) runs.length && runs[runs.length - 1][0] === l ? runs[runs.length - 1][1]++ : runs.push([l, 1]);
        return runs.filter(([, n]) => !flags.has('d') || n > 1).map(([l, n]) => (flags.has('c') ? `${n} ${l}` : l));
    },
    wc: (s, args, io) => {
        const { flags, rest } = letters(args, 'lcm');
        const text = textOf(sift(s, rest, io));
        const all = [...(!flags.size || flags.has('l') ? [linesOf(text).length] : []), ...(!flags.size || flags.has('c') ? [bytes(text)] : []), ...(flags.has('m') ? [[...text].length] : [])];
        return [[...all, ...rest].join(' ')];
    },
    grep: (s, args, io) => {
        const { flags, rest } = letters(args, 'vcn');
        const [what, ...paths] = rest;
        if (what === undefined) no('缺少操作对象');
        const hits = sift(s, paths, io).map((l, i) => [l, i] as const).filter(([l]) => l.includes(what) !== flags.has('v'));
        return flags.has('c') ? [String(hits.length)] : hits.map(([l, i]) => (flags.has('n') ? `${i + 1}:${l}` : l));
    },
    tee: (s, args, io) => {
        const { flags, rest } = letters(args, 'a');
        const all = io.in ?? [];
        return [...all, ...(rest.length ? each('tee', rest, '写入', path => write(s, target(s, path), textOf(all), { append: flags.has('a') })) : [])];
    },
};
/** `-n 3` or `-3`. */
function count(args: string[], usual: number) {
    const rest = [...args];
    const i = rest.findIndex(a => /^-\d+$/.test(a) || a === '-n');
    if (i < 0) return { many: usual, rest };
    const [flag, next] = rest.splice(i, rest[i] === '-n' ? 2 : 1);
    const many = flag === '-n' ? +next : +flag.slice(1);
    return Number.isInteger(many) ? { many, rest } : no(`行数「${next}」无效`);
}

/* ── the shell ── */

function glob(word: string) {
    return new RegExp(`^${word.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
}
type Word = { text: string; bare: boolean };
/** A line's words. What's in quotes stays as it is; signs are words of their own. */
function words(line: string): Word[] {
    const out: Word[] = [];
    let now: Word | undefined;
    for (const m of line.matchAll(/"([^"]*)"?|'([^']*)'?|(>>|&&|[<>|&;])|(\s+)|\\(.)|([^\s"'<>|&;\\]+)/g)) {
        if (m[4] !== undefined) now = undefined;
        else if (m[3]) {
            out.push({ text: m[3], bare: true });
            now = undefined;
        } else {
            const text = m[1] ?? m[2] ?? m[5] ?? m[6];
            if (!now) out.push((now = { text: '', bare: true }));
            now.text += text;
            now.bare &&= m[6] !== undefined;
        }
    }
    return out;
}
const rawOf = (l: Line) => (typeof l !== 'string' && 'raw' in l ? l.raw : 0);
/** A line as a pipe would carry it. */
export const plainOf = (l: Line) => (typeof l === 'string' ? l : 'row' in l ? l.row.join(' ') : 'raw' in l ? `（${whole(l.raw)} 字节，不是文字）` : l.text);
const isBad = (l: Line): l is { text: string; tone: 'bad' } => typeof l !== 'string' && 'tone' in l;

/** A path with stars in it is every path it fits, if there's any: the stars may stand in any of its names. */
function spread(s: Sys, w: Word): string[] {
    if (!w.bare || !/[*?]/.test(w.text)) return [w.text];
    const parts = w.text.split('/');
    let ways = [''];
    parts.forEach((part, i) => {
        const more = i < parts.length - 1;
        if (!/[*?]/.test(part)) {
            ways = ways.map(way => way + part + (more ? '/' : ''));
            return;
        }
        ways = ways.flatMap(way => {
            try {
                const { spot } = find(s, way || '.');
                const n = spot && nodeAt(s, spot);
                if (n?.kind !== 'dir' || !may(s, n, R)) return [];
                const fit = Object.keys(n.list!).filter(x => (part.startsWith('.') || !x.startsWith('.')) && glob(part).test(x)).sort(byName);
                // More is to come after it: it has to be a directory, or lead to one.
                return fit.filter(x => !more || isDir(s, way + x)).map(x => way + x + (more ? '/' : ''));
            } catch {
                return [];
            }
        });
    });
    // Behind the last star there may be a name that isn't there.
    const fit = ways.filter(way => {
        try {
            return !!find(s, way, false).spot;
        } catch {
            return false;
        }
    });
    return fit.length ? fit : [w.text];
}
const isDir = (s: Sys, path: string) => {
    try {
        const { spot } = find(s, path);
        return !!spot && nodeAt(s, spot).kind === 'dir';
    } catch {
        return false;
    }
};

function pipe(s: Sys, list: Word[], programs: Record<string, Prog>, aside: boolean): Ran {
    const says: Line[] = [];
    let flow: string[] | undefined;
    let ok = true;
    const parts: Word[][] = [[]];
    for (const w of list) w.bare && w.text === '|' ? parts.push([]) : parts[parts.length - 1].push(w);
    parts.forEach((part, i) => {
        const argv: string[] = [];
        let out: { at: Spot; append: boolean } | undefined;
        const fail = (text: string) => {
            says.push({ text, tone: 'bad' });
            ok = false;
            flow = [];
        };
        // The shell opens the files first, and only then starts the command.
        for (let j = 0; j < part.length; j++) {
            const w = part[j];
            if (!w.bare || !['>', '>>', '<'].includes(w.text)) {
                argv.push(...spread(s, w));
                continue;
            }
            const path = part[++j]?.text;
            if (path === undefined) return fail(`「${w.text}」之后缺少文件的名称`);
            try {
                if (w.text === '<') flow = linesOf(source(s, path).n.text);
                else {
                    out = { at: target(s, path), append: w.text === '>>' };
                    if (!out.append) write(s, out.at, '');
                }
            } catch (e) {
                if (!(e instanceof Trouble)) throw e;
                return fail(`不能打开「${path}」：${e.message}`);
            }
        }
        const [cmd, ...args] = argv;
        if (!cmd) return;
        // A command may take away the very file it writes into: that's gone only when the shell has closed it.
        if (out) s.held = [...(s.held ?? []), out.at];
        try {
            let prog: Prog | undefined = Object.hasOwn(COMMANDS, cmd) ? COMMANDS[cmd] : undefined;
            let as = s.user;
            if (!prog) {
                const it = (() => {
                    if (cmd.includes('/')) return find(s, cmd).spot;
                    try {
                        return find(s, `/bin/${cmd}`).spot;
                    } catch {
                        return undefined;
                    }
                })();
                const n = it && nodeAt(s, it);
                if (!n) return fail(cmd.includes('/') ? `不能执行「${cmd}」：${WHY.lost}` : `没有名为「${cmd}」的命令`);
                if (n.kind === 'dir') return fail(`不能执行「${cmd}」：${WHY.isDir}`);
                if (!may(s, n, X)) return fail(`不能执行「${cmd}」：${WHY.rights}`);
                prog = programs[n.does ?? ''];
                if (!prog) return fail(`不能执行「${cmd}」：它不是程序`);
                if (n.mode & 0o4000) as = n.owner;
            }
            if (aside) {
                // It goes on by itself, and holds open what it reads.
                const open = args.filter(a => !a.startsWith('-')).map((path, k) => ({ fd: k + 3, path: path.startsWith('/') ? path : `${s.path === '/' ? '' : s.path}/${path}`, ...source(s, path).spot }));
                s.jobs.push({ pid: s.pid, name: argv.join(' '), user: s.user, open });
                says.push(`[${s.jobs.length}] ${s.pid}`);
                s.pid += 7;
                return;
            }
            const real = s.user;
            s.user = as;
            let lines: Line[];
            try {
                lines = prog(s, args, { in: flow });
            } finally {
                // `su` and `exit` are meant to change who it is.
                if (as !== real) s.user = real;
            }
            const bad = lines.filter(isBad);
            if (bad.length) ok = false;
            const good = lines.filter(l => !isBad(l));
            if (out) {
                says.push(...bad);
                // Bytes that were never written in the one are written as zeros in the other.
                write(s, out.at, textOf(good.filter(l => !rawOf(l)).map(plainOf)), { append: true, bulk: good.reduce((n, l) => n + rawOf(l), 0) });
                flow = [];
            } else if (i < parts.length - 1) {
                says.push(...bad);
                flow = good.map(plainOf);
            } else says.push(...lines);
        } catch (e) {
            if (!(e instanceof Trouble)) throw e;
            fail(`${cmd}：${e.message}`);
        } finally {
            if (out) {
                s.held!.pop();
                if (!s.held!.length) delete s.held;
                drop(s, out.at);
            }
        }
    });
    return { says, ok };
}

/** Everything typed so far, from the beginning: the system it comes to, and what each command said, as the command line shows it. `after` looks on after each of them. */
export function session(from: Setup, lines: readonly string[], programs?: Record<string, Prog>, after?: (s: Sys, ask: string) => void) {
    const s = boot(from);
    const turns = lines.map(ask => {
        const prompt = promptOf(s);
        const says = sh(s, ask, programs).says.map(l => (typeof l !== 'string' && 'raw' in l ? { text: plainOf(l), tone: 'quiet' as const } : l));
        after?.(s, ask);
        return { prompt, ask, says };
    });
    return { s, turns, prompt: promptOf(s) };
}
export const promptOf = (s: Sys) => `${s.user === 'root' ? '' : `${s.user} `}${s.path} ${s.user === 'root' ? '#' : '$'} `;
/** What Tab can finish: the commands, the programs, and the names of what's here. */
export const namesIn = (s: Sys) => {
    const n = nodeAt(s, s.here);
    return [...Object.keys(COMMANDS), ...Object.keys(look(s, '/bin')?.list ?? {}), ...Object.entries(n.list ?? {}).map(([x, id]) => (nodeAt(s, { disk: s.here.disk, id }).kind === 'dir' ? `${x}/` : x))];
};

/** One line typed into the shell, and all that comes of it. The system is changed in place. */
export function sh(s: Sys, line: string, programs: Record<string, Prog> = {}): Ran {
    const says: Line[] = [];
    let ok = true;
    let now: Word[] = [];
    let skip = false;
    const go = (aside = false) => {
        if (now.length && !skip) {
            const r = pipe(s, now, programs, aside);
            says.push(...r.says);
            ok = r.ok;
        }
        now = [];
    };
    for (const w of words(line)) {
        if (!w.bare || !['&&', ';', '&'].includes(w.text)) {
            now.push(w);
            continue;
        }
        go(w.text === '&');
        skip = w.text === '&&' ? skip || !ok : false;
    }
    go();
    return { says, ok };
}
