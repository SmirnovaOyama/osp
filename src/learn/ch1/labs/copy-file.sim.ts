import { Fault } from '../../lang/parse.ts';
import { apart, say, type Piece } from '../../lang/pieces.ts';
import { compile, start, step, type Call, type Cell, type Program } from '../../lang/run.ts';

/* A program that copies a photograph, and a kernel that carries out each of
   its calls, says what came of it in one number, and never says more. The
   program is tried on several disks, and in the last level the power fails
   after every one of its calls; what's shown is the first time it goes wrong.
   All sizes are in KB. */

export const PHOTO = '照片';
export const COPY = '备份';
export const BUFFER = 64;

/** Given over the reader's own lines, which may declare the same names again. */
export const BEFORE = `int in = open("${PHOTO}"), out, n;`;
export const START = `out = creat("${COPY}");\nn = read(in);\nwrite(out, ${BUFFER});`;

/** Some KB in a row out of a picture: the new one, the one the old copy is of, or nothing but zeros. */
export interface Slice {
    of: 'new' | 'old' | 'zero';
    from: number;
    len: number;
}
interface Disk {
    photo: number;
    /** An old copy, half as large as the photograph. */
    old?: true;
    room: number;
}

const [PLAIN, SAME, FULL, SHORT]: Disk[] = [
    { photo: 150, room: 400 },
    { photo: 150, old: true, room: 400 },
    { photo: 150, room: 100 },
    // Here it's the last write that doesn't fit, and no other comes after it to fail outright.
    { photo: 150, room: 130 },
];
const LARGE: Disk = { photo: 480, room: 900 };
/** Too small for the photograph even with the old copy gone. */
const TIGHT: Disk = { photo: 150, old: true, room: 70 };

export interface Level {
    disks: readonly Disk[];
    /** The old copy has to outlive a copying that fails. */
    keep?: true;
    /** The power fails, sooner or later. */
    dark?: true;
    learnt: string;
    hints: readonly string[];
}
export const LEVELS: readonly Level[] = [
    {
        disks: [PLAIN, LARGE],
        learnt: '程序每次只写入实际读出的数量，直到读出 0 KB 为止，复制因此不受文件大小的限制。',
        hints: ['程序每次至多从照片读出 64 KB，照片却有 150 KB。', '照片读完以后，程序仍然可以再次读取，只是读出 0 KB。', '最后一次读出的数据不足 64 KB，缓冲区的其余部分仍是上一次的内容。'],
    },
    {
        disks: [PLAIN, SAME, FULL, SHORT, { ...LARGE, old: true }],
        learnt: '系统不替程序判断成败，它只给出实际写入的数量。程序每次都检查这个数量，才能如实报告结果。',
        hints: ['磁盘上已有「备份」时，程序无法新建同名的文件，此后的写入也全部失败。', '磁盘将满时，系统只写入一部分数据，实际数量便小于程序要求的数量。', '程序执行到末尾，等于报告成功，而写入一半的残片仍以「备份」的名称留在磁盘上。'],
    },
    {
        disks: [TIGHT, PLAIN, SAME, FULL, SHORT, { ...LARGE, old: true }],
        keep: true,
        learnt: '两个文件以不同的名称同时存在。程序确认新备份完整以后，才舍弃旧备份。',
        hints: ['旧备份占用 75 KB，磁盘剩余 70 KB，即使删除旧备份，150 KB 的照片仍然无法存入。', '照片全部写入之前，程序无从得知空间是否足够。', '两个名称不同的文件可以同时存在，而 `rename` 能够更换文件的名称。'],
    },
    {
        disks: [SAME, TIGHT, PLAIN, FULL, SHORT, { ...LARGE, old: true }],
        keep: true,
        dark: true,
        learnt: '数据写入文件之后，可能仍在内存中。程序首先使数据到达磁盘，然后一步改名，旧备份才不会丢失。',
        hints: ['断电可以发生在程序的任何两步之间。', '`rename` 遇到同名的文件时，一步便以新换旧，不会停在中间。', '系统推迟写入数据，却可能先把文件的新名称写入磁盘。'],
    },
];

