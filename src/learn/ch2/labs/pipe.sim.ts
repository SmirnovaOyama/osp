/* Processes joined by two pipes. First the reader joins them; then a shell has
   forked, everybody holds both ends of both pipes, and the reader takes wires
   away. The processes never change what they do: a pipe is at its end when the
   last writing end of it is closed, and is of no use to a writer when the last
   reading end is. What was left open shows in who waits for ever. */

export interface Link {
    from: string;
    to: string;
}

/* ── joined by the reader ── */

export const TEXT = 'abcde';
const NAMES: Record<string, string> = { a: 'A', b: 'B', c: 'C', p1: '管道一', p2: '管道二', screen: '屏幕' };
const isPipe = (id: string) => id === 'p1' || id === 'p2';
export interface Hop1 {
    link?: Link;
    /** Where the letters are once this has been done. */
    at: string;
}
/** The letters go from A along the wires as long as somebody takes them further. */
export function follow(links: readonly Link[]): { hops: Hop1[]; won: boolean; says: string } {
    const hops: Hop1[] = [{ at: 'a' }];
    const met = ['a'];
    const out = (says: string, won = false) => ({ hops, won, says });
    for (let at = 'a'; ; ) {
        const link = links.find(l => l.from === (isPipe(at) ? `${at}.r` : `${at}.out`));
        const name = NAMES[at];
        if (!link) return out(isPipe(at) ? `没有进程连接${name}的读端，字母一直留在${name}中。` : `${name} 的输出没有连接任何对象，字母不能离开 ${name}。`);
        const to = link.to.split('.')[0];
        if (isPipe(at) && (isPipe(to) || to === 'screen')) return out(`${name}只能保存数据，不能自行传送数据。没有进程从${name}中读出字母，字母因此停留在其中。`);
        if (!isPipe(at) && !isPipe(to) && to !== 'screen') return out(`${name} 与 ${NAMES[to]} 各有独立的内存，两者之间不能直接传送数据，字母没有离开 ${name}。`);
        hops.push({ link, at: to });
        met.push(to);
        at = to;
        if (at !== 'screen') continue;
        const missed = ['b', 'c'].filter(p => !met.includes(p)).map(p => NAMES[p]);
        return missed.length ? out(`字母到达了屏幕，但是没有经过${missed.map(m => ` ${m}`).join(' 和')}。`) : out('', true);
    }
}

/* ── inherited from the shell ── */

export const ROOM = 8;
export type Who = 's' | 'a' | 'b' | 'c';
export type End = 'w1' | 'r1' | 'w2' | 'r2';
export const ENDS: readonly End[] = ['w1', 'r1', 'w2', 'r2'];
/** An open end: whose it is and which, 「b.w1」. */
export type Hold = `${Who}.${End}`;
const WHO: Record<Who, string> = { s: 'shell', a: 'A', b: 'B', c: 'C' };

export type State = 'run' | 'data' | 'space' | 'child' | 'end' | 'signal' | 'error';
export interface Frame {
    held: readonly Hold[];
    states: Partial<Record<Who, State>>;
    /** The letter B has read and not yet written. */
    hand: string;
    pipes: readonly [string, string];
    out: string;
    hop?: { hold: Hold; word: string };
    /** Somebody closed something: worth a longer look. */
    shut?: boolean;
    /** One of many alike. */
    quick?: boolean;
    /** Who waits for ever, and at which pipe. Whose fault it is, the wires show and nobody says. */
    blame?: readonly string[];
}
export interface Case {
    /** What A writes in all, over and over if `endless`. */
    text: string;
    endless?: boolean;
    /** How many letters C reads before it ends; all of them if not said. */
    takes?: number;
    /** The second pipe leads back to A, and there's no C. */
    back?: boolean;
}
export interface Run {
    frames: Frame[];
    ok: boolean;
    says: string;
}
export const everybody = (back?: boolean): Who[] => (back ? ['s', 'a', 'b'] : ['s', 'a', 'b', 'c']);
export const allHeld = (back?: boolean): Hold[] => everybody(back).flatMap(w => ENDS.map((e): Hold => `${w}.${e}`));

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
export const letters = (n: number) => LETTERS.slice(0, n);

