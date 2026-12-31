import { question } from '../data/index.ts';
import type { Letter } from '../data/types.ts';

/* What a reader has done here, all of it, as one thing: the answers, the
   questions saved, the mock exams, the run being gone through, and how far
   the lessons have got. The stores keep it in the browser (lib/store.ts and
   learn/progress.ts); here is what a good one looks like, how two of them
   become one, and the file it goes out in. Nothing here touches the browser,
   so scripts/carry.ts can try all of it. */

export type { Letter };
export interface Answer {
    n: number;
    pick: Letter;
    ok: boolean;
    at: number;
}
export interface Exam {
    at: number;
    /** When it was handed in; none while it's being sat. */
    end?: number;
    ids: number[];
    picks: Record<number, Letter>;
}
export type RunKind = 'wrong' | 'saved' | 'topic' | 'lesson' | 'random';
export interface Run {
    kind: RunKind;
    title: string;
    ids: number[];
    picks: Record<number, Letter>;
}
/** How a check was answered: whether it was right the first time, and with what. */
export interface Mark {
    ok: boolean;
    v?: number[];
}
export interface Tried {
    at: number;
    /** How much of it was right, 0 to 1. */
    score: number;
}
export interface LabDone {
    /** Its tasks that are done, counted from 0. */
    goals: number[];
    /** Those whose answer was looked at. */
    shown?: number[];
    best?: number;
    /** Less is better. */
    low?: boolean;
}
/** A lesson is '3.2', a check in it '3.2.part.0', a lab '3.round-robin', an
 *  exercise '3.7', a term '3.时间片', a chapter's quick round '3'. */
export interface Progress {
    /** How many parts of a lesson have been gone through. */
    parts: Record<string, number>;
    /** When a lesson was finished. */
    done: Record<string, number>;
    checks: Record<string, Mark>;
    /** What has been solved in each lab. Before the labs were puzzles this was
     *  called `labs`; what was ticked off then says nothing about them now, so
     *  it stays behind under its old name. */
    solved: Record<string, LabDone>;
    exercises: Record<string, Tried>;
    /** Terms known, and when they were last. */
    terms: Record<string, number>;
    /** The best time, in ms. */
    rush: Record<string, number>;
    /** The lesson read last. */
    last?: string;
}
export interface Records {
    answers: Answer[];
    saved: number[];
    exams: Exam[];
    run: Run | null;
    learn: Progress;
}

/* ── a good one ──
   Kept in the browser, in a file or in a code, it's read the same way: what
   isn't as it should be is left out, and the rest stands. */

/** Enough for sixty times through them all. */
export const MOST = 10_000;

const isLetter = (x: unknown): x is Letter => x === 'A' || x === 'B' || x === 'C' || x === 'D';
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isTime = (x: unknown): x is number => isNumber(x) && x > 0 && x < 1e14;
const listOf = (raw: unknown): unknown[] => (Array.isArray(raw) ? raw : []);
const fieldsOf = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});

/** The entries that have a name of this shape and a value that's any good. */
function entriesOf<T>(raw: unknown, name: RegExp, value: (v: unknown) => T | undefined): Record<string, T> {
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(fieldsOf(raw))) {
        const good = name.test(k) ? value(v) : undefined;
        if (good !== undefined) out[k] = good;
    }
    return out;
}
const idsOf = (raw: unknown): number[] => [...new Set(listOf(raw).filter((n): n is number => isNumber(n) && !!question(n)))];
const picksOf = (raw: unknown, ids: number[]) => {
    const all = fieldsOf(raw);
    return Object.fromEntries(ids.filter(n => isLetter(all[n])).map(n => [n, all[n]])) as Record<number, Letter>;
};

export const cleanAnswers = (raw: unknown): Answer[] =>
    listOf(raw)
        .flatMap(x => {
            const { n, pick, at } = fieldsOf(x);
            const q = isNumber(n) ? question(n) : undefined;
            return q && isLetter(pick) && isTime(at) ? [{ n: q.n, pick, ok: pick === q.answer, at }] : [];
        })
        .slice(-MOST);

export const cleanSaved = idsOf;