interface Node {
    data: Slice[];
    /** How much of it has reached the disk itself: the rest is still in memory. */
    safe: number;
    /** How many hold it open. It takes up room as long as any do, whether or not it has a name. */
    open: number;
    named: boolean;
}
export interface Shown {
    name: string;
    data: readonly Slice[];
    safe: number;
}
export interface Frame {
    /** Where the program is; not in it any more once it has ended. */
    line?: number;
    call: string;
    /** What the kernel gave back, and in a few words why. */
    ret?: number;
    note?: string;
    bad?: boolean;
    files: readonly Shown[];
    buf: readonly Slice[];
    /** What the program keeps under `n`; gone, with all of the memory, once the power has failed. */
    n?: number;
    room: number;
}
export interface Run {
    frames: Frame[];
    won: boolean;
    says: string;
    /** The line that can't be run, or never ends. */
    line?: number;
    /** Which of the disks is shown, and how large its photograph is. */
    nth: number;
    photo: number;
}

/** After so many calls nobody would think that it's still copying. */
const MOST = 160;

export const sizeOf = (data: readonly Slice[]) => data.reduce((sum, s) => sum + s.len, 0);
const join = (...all: Slice[]): Slice[] =>
    all.reduce<Slice[]>((out, s) => {
        const last = out[out.length - 1];
        if (!s.len) return out;
        if (last?.of === s.of && (s.of === 'zero' || last.from + last.len === s.from)) last.len += s.len;
        else out.push({ ...s });
        return out;
    }, []);
/** From `a` up to `b`. */
const cut = (data: readonly Slice[], a: number, b: number): Slice[] => {
    let at = 0;
    return join(
        ...data.map(s => {
            const [from, to] = [Math.max(a, at), Math.min(b, at + s.len)];
            const out = { of: s.of, from: s.from + from - at, len: Math.max(0, to - from) };
            at += s.len;
            return out;
        }),
    );
};
const whole = (of: Slice['of'], len: number): Slice[] => [{ of, from: 0, len }];
const is = (data: readonly Slice[] | undefined, of: Slice['of'], len: number) => data?.length === 1 && data[0].of === of && data[0].from === 0 && data[0].len === len;

class Kernel {
    d: Disk;
    names = new Map<string, Node>();
    fds: ({ node: Node; at: number; way: 'r' | 'w' } | undefined)[] = [undefined, undefined, undefined];
    room: number;
    buf = whole('zero', BUFFER);
    frames: Frame[] = [];
    exit?: number;
    event?: Pick<Frame, 'call' | 'ret' | 'note' | 'bad'>;
    /** What the last read gave, and whether it has been written since. */
    got?: number;
    written = true;
    /** The first thing done to the data that makes a bad copy of it. */
    slip?: string;
    /** A file of its own to write into has been there. */
    made = false;
    /** The program's `n`, for whoever watches. */
    n = 0;
    /** The write that found the disk full, and whether the old copy had been given up by then. */
    short?: { n: number; ret: number; gave: boolean };
    refused = false;

