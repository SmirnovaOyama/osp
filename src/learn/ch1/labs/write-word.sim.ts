import { Fault } from '../../lang/parse.ts';
import { compile, step, type Call, type Cell, type World } from '../../lang/run.ts';
import { between, rand, shuffled, type Rand } from '../../kit/rand.ts';

/* A disk that takes one command at a time and loses, without a word, whatever
   comes while it's busy. The reader writes write() on top of it, save() on top
   of that, and is then given another disk under the same save(). A program is
   tried on many disks; what's shown is the first it fails on. Time is counted
   in commands: how long the disk is busy is how many of them go by. */

/** The code each level begins with; the last one begins with what was written for the old disk. */
export const WRITE = 'seek(1);\nsector(4);\ndata(c);\ngo();';
export const SAVE = 'for (int i = 0; i < len; i++)\n  write(i, text[i]);\nreturn 0;';
/** What stands in for a save() nobody has written yet. */
export const KNOWN_SAVE = 'int k = 0;\nfor (int b = 0; b < n; b++)\n  if (free(b)) k += 1;\nif (k < len) return -1;\nk = 0;\nfor (int b = 0; k < len; b++)\n  if (free(b)) {\n    write(b, text[k]);\n    k += 1;\n  }\nreturn 0;';

export const TEXT = '春眠不觉晓';
const POEM = '桃红复含宿雨柳绿更带朝烟花落家童未扫莺啼山客犹眠';
/** What a block holds when it was written with nothing in the register. */
export const ZEROS = '000';

/** Lines given over and under the reader's own. */
export const BEFORE: readonly (readonly string[])[] = [['void write(int b, int c) {'], ['void write(int b, int c) {'], ['void write(int b, int c) { … }', 'int save() {'], ['void write(int b, int c) {']];
export const AFTER: readonly (readonly string[])[] = [['}'], ['}'], ['}'], ['}', 'int save() { /* 一字未改 */ }']];

export const LEARNT = [
    '磁盘比 CPU 慢得多，忙碌时又不接受命令。程序必须反复查询它的状态，待它空闲才发出下一条命令。',
    '`write()` 把盘块号换算为磁道和扇区。此后的程序只需给出盘块号，不再过问磁头如何移动。',
    '`save()` 先查明空间，再选取空闲的盘块。此后的用户只需给出文字，不再过问它存放在何处。',
    '每一层软件都把下一层的细节收进一条命令。硬件更换以后，只有 `write()` 需要改写，`save()` 照常工作。',
];
export const HINTS: readonly (readonly string[])[] = [
    ['磁盘忙碌时收到的命令一律丢失，它也不会报告任何错误。', '磁盘忙碌的时间每次都不相同，只有 `status()` 能够说明它何时结束。', '磁头移动同样需要时间，`seek()` 之后的磁盘又处于忙碌状态。'],
    ['`b` 的值每次都不相同，磁道号和扇区号应当随它改变。', '每条磁道有 6 个扇区，盘块从 0 号磁道起依次编号。', '同一个扇区在相邻的两条磁道上，盘块号总是相差 6。'],
    ['`free(b)` 能够说明盘块是否空闲，程序在写入之前需要这一信息。', '第 `i` 个字未必存入第 `i` 个盘块，文字和盘块需要分别计数。', '空间是否充足，应当在写入第一个字之前就有结论。'],
    ['新磁盘的每条磁道有 8 个扇区。', '`seek(d)` 从磁头目前的位置起算，而没有一条命令能够报告这个位置。', '磁头到达 0 号磁道以后，便不能继续向外移动。'],
];

export interface Frame {
    /** Where the program is, counted with the lines that are given. */
    line: number;
    /** The command that has just been given, and what came of it. */
    cmd: string;
    reply: 'done' | 'lost' | number;
    disk: readonly string[];
    track: number;
    sector: number;
    data: string;
    /** As the command came, not as it left. */
    busy: boolean;
    /** The block meant, and the one that was asked about. */
    target?: number;
    asked?: number;
    /** A block that should not have been written. */
    bad?: number;
    /** Which write() this belongs to. */
    call: number;
}
export interface Run {
    frames: Frame[];
    won: boolean;
    says: string;
    /** The line that can't be run. */
    line?: number;
    /** Which of how many disks is shown. */
    nth: number;
    of: number;
}
interface Setup {
    disk: string[];
    sectors: number;
    track: number;
    sector: number;
    /** How long it is still busy at first, and how long it will be each time after. */
    busy: number;
    spans: () => number;
    /** What write() is called with. None where save() does the calling. */
    calls?: [b: number, c: string][];
}