export const cleanExams = (raw: unknown): Exam[] =>
    listOf(raw).flatMap(x => {
        const { at, end, ids, picks } = fieldsOf(x);
        const all = idsOf(ids);
        return isTime(at) && all.length ? [{ at, ...(isTime(end) && end >= at ? { end } : {}), ids: all, picks: picksOf(picks, all) }] : [];
    });

const RUNS: readonly unknown[] = ['wrong', 'saved', 'topic', 'lesson', 'random'];
export function cleanRun(raw: unknown): Run | null {
    const { kind, title, ids, picks } = fieldsOf(raw);
    const all = idsOf(ids);
    return RUNS.includes(kind) && typeof title === 'string' && all.length ? { kind: kind as RunKind, title: title.slice(0, 80), ids: all, picks: picksOf(picks, all) } : null;
}

const LESSON = /^\d{1,2}\.\d{1,2}$/;
const count = (v: unknown) => (isNumber(v) && v >= 0 ? v : undefined);
const time = (v: unknown) => (isTime(v) ? v : undefined);
export const NO_PROGRESS: Progress = { parts: {}, done: {}, checks: {}, solved: {}, exercises: {}, terms: {}, rush: {} };

export function cleanProgress(raw: unknown): Progress {
    const p = fieldsOf(raw);
    return {
        parts: entriesOf(p.parts, LESSON, count),
        done: entriesOf(p.done, LESSON, time),
        checks: entriesOf(p.checks, /^\d{1,2}\.\d{1,2}\.[a-z0-9-]{1,40}\.\d{1,2}$/, x => {
            const { ok, v } = fieldsOf(x);
            return typeof ok === 'boolean' ? { ok, ...(Array.isArray(v) ? { v: v.filter(isNumber).slice(0, 60) } : {}) } : undefined;
        }),
        solved: entriesOf(p.solved, /^\d{1,2}\.[a-z0-9-]{1,40}$/, x => {
            const { goals, shown, best, low } = fieldsOf(x);
            const [done, seen] = [goals, shown].map(of => [...new Set(listOf(of).filter((g): g is number => isNumber(g) && g >= 0 && g < 10))].sort((a, b) => a - b));
            return done.length || seen.length || isNumber(best) ? { goals: done, ...(seen.length ? { shown: seen } : {}), ...(isNumber(best) ? { best } : {}), ...(low === true ? { low } : {}) } : undefined;
        }),
        exercises: entriesOf(p.exercises, /^\d{1,2}\.\d{1,3}$/, x => {
            const { at, score } = fieldsOf(x);
            return isTime(at) && isNumber(score) ? { at, score: Math.min(1, Math.max(0, score)) } : undefined;
        }),
        terms: entriesOf(p.terms, /^\d{1,2}\..{1,60}$/u, time),
        rush: entriesOf(p.rush, /^\d{1,2}$/, v => (isNumber(v) && v > 0 ? v : undefined)),
        last: typeof p.last === 'string' && LESSON.test(p.last) ? p.last : undefined,
    };
}

export function cleanRecords(raw: unknown): Records {
    const r = fieldsOf(raw);
    return { answers: cleanAnswers(r.answers), saved: cleanSaved(r.saved), exams: cleanExams(r.exams), run: cleanRun(r.run), learn: cleanProgress(r.learn) };
}

/* ── two of them, put together ──
   Nothing here is ever lost to what comes in: it adds what's missing, and
   where both have the same thing the one that got further stays. */

/** A code carries no finer time than this, so that's how times are compared:
 *  what has been out in a code and back is still what's here. */
export const second = (ms: number) => Math.floor(ms / 1000);
/** An answer, by its question and when. */
const nameOf = (a: Answer) => `${a.n}@${second(a.at)}`;

const done = (x: { picks: object }) => Object.keys(x.picks).length;
const furtherExam = (a: Exam, b: Exam) => (!a.end && (b.end || done(b) > done(a)) ? b : a);
const furtherRun = (a: Run, b: Run) => (a.title === b.title && a.ids.join() === b.ids.join() && done(b) > done(a) ? b : a);

function both<T>(a: Record<string, T>, b: Record<string, T>, settle: (a: T, b: T) => T): Record<string, T> {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) out[k] = Object.hasOwn(a, k) ? settle(a[k], v) : v;
    return out;
}