    constructor(d: Disk) {
        this.d = d;
        this.room = d.room;
        this.names.set(PHOTO, { data: whole('new', d.photo), safe: d.photo, open: 0, named: true });
        if (d.old) this.names.set(COPY, { data: whole('old', d.photo / 2), safe: d.photo / 2, open: 0, named: true });
    }
    shoot(line?: number) {
        const files = [...this.names].map(([name, f]) => ({ name, data: f.data.slice(), safe: f.safe }));
        this.frames.push({ line, ...(this.event ?? { call: '' }), files, buf: this.buf, n: this.n, room: this.room });
        this.event = undefined;
    }
    say(call: string, ret: number, note?: string, bad = ret < 0) {
        this.event = { call, ret, note, bad };
        return ret;
    }
    hold(node: Node, way: 'r' | 'w') {
        node.open++;
        return this.fds.push({ node, at: 0, way }) - 1;
    }
    drop(node: Node) {
        if (!node.open && !node.named) this.room += sizeOf(node.data);
    }
    open(name: string) {
        const node = this.names.get(name);
        const call = `open("${name}")`;
        return node ? this.say(call, this.hold(node, 'r')) : this.say(call, -1, '没有这个文件');
    }
    creat(name: string) {
        const call = `creat("${name}")`;
        if (this.names.has(name)) {
            if (name === COPY) this.refused = true;
            return this.say(call, -1, '已有同名文件');
        }
        const node: Node = { data: [], safe: 0, open: 0, named: true };
        this.made = true;
        this.names.set(name, node);
        return this.say(call, this.hold(node, 'w'));
    }
    unlink(name: string) {
        const node = this.names.get(name);
        const call = `unlink("${name}")`;
        if (!node) return this.say(call, -1, '没有这个文件');
        this.names.delete(name);
        node.named = false;
        this.drop(node);
        return this.say(call, 0);
    }
    rename(from: string, to: string) {
        const node = this.names.get(from);
        const call = `rename("${from}", "${to}")`;
        if (!node) return this.say(call, -1, '没有这个文件');
        const was = this.names.get(to);
        if (was === node) return this.say(call, 0);
        this.names.delete(from);
        this.names.set(to, node);
        if (was) {
            was.named = false;
            this.drop(was);
        }
        return this.say(call, 0);
    }
    close(fd: number) {
        const f = this.fds[fd];
        if (!f) return this.say(`close(${fd})`, -1, '文件没有打开');
        this.fds[fd] = undefined;
        f.node.open--;
        this.drop(f.node);
        return this.say(`close(${fd})`, 0);
    }
    fsync(fd: number) {
        const f = this.fds[fd];
        if (!f) return this.say(`fsync(${fd})`, -1, '文件没有打开');
        f.node.safe = sizeOf(f.node.data);
        return this.say(`fsync(${fd})`, 0);
    }
    read(fd: number) {
        const f = this.fds[fd];
        const call = `read(${fd})`;
        if (f?.way !== 'r') return this.say(call, -1, '文件不能读取');
        const got = cut(f.node.data, f.at, f.at + BUFFER);
        const n = sizeOf(got);
        if (n && this.got && !this.written) this.slip ??= `程序读出 ${this.got} KB，没有写入，便又读入下一段，前一段因此丢失。`;
        f.at += n;
        // What came last lies over the beginning of what was there.
        this.buf = join(...got, ...cut(this.buf, n, BUFFER));
        [this.got, this.written] = [n, false];
        return this.say(call, n, n ? undefined : '已经读完');
    }
    write(fd: number, n: number) {
        const f = this.fds[fd];
        const call = `write(${fd}, ${n})`;
        if (f?.way !== 'w') {
            this.slip ??= this.made ? '程序写入的并不是新建的文件，数据因此没有到达磁盘。' : '程序没有新建文件，读出的数据因此无处写入。';
            return this.say(call, -1, this.made ? '文件不能写入' : '尚未新建文件');
        }
        if (n < 0 || n > BUFFER) return this.say(call, -1, n < 0 ? '数量无效' : '超出缓冲区');
        if (n || (this.got && !this.written)) {
            if (this.got === undefined) this.slip ??= `程序尚未读出照片，缓冲区全部为 0，程序却已写入 ${n} KB。`;
            else if (n > this.got) this.slip ??= `程序读出 ${this.got} KB，却写入 ${n} KB，把缓冲区中上一次的数据又写了一遍。`;
            else if (this.written) this.slip ??= '缓冲区的内容没有更换，程序便把同一段数据写入了两次。';
            else if (n < this.got) this.slip ??= `程序读出 ${this.got} KB，却只写入 ${n} KB，照片因此残缺。`;
            this.written = true;
        }
        const ret = Math.min(n, this.room);
        f.node.data = join(...f.node.data, ...cut(this.buf, 0, ret));
        this.room -= ret;
        if (ret === n) return this.say(call, n);
        this.short ??= { n, ret: ret || -1, gave: !!this.d.old && !is(this.names.get(COPY)?.data, 'old', this.d.photo / 2) };
        return this.say(call, ret || -1, '磁盘已满', true);
    }
    leave(code: number, said = true) {
        this.exit = code;
        // All that it held open is given back.
        for (const f of this.fds)
            if (f) {
                f.node.open--;
                this.drop(f.node);
            }
        this.fds = [];
        this.event = { call: said ? `exit(${code})` : '程序执行完毕', note: code ? '报告失败' : '报告成功' };
    }
}

type K = { host: Kernel };
const named = (run: (k: Kernel, name: string) => number): Call<Kernel> => ({ takes: 1, run: ([name]: Cell[], { host }: K) => run(host, String(name)) });
const numbered = (run: (k: Kernel, fd: number) => number): Call<Kernel> => ({ takes: 1, run: ([fd]: Cell[], { host }: K) => run(host, Number(fd)) });
const CALLS: Record<string, Call<Kernel>> = {
    open: named((k, name) => k.open(name)),
    creat: named((k, name) => k.creat(name)),
    unlink: named((k, name) => k.unlink(name)),
    rename: { takes: 2, run: ([a, b]: Cell[], { host }) => host.rename(String(a), String(b)) },
    read: numbered((k, fd) => k.read(fd)),
    write: { takes: 2, run: ([fd, n]: Cell[], { host }) => host.write(Number(fd), Number(n)) },
    close: numbered((k, fd) => k.close(fd)),
    fsync: numbered((k, fd) => k.fsync(fd)),
    exit: {
        takes: 1,
        run: ([code]: Cell[], cx) => {
            cx.host.leave(Number(code));
            cx.exit();
        },
    },
};

