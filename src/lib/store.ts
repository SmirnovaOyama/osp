import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { QUESTIONS, question } from '../data';
import type { Letter } from '../data/types';
import { kept } from './kept';
import { cleanAnswers, cleanExams, cleanRun, cleanSaved, MOST, type Answer, type Exam, type Records, type Run, type RunKind } from './records';

export type { Answer, Exam, Run, RunKind };

/* ── the theme, as Journal keeps its own ── */

export type Theme = 'light' | 'dark';
export type ThemeChoice = Theme | 'system' | 'mono';

const THEME = 'os-quiz.theme.v1';
const systemTheme = (): Theme => (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const resolve = (c: ThemeChoice): Theme => (c === 'system' ? systemTheme() : c === 'mono' ? 'light' : c);

const theme = kept<ThemeChoice>(THEME, 'system', raw => (['light', 'dark', 'mono'].includes(raw as string) ? (raw as ThemeChoice) : 'system'));
const themeSubs = new Set<() => void>();
let snap = '';

function applyTheme() {
    const choice = theme.get();
    const current = resolve(choice);
    const root = document.documentElement;
    root.classList.toggle('dark', current === 'dark');
    // Black and white is the light theme drawn in grey (html.mono, index.css).
    root.classList.toggle('mono', choice === 'mono');
    root.dataset.theme = current;
    root.style.colorScheme = current;
    snap = `${choice}|${current}`;
    themeSubs.forEach(f => f());
}
applyTheme();
theme.subscribe(applyTheme);
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

const subscribeTheme = (f: () => void) => {
    themeSubs.add(f);
    return () => void themeSubs.delete(f);
};

export function useTheme() {
    const [choice, current] = useSyncExternalStore(subscribeTheme, () => snap).split('|') as [ThemeChoice, Theme];
    return { theme: current, choice, setChoice: theme.set as (next: ThemeChoice) => void };
}

/* ── the answers ──
   Every answer given is kept with when it was, newest last. How a question
   stands is its latest answer: a wrong one puts it among the mistakes, and a
   right one later takes it out again. */

const answers = kept<Answer[]>('os-quiz.answers.v1', [], cleanAnswers);

export function record(given: { n: number; pick: Letter }[], at = Date.now()) {
    answers.set(old => [...old, ...given.map(({ n, pick }) => ({ n, pick, ok: question(n)!.answer === pick, at }))].slice(-MOST));
}
export const clearAnswers = () => answers.set([]);

export type Standing = Map<number, Answer>;

export function useAnswers() {
    const log = answers.use();
    return useMemo(() => {
        const last: Standing = new Map();
        for (const a of log) last.set(a.n, a);
        const wrong = QUESTIONS.filter(q => last.get(q.n)?.ok === false).map(q => q.n);
        const right = [...last.values()].filter(a => a.ok).length;
        return { log, last, wrong, right, done: last.size };
    }, [log]);
}

/* ── the ones saved ── */

const saved = kept<number[]>('os-quiz.saved.v1', [], cleanSaved);
export const clearSaved = () => saved.set([]);

export function useSaved() {
    const list = saved.use();
    const ids = useMemo(() => [...list].sort((a, b) => a - b), [list]);
    const toggle = useCallback((n: number) => saved.set(old => (old.includes(n) ? old.filter(x => x !== n) : [...old, n])), []);
    return { ids, toggle };
}

/* ── the mock exams ── */

const exams = kept<Exam[]>('os-quiz.exams.v1', [], cleanExams);

export const examScore = (e: Exam) => e.ids.filter(n => e.picks[n] === question(n)!.answer).length;
export const clearExams = () => exams.set([]);
export const useExams = () => {
    const all = exams.use();
    return useMemo(() => ({ sitting: all.find(e => !e.end), past: all.filter(e => e.end).sort((a, b) => b.at - a.at) }), [all]);
};

/** A new exam of `size` questions, each chapter having its share by how many it has. */
export function startExam(size: number, chapters: number[][]) {
    const total = chapters.reduce((sum, c) => sum + c.length, 0);
    const shares = chapters.map(c => (c.length / total) * size);
    const take = shares.map(Math.floor);
    // What rounding down left goes to the chapters it cut the most.
    const order = shares.map((s, i) => ({ i, cut: s - Math.floor(s) })).sort((a, b) => b.cut - a.cut);
    let short = size - take.reduce((a, b) => a + b, 0);
    for (const { i } of order) if (short > 0) (take[i]++, short--);
    const ids = chapters.flatMap((c, i) => shuffle(c).slice(0, take[i]).sort((a, b) => a - b));
    exams.set(old => [...old.filter(e => e.end), { at: Date.now(), ids, picks: {} }]);
}
export const pickInExam = (n: number, pick: Letter) =>
    exams.set(old => old.map(e => (e.end ? e : { ...e, picks: { ...e.picks, [n]: pick } })));
export const leaveExam = () => exams.set(old => old.filter(e => e.end));
/** Hands it in: its answers count like any others, the blanks don't. */
export function handIn(): Exam | undefined {
    const e = exams.get().find(x => !x.end);
    if (!e) return;
    const end = Date.now();
    exams.set(old => old.map(x => (x.end ? x : { ...x, end })));
    record(e.ids.filter(n => e.picks[n]).map(n => ({ n, pick: e.picks[n] })), end);
    return { ...e, end };
}

export function shuffle<T>(list: readonly T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/* ── a run ──
   The questions being gone through, in order. A chapter's is the chapter;
   the mistakes, the saved ones, a topic, those that go with a lesson or a
   random handful are taken as they stood when the run began, so a question
   answered right doesn't vanish from under the reader. */

const run = kept<Run | null>('os-quiz.run.v1', null, cleanRun);
export const useRun = run.use;
export const startRun = (kind: RunKind, title: string, ids: number[]) => run.set({ kind, title, ids, picks: {} });
export const pickInRun = (n: number, pick: Letter | null) =>
    run.set(r => {
        if (!r) return r;
        const picks = { ...r.picks };
        if (pick) picks[n] = pick;
        else delete picks[n];
        return { ...r, picks };
    });

/* ── all of it at once, to be carried elsewhere (lib/carry.ts) ── */

export const usePractice = (): Omit<Records, 'learn'> => {
    const [a, s, e, r] = [answers.use(), saved.use(), exams.use(), run.use()];
    return useMemo(() => ({ answers: a, saved: s, exams: e, run: r }), [a, s, e, r]);
};
export const getPractice = (): Omit<Records, 'learn'> => ({ answers: answers.get(), saved: saved.get(), exams: exams.get(), run: run.get() });
export function setPractice(r: Omit<Records, 'learn'>) {
    answers.set(r.answers);
    saved.set(r.saved);
    exams.set(r.exams);
    run.set(r.run);
}