/* ── the disks ── */

const AGES = 5000;

const NAMES = ['论文', '照片', '账本', '乐谱', '书信'];
/** Whatever else is in a block has been written there by the reader's program. */
export const FILES: ReadonlySet<string> = new Set(NAMES);
/** Everything that isn't free belongs to somebody: a new file begins wherever there was a gap, and now and then without one. */
function filled(n: number, free: readonly number[], r?: Rand): string[] {
    let k = 0;
    return Array.from({ length: n }, (_, b) => {
        if (free.includes(b)) return '';
        if (b && (free.includes(b - 1) || (r && r() < 0.25))) k++;
        return NAMES[k % NAMES.length];
    });
}
const isFree = (x: string) => x === '';
const spans = (r: Rand, most = 7) => () => between(r, 1, most);
const given = (list: readonly number[], then: () => number) => {
    let i = 0;
    return () => list[i++] ?? then();
};
const scattered = (r: Rand, n: number, many: number) => shuffled(Array.from({ length: n }, (_, b) => b), r).slice(0, many);

function setups(level: number): Setup[] {
    const r = rand(level + 11);
    const any = (sectors: number, tracks: number) => ({ sectors, track: between(r, 0, tracks - 1), sector: between(r, 0, sectors - 1) });
    if (level === 0) {
        // The first is busy just long enough to lose one command and take the rest; two are busy for longer than anyone can wait without asking.
        const disk = filled(24, [5, 10, 11, 12, 16, 17, 18, 22, 23]);
        const first: Setup = { disk, sectors: 6, track: 0, sector: 1, busy: 1, spans: given([1], spans(r)), calls: [[10, '春']] };
        return [first, ...Array.from({ length: 19 }, (_, i): Setup => ({ ...any(6, 4), disk, busy: i === 9 ? AGES : between(r, 0, 9), spans: i === 14 ? given([AGES], spans(r, 9)) : spans(r, 9), calls: [[10, '春']] }))];
    }
    if (level === 1) {
        const all = [...POEM].map((c, b): [number, string] => [b, c]);
        return Array.from({ length: 6 }, (_, i): Setup => ({ ...any(6, 4), disk: Array<string>(24).fill(''), busy: i ? between(r, 0, 9) : 2, spans: spans(r), calls: i ? shuffled(all, r) : all }));
    }
    if (level === 2) {
        const quiet = { sectors: 6, track: 0, sector: 0, busy: 0, spans: () => 0 };
        const made: [number, number[]][] = [
            [24, [3, 8, 11, 12, 18, 19, 23]],
            [24, [5, 9, 14, 20]],
            [18, [2, 6, 7, 13, 17]],
            [12, [0, 4, 5, 8, 9, 11]],
            [24, []],
        ];
        return [
            ...made.map(([n, free]): Setup => ({ ...quiet, disk: filled(n, free) })),
            ...Array.from({ length: 25 }, (): Setup => {
                const n = between(r, 2, 4) * 6;
                return { ...quiet, disk: filled(n, scattered(r, n, between(r, 0, Math.min(n, 11))), r) };
            }),
        ];
    }
    return [
        { disk: filled(24, [3, 9, 12, 18, 21]), sectors: 8, track: 0, sector: 0, busy: 2, spans: spans(r, 4) },
        { disk: filled(24, [2, 5, 10, 16, 23]), sectors: 8, track: 2, sector: 6, busy: 1, spans: spans(r, 4) },
        ...Array.from({ length: 18 }, (): Setup => ({ ...any(8, 3), disk: filled(24, scattered(r, 24, between(r, 5, 9)), r), busy: between(r, 0, 9), spans: spans(r, 9) })),
    ];
}

/* ── one disk ── */

/** The start of a write(), told from outside: nobody else knows what it was asked for before it changes its arguments. */
const BEGIN = '__begin';
/** Steps a program may take: enough to ask until a wait of AGES is over, not enough to count past it twice. */
const MOST = 8000;