function prepare(code: string): Program<Kernel> {
    const bare = `${BEFORE}\n${code}`;
    try {
        return compile(`${BEFORE} {\n${code}\n}`, { calls: CALLS });
    } catch (e) {
        // What's wrong is said of the code as the reader sees it, without the brackets round it.
        compile(bare, { calls: CALLS });
        throw e;
    }
}

interface Tried {
    k: Kernel;
    says?: string;
    line?: number;
}

/** What's wrong with how it all ended; nothing, if it's as it should be. */
function verdict(k: Kernel, keep: boolean, all: readonly Piece[]): string | undefined {
    const { d, exit, short } = k;
    const data = (name: string) => k.names.get(name)?.data;
    const copy = data(COPY);
    const lies = exit === 0;
    if (!is(data(PHOTO), 'new', d.photo)) return `程序报告${lies ? '成功' : '失败'}，然而用户原来的「${PHOTO}」已经不存在。`;
    const old = is(copy, 'old', d.photo / 2);
    const others = [...k.names].filter(([name]) => name !== PHOTO && name !== COPY);
    const left = others[0] && `「${others[0][0]}」`;
    if (is(copy, 'new', d.photo)) {
        if (!lies) return `「${COPY}」是完整的，程序却报告失败。`;
        return left && `复制已经完成，磁盘上却仍留有${left}，它占用 ${sizeOf(others[0][1].data)} KB。`;
    }
    if (!lies) {
        if (d.photo <= d.room) return k.refused ? `磁盘上已有「${COPY}」，程序无法新建同名的文件，便放弃了复制，而磁盘的空间足够。` : '磁盘的空间足够，程序却报告失败，照片没有复制完成。';
        if (keep && d.old && !old) return short?.gave ? '程序先放弃了旧备份，空间仍然不足。复制失败，用户一份完整的备份也没有。' : `复制没有成功，程序却改动了旧的「${COPY}」，用户一份完整的备份也没有。`;
        if (copy && !old) return `程序如实报告失败，却留下了残缺的「${COPY}」，用户会误以为它是完整的。`;
        return left && `程序如实报告失败，残缺的${left}却仍然占用 ${sizeOf(others[0][1].data)} KB。`;
    }
    if (short) return `程序要求写入 ${short.n} KB，磁盘已满，${short.ret < 0 ? '写入失败' : `实际数量只有 ${short.ret} KB`}，程序却仍然报告成功。`;
    if (k.refused && old) return `磁盘上已有「${COPY}」，程序无法新建同名的文件，照片没有写入任何文件，程序却报告成功。`;
    if (k.slip) return k.slip;
    if (!copy) return `程序报告成功，磁盘上却没有「${COPY}」${left ? `，新的文件名为${left}` : ''}。`;
    if (old) return `程序报告成功，「${COPY}」却仍是旧的照片。`;
    const size = sizeOf(copy);
    if (size) return `照片有 ${d.photo} KB，程序只复制了 ${size} KB，便报告成功。`;
    const loop = passed(all, new Set(k.frames.map(f => f.line)));
    if (loop) {
        // As it stood on the way to the loop: a later read may have changed it since.
        const { n } = k.frames.filter(f => (f.line ?? Infinity) < loop.line).pop() ?? { n: 0 };
        return `${/\bn\b/.test(say(loop.if!)) ? `n 为 ${n}，` : ''}第 ${loop.line} 行的重复一次也没有执行，「${COPY}」因此是一个空文件。`;
    }
    return k.got ? `程序读出照片，却没有写入新文件，「${COPY}」因此是一个空文件。` : `程序报告成功，「${COPY}」却是一个空文件。`;
}
type Loop = Extract<Piece, { k: 'while' | 'for' }>;
/** A loop that was come to and never entered: nothing in it was ever done. */
function passed(all: readonly Piece[], done: ReadonlySet<number | undefined>): Loop | undefined {
    const linesOf = (list: readonly Piece[]): number[] => list.flatMap(p => [p.line, ...('a' in p ? linesOf(p.a) : []), ...('b' in p && p.b ? linesOf(p.b) : [])]);
    for (const p of all) {
        if (!('a' in p)) continue;
        const own = linesOf(p.a);
        // One that's written on a single line can't be told from what it's in.
        if ((p.k === 'while' || p.k === 'for') && p.if && own.length && !own.some(l => l === p.line || done.has(l))) return p;
        const deeper = passed([...p.a, ...('b' in p && p.b ? p.b : [])], done);
        if (deeper) return deeper;
    }
    return undefined;
}