/** All of it, to where nobody is left or nobody can go on. `turn` picks who goes on among those who can. */
export function run(cut: readonly Hold[], c: Case, turn: (can: readonly Who[]) => Who = can => can[0], bare = false): Run {
    const held = new Set(allHeld(c.back).filter(h => !cut.includes(h)));
    const pipes: [string, string] = ['', ''];
    const gone: Partial<Record<Who, State>> = {};
    const frames: Frame[] = [];
    let [out, hand, says] = ['', '', ''];
    let [sent, moved, shown] = [0, 0, 0];
    let wrote = false;

    const open = (e: End) => everybody(c.back).filter(w => held.has(`${w}.${e}`));
    /** What it asks for next: an end and which way, or nothing but to end. */
    const wants = (w: Who): End | 'child' | 'exit' => {
        if (w === 's') return 'child';
        if (w === 'b') return hand ? 'w2' : 'r1';
        if (w === 'c') return shown >= (c.takes ?? Infinity) ? 'exit' : 'r2';
        if (c.endless || sent < c.text.length) return 'w1';
        return c.back ? 'r2' : 'exit';
    };
    const state = (w: Who): State => {
        if (gone[w]) return gone[w]!;
        const e = wants(w);
        if (e === 'child') return everybody(c.back).every(x => x === 's' || gone[x]) ? 'run' : 'child';
        if (e === 'exit' || !held.has(`${w}.${e}`)) return 'run';
        const p = pipes[e[1] === '1' ? 0 : 1];
        if (e[0] === 'w') return p.length < ROOM || !open(e === 'w1' ? 'r1' : 'r2').length ? 'run' : 'space';
        return p || !open(e === 'r1' ? 'w1' : 'w2').length ? 'run' : 'data';
    };
    const put = (more: Partial<Frame> = {}) => {
        if (!bare) frames.push({ held: [...held], states: Object.fromEntries(everybody(c.back).map(w => [w, state(w)])), hand, pipes: [...pipes], out, ...more });
    };
    const leave = (w: Who, how: State) => {
        gone[w] = how;
        if (w === 'b') hand = '';
        for (const e of ENDS) held.delete(`${w}.${e}`);
        // A pipe nobody holds is done away with, and what's in it.
        if (!open('w1').length && !open('r1').length) pipes[0] = '';
        if (!open('w2').length && !open('r2').length) pipes[1] = '';
        put({ shut: true });
    };
    const step = (w: Who) => {
        const e = wants(w);
        if (e === 'child' || e === 'exit') return leave(w, 'end');
        const i = e[1] === '1' ? 0 : 1;
        const pipe = `管道${'一二'[i]}`;
        const hold: Hold = `${w}.${e}`;
        if (!held.has(hold)) {
            says ||= e[0] === 'w' ? `${WHO[w]} 不再持有${pipe}的写端，它无法写入字母，因此异常终止。` : `${WHO[w]} 不再持有${pipe}的读端，它无法读出字母，因此异常终止。`;
            return leave(w, 'error');
        }
        const quick = w === 'b' ? moved >= 2 : w === 'c' || e === 'r2' ? shown >= 2 : false;
        if (e[0] === 'w') {
            if (!open(e === 'w1' ? 'r1' : 'r2').length) {
                says ||= `${WHO[w]} 向${pipe}写入字母，${pipe}的读端却已全部关闭。系统向 ${WHO[w]} 发送 SIGPIPE 信号，${WHO[w]} 因此终止。`;
                return leave(w, 'signal');
            }
            const room = ROOM - pipes[i].length;
            const word = w === 'b' ? hand : c.endless ? Array.from({ length: room }, (_, n) => LETTERS[(sent + n) % 26]).join('') : c.text.slice(sent, sent + room);
            if (w === 'b') hand = '';
            else sent += word.length;
            if (!quick) put({ hop: { hold, word } });
            pipes[i] += word;
            if (w === 'b') moved++;
            if (quick) put({ quick });
            // Whoever is to hear from the other side says first that it has done.
            if (w === 'a' && c.back && sent === c.text.length) {
                held.delete('a.w1');
                wrote = true;
                put({ shut: true });
            }
            return;
        }
        const word = pipes[i][0];
        if (!word) return leave(w, 'end');
        pipes[i] = pipes[i].slice(1);
        if (!quick) put({ hop: { hold, word } });
        if (w === 'b') hand = word;
        else {
            out += word;
            shown++;
            if (quick) put({ quick });
        }
    };

    put();
    // The nearest to the screen goes first, so that a letter is seen all the way through.
    const order = everybody(c.back).reverse();
    for (let n = 0; n < 400; n++) {
        const can = order.filter(w => !gone[w] && state(w) === 'run');
        if (!can.length) break;
        step(turn(can));
    }
    const left = order.filter(w => !gone[w] && w !== 's');
    const stuck = left.length > 0;
    const ends = everybody(c.back).filter(w => w !== 's').map(w => gone[w]);
    const ok = !stuck && !ends.includes('error') && (c.endless ? out === letters(c.takes!) : out === c.text && ends.every(e => e === 'end'));
    let blame: string[] = [];
    if (stuck && !Object.values(gone).includes('error')) {
        const dry = (['b', 'c', 'a'] as const).find(w => left.includes(w) && state(w) === 'data' && (w === 'b' ? gone.a || wrote : gone.b));
        const full = (['b', 'a'] as const).find(w => left.includes(w) && state(w) === 'space' && (w === 'b' ? !c.back && gone.c : gone.b));
        if (dry) {
            const i = dry === 'b' ? 0 : 1;
            blame = [dry, `p${i + 1}`];
            const from = i ? 'b' : 'a';
            says = `${WHO[from]} 已经${gone[from] ? '终止' : '写完数据'}，管道${'一二'[i]}也已读空，${WHO[dry]} 却仍在等待数据。系统不能断定今后再无进程写入该管道。`;
        } else if (full) {
            const i = full === 'a' ? 0 : 1;
            blame = [full, `p${i + 1}`];
            says = `${i ? 'C' : 'B'} 已经终止，管道${'一二'[i]}也已写满，${WHO[full]} 却仍在等待空间。系统不能断定今后再无进程读取该管道。`;
        } else {
            blame = ['a', 'b', 'p1', 'p2'];
            says = `A 等待管道一的空闲空间，B 等待管道二的空闲空间，双方都不能继续执行。A 仍有数据没有写入。`;
        }
    }
    put({ blame, shut: true });
    return { frames, ok, says: ok ? '' : says };
}