class Machine {
    s: Setup;
    level: number;
    disk: string[];
    track: number;
    sector: number;
    data = '';
    busy: number;
    frames: Frame[] = [];
    end?: string;
    call = -1;
    target?: number;
    want = '';
    /** Whether what keeps it busy is the head on its way. */
    moving = false;
    /** In this write(): how many commands were lost, the last of each kind with what it was lost to, and whether anything has been written. */
    lost = 0;
    last: Partial<Record<string, { cmd: string; lost?: string }>> = {};
    from = 0;
    wrote = false;
    bad?: number;
    /** What save() has put down so far, in the order it did. */
    put = '';
    event?: Pick<Frame, 'cmd' | 'reply' | 'asked'>;

    constructor(s: Setup, level: number) {
        this.s = s;
        this.level = level;
        this.disk = s.disk.slice();
        [this.track, this.sector, this.busy] = [s.track, s.sector, s.busy];
    }
    get tracks() {
        return this.disk.length / this.s.sectors;
    }
    shoot(line: number) {
        const { track, sector, data, target, bad, call, event, frames } = this;
        const f: Frame = { line, cmd: event?.cmd ?? '', reply: event?.reply ?? 'done', asked: event?.asked, disk: this.disk.slice(), track, sector, data, busy: event?.reply === 'lost' || (event?.cmd === 'status()' ? event.reply === 1 : this.busy > 0), target, bad, call };
        const same = (x?: Frame) => x?.cmd === f.cmd && x.reply === f.reply && x.cmd === 'status()';
        // A long wait is told by its beginning and its end.
        if (same(frames[frames.length - 1]) && same(frames[frames.length - 2])) frames.pop();
        frames.push(f);
        this.event = undefined;
    }
    pass() {
        this.busy = Math.max(0, this.busy - 1);
    }
    begin(b: number, c: string) {
        this.finish();
        if (this.end) return;
        [this.call, this.target, this.want, this.lost, this.last, this.wrote, this.from] = [this.call + 1, b, c, 0, {}, false, this.track];
    }
    /** A write() has come to its end: it should have written something. */
    finish() {
        if (this.end || this.target === undefined || this.wrote) return;
        const lost = this.lost > 1 ? `${this.lost} 条命令丢失，其中包括 \`go()\`` : '命令 `go()` 丢失';
        this.end = this.last.go ? `磁盘正忙，${lost}，${this.target} 号盘块仍然空白。` : `程序没有发出 \`go()\`，${this.target} 号盘块仍然空白。`;
    }
    command(cmd: string, does: () => void) {
        const lost = this.busy > 0 ? (this.moving ? '磁头正在移动' : '磁盘正忙') : undefined;
        this.event = { cmd, reply: lost ? 'lost' : 'done' };
        this.last[cmd.slice(0, cmd.indexOf('('))] = { cmd, lost };
        if (!lost) return does();
        this.lost++;
        this.pass();
    }
    seek(to: number) {
        this.command(`seek(${to})`, () => {
            this.from = this.track;
            this.track = Math.max(0, Math.min(this.tracks - 1, this.level === 3 ? this.track + to : to));
            this.moving = this.track !== this.from;
            this.busy = this.s.spans();
        });
    }
    choose(s: number) {
        this.command(`sector(${s})`, () => {
            if (s < 0 || s >= this.s.sectors) this.end = `每条磁道只有 0 至 ${this.s.sectors - 1} 号扇区，磁盘没有找到 \`sector(${s})\` 所指的扇区。`;
            else this.sector = s;
        });
    }
    go() {
        this.command('go()', () => {
            const b = this.track * this.s.sectors + this.sector;
            const was = this.disk[b];
            const word = this.data || ZEROS;
            this.disk[b] = word;
            this.data = '';
            this.moving = false;
            this.busy = this.s.spans();
            this.wrote = true;
            this.put += word;
            if (b !== this.target || word !== this.want) {
                this.bad = b;
                this.end = this.blame(b, was, word);
            }
        });
    }
    /** Why this block, or why this word: the first thing that went wrong on the way. */
    blame(b: number, was: string, word: string): string {
        const { seek, sector: chosen, data } = this.last;
        const over = was === '' ? '' : FILES.has(was) ? `，覆盖了「${was}」` : `，覆盖了「${was}」字`;
        if (word === ZEROS) return `${data?.lost ? `${data.lost}，命令 \`${data.cmd}\` 丢失` : '程序没有送入数据'}，磁盘把 ${b} 号盘块全部写为 0${over}。`;
        if (word !== this.want) return `程序送入的数据是 ${word}，而 ${this.target} 号盘块应当存放「${this.want}」字。`;
        const [track, sector] = [Math.floor(this.target! / this.s.sectors), this.target! % this.s.sectors];
        const effect = `「${word}」字写入 ${b} 号盘块${over || `，而不是 ${this.target} 号盘块`}。`;
        if (this.track !== track) {
            if (!seek) return `程序没有移动磁头，它仍在 ${this.track} 号磁道。${effect}`;
            if (seek.lost) return `磁盘正忙，命令 \`${seek.cmd}\` 丢失，磁头仍在 ${this.track} 号磁道。${effect}`;
            if (this.level === 3) return `磁头原在 ${this.from} 号磁道，\`${seek.cmd}\` ${this.from === this.track ? '没有移动它' : `使它移到 ${this.track} 号磁道`}。${effect}`;
        } else if (this.sector !== sector) {
            if (!chosen) return `程序没有选定扇区，扇区仍为 ${this.sector} 号。${effect}`;
            if (chosen.lost) return `${chosen.lost}，命令 \`${chosen.cmd}\` 丢失，扇区仍为 ${this.sector} 号。${effect}`;
        }
        return effect;
    }
    /** The third level's write(): it does what the reader's did, and nothing of how is seen. */
    write(b: number, c: string) {
        this.event = { cmd: `write(${b}, '${c}')`, reply: 'done', asked: b };
        if (!this.exists(b, 'write')) return;
        const was = this.disk[b];
        this.disk[b] = c;
        this.put += c;
        if (was === '') return;
        this.bad = b;
        this.end = `${b} 号盘块并不空闲，「${c}」字覆盖了「${was}」${FILES.has(was) ? '' : '字'}。`;
    }
    free(b: number) {
        if (!this.exists(b, 'free')) return 0;
        const free = +isFree(this.disk[b]);
        if (this.level === 2) this.event = { cmd: `free(${b})`, reply: free, asked: b };
        return free;
    }
    exists(b: number, what: string) {
        if (b >= 0 && b < this.disk.length) return true;
        this.end = `这张磁盘只有 0 至 ${this.disk.length - 1} 号盘块，\`${what}()\` 却访问了 ${b} 号盘块。`;
        return false;
    }
}

