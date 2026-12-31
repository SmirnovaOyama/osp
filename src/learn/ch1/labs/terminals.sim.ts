import { Fault } from '../../lang/parse.ts';
import { compile, step, type Program, type World } from '../../lang/run.ts';

/* One CPU, a room full of terminals, and a clock that comes in every
   millisecond to ask the reader's pick() who goes on. The room is run ahead,
   up to the moment somebody has waited too long or the program itself comes
   to grief. All times are in ms. */

/** The first program: it waits for whoever has the CPU to finish. */
export const START = 'if (want[cur]) return cur;\nreturn (cur + 1) % n;';

const NEVER = Infinity;
/** How much of the past the strip shows. */
export const PAST = 80;
/** As many steps as pick() may take before nobody would call it an answer. */
const STEPS = 2000;

export interface Level {
    n: number;
    /** What going from one terminal to another costs. */
    change: number;
    /** The longest anybody may wait. */
    limit: number;
    /** The same for a key that was pressed, where it's asked for. */
    keyLimit?: number;
    /** The least part of the time that has to go into work, in percent. */
    useful?: number;
    till: number;
    /** How far apart frames are, once it has been seen slowly. */
    pace: number;
    /** What comes when: work for a terminal. `key`: its user has typed, and it's that which is timed. */
    comes: readonly { at: number; who: number; work: number; key?: true }[];
    /** Done with its work, a terminal has more after so long. */
    again?: number;
    /** The one that isn't like the others. */
    odd?: number;
    learnt: string;
    hints: readonly string[];
}
const everyone = (n: number, work: (i: number) => number) => Array.from({ length: n }, (_, who) => ({ at: 0, who, work: work(who) })).filter(c => c.work);

export const [LOOPS, TYPES] = [23, 40];
export const LEVELS: readonly Level[] = [
    {
        n: 64,
        change: 0,
        limit: 2000,
        till: 2500,
        pace: 20,
        comes: everyone(64, i => (i === LOOPS ? NEVER : 12)),
        again: 500,
        odd: LOOPS,
        learnt: '时钟中断定期把 CPU 交还系统，因此一个程序即使永不结束，也不能独占处理机。',
        hints: ['无论当前的程序是否结束，时钟每 1 ms 都会中断它一次。', `${LOOPS} 号终端的程序不会结束，\`want[${LOOPS}]\` 因此始终成立。`, '系统收回 CPU，并不以当前程序的结束为条件。'],
    },
    {
        n: 100,
        change: 2,
        limit: 2000,
        useful: 90,
        till: 4200,
        pace: 25,
        comes: everyone(100, () => NEVER),
        learnt: '时间片过短，切换便耗费时间；时间片过长，等待便随终端数成倍延长。此处只有 18 ms 满足两项要求。',
        hints: ['CPU 每次更换终端都要耗费 2 ms，这段时间不执行任何程序。', '`used` 记录当前终端已经连续执行了多少毫秒。', '有效时间限定了时间片的下限，等待时间限定了它的上限。'],
    },
    {
        n: 100,
        change: 2,
        limit: 100,
        useful: 90,
        till: 900,
        pace: 5,
        comes: [
            { at: 0, who: 7, work: 40 },
            { at: 0, who: 31, work: 90 },
            { at: 0, who: 32, work: 76 },
            { at: 0, who: 68, work: 58 },
            { at: 0, who: 90, work: 280 },
            { at: 750, who: 12, work: 30 },
            { at: 750, who: 88, work: 30 },
        ],
        learnt: '等待时间取决于有工作的终端数，而不是终端总数。系统因此越过空闲的终端，只在有工作的终端之间轮转。',
        hints: ['CPU 来到没有工作的终端，同样耗费了切换时间和时间片。', '程序可以重复检查 `want[(cur + i) % n]`，越过空闲的终端。', '有时只有当前终端仍有工作，有时全部终端都空闲，程序在这两种情况下都应当作出决定。'],
    },
    {
        n: 100,
        change: 2,
        limit: 2500,
        keyLimit: 50,
        useful: 85,
        till: 5000,
        pace: 30,
        comes: [...everyone(100, i => (i === TYPES ? 0 : NEVER)), ...Array.from({ length: 20 }, (_, i) => ({ at: 120 + i * 250, who: TYPES, work: 2, key: true as const }))],
        odd: TYPES,
        learnt: '系统优先响应键入字符的用户，又记住轮转所到的位置，因此交互迅速，计算也不停顿。',
        hints: ['`key[i]` 成立时，`pick()` 不必等待当前的时间片用完。', 'CPU 响应按键之后，`cur` 已经不是轮转原来所到的终端。', '`mark` 的值在两次中断之间保持不变，程序可以用它记住一个终端。'],
    },
];