function attempt(p: Program<Kernel>, all: readonly Piece[], d: Disk, keep: boolean): Tried {
    const k = new Kernel(d);
    let line = 1;
    // It's the third that's given; whoever declares one of the same name goes on with that.
    const n = Math.max(2, ...p.ops.filter(o => o.name === 'n' && (o.op === 'get' || o.op === 'put')).map(o => o.a!));
    try {
        const w = start(p, [{}], k);
        const [q] = w.procs;
        while (!q.over) {
            // Its last step takes the variables away with it, so they're held on to.
            const { vars } = q.frames[0];
            line = step(p, w, 0)!.line;
            k.n = Number(vars[n] ?? 0);
            k.shoot(line);
            if (k.frames.length < MOST) continue;
            const why = k.short ? '磁盘早已写满，' : k.got === 0 ? '照片早已读完，' : k.frames[k.frames.length - 1].ret === -1 ? '同一步骤一再失败，' : '';
            // It goes on as it began: the beginning and the end tell all of it.
            k.frames.splice(20, MOST - 21);
            return { k, says: `${why}第 ${line} 行所在的重复${why && '却'}始终没有结束。`, line };
        }
        if (k.exit === undefined) {
            k.leave(Number(q.stack.pop() ?? 0), false);
            k.shoot();
        }
    } catch (e) {
        if (!(e instanceof Fault)) throw e;
        if (!k.frames.length) k.shoot(1);
        return { k, says: e.message, line: e.line };
    }
    return { k, says: verdict(k, keep, all) };
}

/** The power fails after frame `i`: what's left is what had reached the disk. */
function dark(d: Disk, before: Frame): Frame {
    const files = before.files.map(f => ({ ...f, data: cut(f.data, 0, f.safe) }));
    const all = d.room + d.photo + (d.old ? d.photo / 2 : 0);
    return { call: '断电', bad: true, files, buf: [], room: files.reduce((left, f) => left - sizeOf(f.data), all) };
}
function outage(k: Kernel): { frames: Frame[]; says: string } | undefined {
    const { photo } = k.d;
    for (const [i, f] of k.frames.entries()) {
        const after = dark(k.d, f);
        const find = (list: readonly Shown[], name: string) => list.find(x => x.name === name)?.data;
        const copy = find(after.files, COPY);
        if (is(copy, 'new', photo) || is(copy, 'old', photo / 2)) continue;
        const when = f.call.includes('(') && !f.call.startsWith('exit') ? `\`${f.call.slice(0, f.call.indexOf('('))}\` 之后断电` : '程序结束之后断电';
        const other = f.files.find(x => x.name !== PHOTO && x.name !== COPY);
        const before = find(f.files, COPY);
        const says = !copy
            ? `${when}，磁盘上没有「${COPY}」${other && sizeOf(other.data) ? `，只有名为「${other.name}」的文件` : ''}。`
            : is(before, 'new', photo)
              ? `${when}，照片的数据还在内存中，尚未到达磁盘，「${COPY}」${sizeOf(copy) ? '因此残缺' : '成了空文件'}。`
              : `${when}，旧备份已经不在，新的「${COPY}」还没有写完。`;
        return { frames: [...k.frames.slice(0, i + 1), after], says };
    }
}

export function judge(level: number, code: string): Run {
    const { disks, keep = false, dark: fails, learnt } = LEVELS[level];
    const shown = (nth: number, frames: Frame[], says: string, line?: number): Run => ({ frames, won: false, says, line, nth, photo: disks[nth].photo });
    let p: Program<Kernel>;
    try {
        p = prepare(code);
    } catch (e) {
        if (!(e instanceof Fault)) throw e;
        return shown(0, [fresh(level)], e.message, Math.min(e.line, code.split('\n').length + 1));
    }
    // Counted as the run counts them: the line that's given is the first.
    const all = apart(`\n${code}`);
    const tried = disks.map(d => attempt(p, all, d, keep));
    const nth = tried.findIndex(t => t.says);
    if (nth >= 0) return shown(nth, tried[nth].k.frames, tried[nth].says!, tried[nth].line);
    if (fails)
        for (const [i, { k }] of tried.entries()) {
            const out = k.d.old && outage(k);
            if (out) return shown(i, out.frames, out.says);
        }
    return { ...shown(0, tried[0].k.frames, learnt), won: true };
}

/** The first disk, before anything has been run. */
export function fresh(level: number): Frame {
    const k = new Kernel(LEVELS[level].disks[0]);
    k.shoot();
    return k.frames[0];
}