const CALLS: Record<string, Call<Machine>> = {
    status: {
        takes: 0,
        run: (_, { host: m }) => {
            const busy = +(m.busy > 0);
            m.event = { cmd: 'status()', reply: busy };
            m.pass();
            return busy;
        },
    },
    seek: { takes: 1, run: ([t]: number[], { host }) => host.seek(t) },
    sector: { takes: 1, run: ([s]: number[], { host }) => host.choose(s) },
    data: { takes: 1, run: ([c]: Cell[], { host: m }) => m.command(`data('${c}')`, () => void (m.data = String(c))) },
    go: { takes: 0, run: (_, { host }) => host.go() },
    [BEGIN]: { takes: 2, run: ([b, c]: Cell[], { host }) => host.begin(Number(b), String(c)) },
};
const FREE: Call<Machine> = { takes: 1, run: ([b]: number[], { host }) => host.free(b) };
const ON_BLOCKS: Record<string, Call<Machine>> = { free: FREE, write: { takes: 2, run: ([b, c]: Cell[], { host }) => host.write(Number(b), String(c)) } };

/** The program as it's run, line for line as it's shown. */
function source(level: number, code: string, save: string) {
    if (level === 2) return `\nint save() {\n${code}\n}`;
    const write = `void write(int b, int c) { ${BEGIN}(b, c);\n${code}\n}`;
    return level === 3 ? `${write}\nint save() {${save.replace(/\/\/.*/g, '').replace(/\n/g, ' ')}}` : write;
}