export interface Frame {
    t: number;
    /** Where the CPU is, and what it's doing there. */
    cur: number;
    doing: 'work' | 'change' | 'idle';
    /** How long each has waited; -1 for those with nothing to do. */
    waits: number[];
    /** What each of the last ms went into: a terminal's work, or one of the three below. */
    past: number[];
    /** The longest wait so far, that for a key, and the percentage that was work. */
    worst: number;
    keyWorst: number;
    useful: number;
    /** A key was pressed since the frame before. */
    typed: boolean;
    /** What the program has written down for the next time it's asked. */
    mark: number;
}
/** Going to another terminal; sent nowhere by pick(); at a terminal that has nothing to do. */
export const [CHANGE, IDLE, STAY] = [-2, -1, -3];
export interface Run {
    frames: Frame[];
    won: boolean;
    says: string;
    /** The line it came to grief in. */
    line?: number;
}

/** Lines that stand over the reader's own. */
export const before = (level: number) => (level === 3 ? ['int mark = 0;', 'int pick() {'] : ['int pick() {']);

interface Asked {
    p: Program;
    /** want[], key[], and mark, which stays as it was left. */
    mem: number[];
}
/** The reader's code, ready to be asked. What it's told comes as arguments, which nobody else can see change. */
const prepare = (level: number, code: string): Asked => {
    const { n } = LEVELS[level];
    const none = Array<number>(n).fill(0);
    const source = `${'\n'.repeat(before(level).length - 1)}int pick(int cur, int used, int n) {\n${code}\n}`;
    return { p: compile(source, { shared: { want: none, key: none, mark: 0 } }), mem: [...none, ...none, 0] };
};
class Hung extends Error {
    line: number;
    constructor(line: number) {
        super();
        this.line = line;
    }
}
function ask({ p, mem }: Asked, args: number[]): number {
    const w: World = { mem, procs: [{ at: p.funcs.get('pick')!.at, stack: [], frames: [{ back: -1, vars: args }], over: false }], host: undefined };
    const [q] = w.procs;
    for (let k = 0; !q.over; k++) {
        if (k > STEPS) throw new Hung(p.ops[q.at].line);
        try {
            step(p, w, 0);
        } catch (e) {
            // A loop that looks at nothing shared never comes back from its step.
            if (e instanceof Fault && e.message.includes('始终没有结束')) throw new Hung(e.line);
            throw e;
        }
    }
    // The last operation there is stands behind the function's own code: it ran out of it.
    if (q.at === p.ops.length - 1) throw new Fault(p.ops[q.at].line, '`pick()` 执行到末尾，没有选定占用 CPU 的终端。');
    return Number(q.stack.pop() ?? 0);
}

const seconds = (ms: number) => String(ms / 1000);
/** A wait, in the same figures wherever it's told: in hundredths, unless they'd hide that it was too long. */
export const waitedFor = (ms: number, limit: number) => (ms / 1000).toFixed(ms > limit && ms < limit + 5 ? 3 : 2);
/** At one stretch, more than two good slices: it kept the CPU after its time was up. */
const LONG = 36;