export function merge(mine: Records, theirs: Records): Records {
    const have = new Set(mine.answers.map(nameOf));
    const more = theirs.answers.filter(a => !have.has(nameOf(a)) && have.add(nameOf(a)));

    const exams = new Map(mine.exams.map(e => [e.at, e]));
    for (const e of theirs.exams) {
        const own = exams.get(e.at);
        // One exam at a time can be sat: theirs only comes where none is.
        if (own) exams.set(e.at, furtherExam(own, e));
        else if (e.end || ![...exams.values()].some(x => !x.end)) exams.set(e.at, e);
    }

    const [a, b] = [mine.learn, theirs.learn];
    return {
        answers: more.length ? [...mine.answers, ...more].sort((x, y) => x.at - y.at).slice(-MOST) : mine.answers,
        saved: [...new Set([...mine.saved, ...theirs.saved])],
        exams: [...exams.values()],
        run: mine.run && theirs.run ? furtherRun(mine.run, theirs.run) : (mine.run ?? theirs.run),
        learn: {
            parts: both(a.parts, b.parts, Math.max),
            done: both(a.done, b.done, (x, y) => (second(y) < second(x) ? y : x)),
            // The first answer is the one that counts, and here that's this one.
            checks: both(a.checks, b.checks, x => x),
            solved: both(a.solved, b.solved, (x, y) => {
                const low = x.low ?? y.low;
                const more = y.goals.filter(g => !x.goals.includes(g));
                const seen = (y.shown ?? []).filter(g => !x.shown?.includes(g));
                const better = y.best !== undefined && (x.best === undefined || (low ? y.best < x.best : y.best > x.best));
                if (!more.length && !seen.length && !better) return x;
                return { ...x, goals: [...x.goals, ...more].sort((p, q) => p - q), ...(seen.length > 0 && { shown: [...(x.shown ?? []), ...seen].sort((p, q) => p - q) }), ...(better && { best: y.best, ...(low && { low }) }) };
            }),
            exercises: both(a.exercises, b.exercises, (x, y) => (second(y.at) > second(x.at) ? y : x)),
            terms: both(a.terms, b.terms, Math.max),
            rush: both(a.rush, b.rush, Math.min),
            last: a.last ?? b.last,
        },
    };
}

/** Whether putting them together made any difference. */
export const same = (a: Records, b: Records) => JSON.stringify(a) === JSON.stringify(b);

/* ── how much there is ── */

const size = (x: object) => Object.keys(x).length;
/** Everything that can be counted, in the words the pages use for it. */
export const KINDS: { name: string; unit: string; of: (r: Records) => number }[] = [
    { name: '做题', unit: '次', of: r => r.answers.length },
    { name: '收藏', unit: '道', of: r => r.saved.length },
    { name: '模拟考试', unit: '场', of: r => r.exams.length },
    { name: '课文', unit: '节', of: r => size(r.learn.done) },
    { name: '课文中的题目', unit: '道', of: r => size(r.learn.checks) },
    { name: '实验任务', unit: '个', of: r => Object.values(r.learn.solved).reduce((n, l) => n + l.goals.length, 0) },
    { name: '课后习题', unit: '道', of: r => size(r.learn.exercises) },
    { name: '术语卡', unit: '张', of: r => size(r.learn.terms) },
    { name: '快速分类', unit: '章', of: r => size(r.learn.rush) },
];
export const nothing = (r: Records) => !r.run && !size(r.learn.parts) && !size(r.learn.solved) && KINDS.every(k => !k.of(r));

/* ── the file ── */

const VERSION = 1;
/** Records that have come from elsewhere, and when they were sent off. */
export interface Parcel {
    at?: number;
    records: Records;
}

export const toFile = (r: Records, at: number) => JSON.stringify({ site: 'Oyama Osp', version: VERSION, at: new Date(at).toISOString(), ...r }, null, 1);

export function fromFile(text: string): Parcel | null {
    try {
        const raw = fieldsOf(JSON.parse(text));
        if (raw.version !== VERSION) return null;
        const records = cleanRecords(raw);
        return nothing(records) ? null : { at: Date.parse(String(raw.at)) || undefined, records };
    } catch {
        return null;
    }
}