interface Tried {
    frames: Frame[];
    says?: string;
    line?: number;
}
function attempt(level: number, text: string, s: Setup): Tried {
    const m = new Machine(s, level);
    const n = m.disk.length;
    const shared = { text: [...TEXT] as unknown as number[], len: TEXT.length, n };
    const p = level < 2 ? compile(text, { calls: CALLS }) : compile(text, { shared, calls: level === 2 ? ON_BLOCKS : { ...CALLS, free: FREE } });
    const room = s.disk.filter(isFree).length;
    let line: number | undefined;
    let last = BEFORE[level].length;
    let back: Cell | undefined;
    m.shoot(last);
    /** From a function's first line to its end, or to where something goes wrong. */
    const run = (name: string, args: Cell[]) => {
        const w: World<Machine> = { mem: Object.values(p.env.shared ?? {}).flatMap(v => v) as number[], procs: [{ at: p.funcs.get(name)!.at, stack: [], frames: [{ back: -1, vars: args }], over: false }], host: m };
        const [q] = w.procs;
        for (let k = 0; !q.over && !m.end; k++) {
            if (k > MOST) {
                line = p.ops[q.at].line;
                m.end = m.frames[m.frames.length - 1].cmd === 'status()' && !m.busy ? `磁盘早已空闲，第 ${last} 行仍在重复，程序始终没有发出下一条命令。` : `程序执行了 ${MOST} 步，第 ${line} 行仍在重复。`;
                // It goes on as it began: the beginning and the end tell all of it.
                m.frames.splice(24, m.frames.length - 25);
                return;
            }
            const did = step(p, w, 0);
            if (did?.what === 'call') last = did.line;
            if (m.event) m.shoot(last);
        }
        back = q.stack.pop();
    };
    try {
        if (s.calls) for (const [b, c] of s.calls) !m.end && run('write', [b, c]);
        else run('save', []);
        m.finish();
    } catch (e) {
        if (!(e instanceof Fault)) throw e;
        if (m.event) m.shoot(last);
        m.end ??= e.message;
        line = e.line;
    }
    // A disk that's too small for the text has to be left as it was.
    if (!s.calls && m.bad === undefined && room < TEXT.length) {
        if (m.put) [m.end, line] = [`磁盘只有 ${room} 个空闲盘块，\`save()\` 写入「${m.put}」之后才停止，留下了残缺的文字。`, undefined];
        else if (!m.end && back !== -1) m.end = `磁盘只有 ${room} 个空闲盘块，\`save()\` 没有存入文字，结果却不是 -1。`;
    } else if (!s.calls && !m.end) {
        const lies = m.disk.filter((x, b) => x !== s.disk[b]).join('');
        if (back === -1) m.end = `磁盘有 ${room} 个空闲盘块，\`save()\` 的结果却是 -1，声称空间不足。`;
        else if (!lies) m.end = '`save()` 执行完毕，磁盘上没有出现任何文字。';
        else if (lies !== TEXT) m.end = `\`save()\` 执行完毕，磁盘依盘块号的次序存放着「${lies}」。`;
    }
    return { frames: m.frames, says: m.end, line };
}

/** The first writes are shown command by command, and so is the one that failed; of the rest, only what they wrote. */
function brief(level: number, { frames, says }: Tried): Frame[] {
    if (level === 2) return frames;
    const last = frames[frames.length - 1].call;
    return frames.filter((f, i) => f.call < (level === 1 ? 2 : 3) || (says && f.call === last) || f.cmd === 'go()' || i === frames.length - 1);
}

export function judge(level: number, code: string, save = KNOWN_SAVE): Run {
    const all = setups(level);
    const text = source(level, code, save);
    const shown = (t: Tried, nth: number, says: string): Run => ({ frames: brief(level, t), won: !t.says, says, line: t.line, nth, of: all.length });
    let first: Tried | undefined;
    for (const [i, s] of all.entries()) {
        let t: Tried;
        try {
            t = attempt(level, text, s);
        } catch (e) {
            if (!(e instanceof Fault)) throw e;
            // It can't even be begun.
            const m = new Machine(s, level);
            m.shoot(0);
            t = { frames: m.frames, says: e.message, line: Math.min(e.line, BEFORE[level].length + code.split('\n').length + AFTER[level].length) };
        }
        if (t.says) return shown(t, i, t.says);
        first ??= t;
    }
    return shown(first!, 0, LEARNT[level]);
}
/** What the disk looks like before anything has been run. */
export const fresh = (level: number): Setup => setups(level)[0];