/** `till`: how much of it is watched, for whoever has seen enough before the end. */
export function judge(level: number, code: string, till = LEVELS[level].till): Run {
    const L = LEVELS[level];
    const { n } = L;
    const work = Array<number>(n).fill(0);
    /** Since when each has waited: it last had the CPU then, or its work came. */
    const since = Array<number>(n).fill(0);
    const pressed = Array<number>(n).fill(-1);
    const more: [at: number, who: number][] = [];
    const past: number[] = [];
    const frames: Frame[] = [];
    let [t, cur, used, mark, next, worst, keyWorst] = [0, 0, 0, 0, 0, 0, 0];
    let [worked, lost, astray] = [0, 0, 0];
    /** How often it went to another while there was work to do, and how often that one had none. */
    let [changes, vain] = [0, 0];
    let doing: Frame['doing'] = 'idle';
    let typed = false;
    /** Who has work, or whose key waits, isn't what it was. */
    let changed = true;
    /** Whoever has waited longest of those who waited too long. */
    let late: { who: number; wait: number; key: boolean; served: boolean; at: number } | undefined;

    const arrive = () => {
        for (const c of L.comes) {
            if (c.at !== t) continue;
            if (!work[c.who]) since[c.who] = t;
            work[c.who] += c.work;
            changed = true;
            if (c.key) [pressed[c.who], typed] = [t, true];
        }
        for (const [at, who] of more) if (at === t) [work[who], since[who], changed] = [12, t, true];
    };
    const waited = (i: number) => (work[i] && !(doing === 'work' && i === cur) ? t - since[i] : 0);
    const shoot = () => {
        frames.push({ t, cur, doing, waits: work.map((w, i) => (w ? waited(i) : -1)), past: past.slice(-PAST), worst, keyWorst, useful: worked + lost ? (worked * 100) / (worked + lost) : 0, typed, mark });
        typed = false;
        next = t + (frames.length <= 30 ? 2 : frames.length <= 60 ? 5 : L.pace);
    };
    const over = (says: string, line?: number): Run => {
        if (frames[frames.length - 1].t !== t) shoot();
        return { frames, won: false, says, line };
    };
    /** One ms goes by. */
    const pass = (what: Frame['doing']) => {
        const needed = work.some(Boolean);
        doing = what;
        const busy = what === 'work' && work[cur] > 0;
        if (busy) {
            // It has the CPU: that's what it waited for.
            const [key, wait] = [pressed[cur] >= 0, t - since[cur]];
            if (key) [pressed[cur], changed] = [-1, true];
            if (wait > (key ? L.keyLimit! : L.limit)) {
                // The first to wait too long is seldom the one who waits longest: it goes on while it gets worse.
                if (late && wait <= late.wait) return true;
                late = { who: cur, wait, key, served: true, at: t };
                if (key) return true;
            }
            work[cur]--;
            worked++;
            since[cur] = t + 1;
            if (!work[cur]) changed = true;
            if (!work[cur] && L.again) more.push([t + 1 + L.again, cur]);
        } else if (needed) {
            lost++;
            if (what !== 'change') astray++;
        }
        past.push(busy ? cur : what === 'change' ? CHANGE : what === 'idle' ? IDLE : STAY);
        t++;
        arrive();
        for (let i = 0; i < n; i++) {
            if (!work[i] || t === since[i]) continue;
            const w = waited(i);
            const key = pressed[i] >= 0;
            if (key) keyWorst = Math.max(keyWorst, w);
            else worst = Math.max(worst, w);
            if (w < (key ? L.keyLimit! : L.limit) + 1000) continue;
            late = { who: i, wait: w, key, served: false, at: t };
            return true;
        }
        if (t >= next) shoot();
        return !!late && t >= late.at + L.limit;
    };

    arrive();
    shoot();
    /** Whoever waits yet may have waited longest of all. That's the wait the reader sees, so it's the one that's told of. */
    const longest = () =>
        work.forEach((_, who) => {
            const [wait, key] = [waited(who), pressed[who] >= 0];
            if (!late?.key && wait > Math.max(late?.wait ?? 0, key ? L.keyLimit! : L.limit)) late = { who, wait, key, served: false, at: t };
        });
    const tellLate = (): string => {
        longest();
        const { who, wait, key, served, at } = late!;
        const lately = past.slice(at - wait, at);
        const many = (what: number) => lately.filter(x => x === what).length;
        const ran = lately.slice(-L.limit).filter(x => x >= 0);
        const visits = ran.filter((x, i) => x !== ran[i - 1]);
        const seen = new Set(visits);
        const span = `${waitedFor(wait, key ? L.keyLimit! : L.limit)} 秒${served ? '才' : '仍未'}得到响应`;
        if (key) return `${who} 号终端的用户键入字符之后，等待 ${span}，期限是 ${seconds(L.keyLimit!)} 秒。`;
        if (many(IDLE) > wait / 2) return `\`pick()\` 使 CPU 空闲了 ${many(IDLE)} ms，${who} 号终端却有工作，它等待 ${span}。`;
        if (!served && lately.slice(-L.limit).every(x => x === cur || x === STAY) && used >= L.limit) return `CPU 始终停留在 ${cur} 号终端，${work[cur] ? '它的程序没有结束，' : ''}其余终端再也没有得到响应。`;
        // What it came to each time it had gone to another; one it's still on its way to doesn't count.
        const came = [...lately, ...(served ? [who] : [])].filter((x, i, all) => x !== CHANGE && all[i - 1] === CHANGE);
        const empty = came.filter(x => x === STAY).length;
        // The way to a terminal that has nothing to do is as much in vain as the stay there.
        if (!L.again && empty * L.change + many(STAY) > wait / 2) return empty ? `CPU 更换终端 ${came.length} 次，其中 ${empty} 次换到没有工作的终端，${who} 号终端等待 ${span}。` : `CPU 在没有工作的终端上停留了 ${many(STAY)} ms，${who} 号终端等待 ${span}。`;
        // Few of them seen may also mean a round that's slow, not one that turns back.
        if (!served && seen.size < n / 2 && visits.length >= 2 * seen.size) return `CPU 始终往返于 ${Math.min(...seen)} 至 ${Math.max(...seen)} 号终端之间，${who} 号终端等待 ${span}。`;
        let [whom, most, run] = [0, 0, 0];
        lately.forEach((x, i) => {
            run = x === lately[i - 1] ? run + 1 : 1;
            if (x >= 0 && run > most) [whom, most] = [x, run];
        });
        return `${who} 号终端等待 ${span}，${level > 1 && most > LONG ? `其间 ${whom} 号终端连续执行了 ${most} ms，` : ''}期限是 ${seconds(L.limit)} 秒。`;
    };
    try {
        const { p, mem } = prepare(level, code);
        // Told the same, it answers the same, and a round is much like the one before.
        let scene = '';
        const known = new Map<string, [to: number, mark: number]>();
        while (t < till) {
            if (changed) {
                for (let i = 0; i < n; i++) [mem[i], mem[n + i]] = [+(work[i] > 0), +(pressed[i] >= 0)];
                scene = mem.slice(0, 2 * n).join('');
                changed = false;
            }
            const told = `${cur} ${used} ${mem[2 * n]} ${scene}`;
            let answer = known.get(told);
            if (!answer) {
                // Whatever else it writes down is gone the next time.
                const own = mem.slice();
                answer = [ask({ p, mem: own }, [cur, used, n]), own[2 * n]];
                known.set(told, answer);
            }
            const [to] = answer;
            mem[2 * n] = mark = answer[1];
            if (to < -1 || to >= n) return over(`\`cur\` 为 ${cur} 时，\`pick()\` 选定 ${to} 号终端，而终端的编号只有 0 至 ${n - 1}。`);
            if (to === -1) {
                if (pass('idle')) return over(tellLate());
                continue;
            }
            if (to !== cur) {
                if (work.some(Boolean)) [changes, vain] = [changes + 1, vain + +!work[to]];
                [cur, used] = [to, 0];
                for (let i = 0; i < L.change; i++) if (pass('change')) return over(tellLate());
            }
            used++;
            if (pass('work')) return over(tellLate());
        }
    } catch (e) {
        if (e instanceof Hung) return over(work.some(Boolean) ? `第 ${e.line} 行的重复没有结束，操作系统自身陷入了死循环。` : `全部终端都已空闲，第 ${e.line} 行的重复永远不会停止，操作系统自身陷入了死循环。`, e.line);
        if (e instanceof Fault) return over(e.message, e.line);
        throw e;
    }
    longest();
    if (late) return over(tellLate());
    if (L.useful && worked * 100 < L.useful * (worked + lost)) {
        const part = `有效时间只有 ${(Math.floor((worked * 1000) / (worked + lost)) / 10).toFixed(1)}%`;
        // What's to blame is what would have been enough by itself to spare; of a way in vain, the way back as well.
        const enough = (spared: number) => worked * 100 >= L.useful! * (worked + lost - spared);
        return over(enough(astray) ? `CPU 在没有工作的终端上停留了 ${astray} ms，${part}。` : enough(astray + vain * 2 * L.change) ? `CPU 更换终端 ${changes} 次，其中 ${vain} 次换到没有工作的终端，${part}。` : `CPU 更换终端 ${changes} 次，每次耗费 ${L.change} ms，${part}。`);
    }
    if (frames[frames.length - 1].t !== t) shoot();
    return { frames, won: true, says: L.learnt };
}