/* ── the levels ── */

/** Two full pipes and the letter in B's hand. */
export const MOST = ROOM + 1 + ROOM;
export const LONGEST = 24;
export interface Level {
    learnt: string;
    hints: readonly string[];
    /** How many wires may be cut in all. */
    cuts: number;
}
export const LEVELS: readonly Level[] = [
    {
        cuts: 0,
        learnt: '管道只保存数据，写入和读出都由进程完成。shell 先创建管道，再创建进程，各进程因此都继承全部写端和读端。',
        hints: ['两个进程的内存彼此独立，数据必须经过内核中的管道。', '数据从写端进入管道，再由另一个进程从读端取出。'],
    },
    {
        cuts: 5,
        learnt: '写端全部关闭之后，读进程才能得知数据结束。进程终止时，系统自动关闭它持有的各端，因此 A 的线无须剪断。',
        hints: ['读进程等到何时，取决于是否还有进程持有写端。', 'shell 从不写入数据，然而只要它持有写端，读进程便不会读到末尾。', '进程终止时，它的线随之消失。有些进程却要等到其他进程终止之后才能终止。'],
    },
    {
        cuts: 10,
        learnt: '读端全部关闭之后，写进程一写入便收到 SIGPIPE 信号而终止。B 的终止又关闭了管道一的读端，A 随之终止。',
        hints: ['C 终止之后，管道二的数据已经没有用处，系统却仍为它保留空间。', '上一关的道理对读端同样成立，只是方向相反。', '写进程可能同时持有同一条管道的读端。'],
    },
    {
        cuts: 4,
        learnt: '两条管道各存 8 个字节，B 的内存中另有 1 个，合计 17 个。数据再多一个字节，双方便互相等待，陷入死锁。',
        hints: ['A 写完全部数据之后关闭自己的写端，然后才开始读取。', 'A 在读到末尾之前不会终止，它持有的线因此也不会自动消失。', 'A 写入最后一个字节时，其余的字节可以存放在哪些地方？'],
    },
];
/** What's played for a set of cuts: the first case in which it fails, or else the first of all. */
export function judge(level: number, cut: readonly Hold[], size: number): Run & { won: boolean; case: Case } {
    const cases: Case[] = level === 1 ? [{ text: TEXT }] : level === 2 ? [{ text: '', endless: true, takes: 2 }, { text: TEXT }] : [{ text: letters(size), back: true }];
    const all = cases.map(c => ({ ...run(cut, c), case: c }));
    const bad = all.find(r => !r.ok);
    if (bad) return { ...bad, won: false };
    const { cuts, learnt } = LEVELS[level];
    const many = cut.length > cuts;
    const short = level === 3 && !many && size < MOST;
    const says = many
        ? `各进程都已终止，然而读者剪断了 ${cut.length} 根线，其中有的线并不妨碍进程终止。`
        : short
          ? `${size} 个字节全部返回 A，两个进程先后正常终止。然而更长的数据同样能够返回。`
          : learnt;
    const won = !many && !short;
    // It can be done better: the wires are laid out again for whoever tries.
    const frames = won ? all[0].frames : [...all[0].frames, { ...all[0].frames[0], out: all[0].frames.at(-1)!.out }];
    return { ...all[0], frames, says, won };
}
/** Cuts as a line of text, to be kept, and back again. */
export const spell = (cut: readonly Hold[]) => [...cut].sort().join(' ');
export const unspell = (text: string, back?: boolean): Hold[] => allHeld(back).filter(h => text.split(' ').includes(h));

/** An end as a wire: what's written goes into the pipe, what's read comes out of it. */
export const wireOf = (h: Hold): Link => {
    const [, e] = h.split('.');
    const pipe = `p${e[1]}.${e[0]}`;
    return e[0] === 'w' ? { from: h, to: pipe } : { from: pipe, to: h };
};
/** What's cut after the wires on the board have become `next`; nothing changes if one of them joins what doesn't belong together. */
export function recut(cut: readonly Hold[], shown: readonly Hold[], next: readonly Link[]): Hold[] {
    const now: Hold[] = [];
    for (const l of next) {
        // From pipe to pipe there's nobody to hold it.
        const h = [l.from, l.to].find(x => !x.startsWith('p')) as Hold | undefined;
        const w = h && wireOf(h);
        if (!w || w.from !== l.from || w.to !== l.to) return [...cut];
        now.push(h);
    }
    return [...cut.filter(h => !now.includes(h)), ...shown.filter(h => !now.includes(h))];
}
