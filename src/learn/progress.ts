import { kept } from '../lib/kept';

/* How far the reader has got, kept in this browser like the answers are. A
   lesson is '3.2', a check in it '3.2.part.0', a lab '3.round-robin', an
   exercise '3.7', a term '3.时间片'. */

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
interface Progress {
    /** How many parts of a lesson have been gone through. */
    parts: Record<string, number>;
    /** When a lesson was finished. */
    done: Record<string, number>;
    checks: Record<string, Mark>;
    /** A lab's tasks that are done, counted from 0, and its best score. */
    labs: Record<string, { goals: number[]; best?: number }>;
    exercises: Record<string, Tried>;
    /** Terms known, and when they were last. */
    terms: Record<string, number>;
    /** A chapter's quick round: the best time, in ms. */
    rush: Record<string, number>;
    /** The lesson read last. */
    last?: string;
}

const NONE: Progress = { parts: {}, done: {}, checks: {}, labs: {}, exercises: {}, terms: {}, rush: {} };
const box = <T>(raw: unknown): Record<string, T> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, T>) : {});

const progress = kept<Progress>('os-quiz.learn.v1', NONE, raw => {
    const p = box<unknown>(raw);
    return {
        parts: box(p.parts),
        done: box(p.done),
        checks: box(p.checks),
        labs: box(p.labs),
        exercises: box(p.exercises),
        terms: box(p.terms),
        rush: box(p.rush),
        last: typeof p.last === 'string' ? p.last : undefined,
    };
});

export const useProgress = progress.use;
export const clearProgress = () => progress.set(NONE);

const put = <K extends 'parts' | 'done' | 'checks' | 'labs' | 'exercises' | 'terms' | 'rush'>(part: K, key: string, value: Progress[K][string]) =>
    progress.set(old => ({ ...old, [part]: { ...old[part], [key]: value } }));

/** The lesson being read, for “继续”. */
export const visit = (lesson: string) => progress.get().last !== lesson && progress.set(old => ({ ...old, last: lesson }));
/** Gone through this many of its parts: never fewer than before. */
export const reachPart = (lesson: string, n: number) => (progress.get().parts[lesson] ?? 0) < n && put('parts', lesson, n);
export const finishLesson = (lesson: string) => progress.get().done[lesson] || put('done', lesson, Date.now());
/** The first answer is the one that counts. */
export const markCheck = (key: string, mark: Mark) => {
    const was = progress.get().checks[key];
    put('checks', key, was ? { ...mark, ok: was.ok } : mark);
};
/** Taken back to be done over: how it was done the first time stays. */
export const redoCheck = (key: string) => {
    const was = progress.get().checks[key];
    if (was) put('checks', key, { ok: was.ok });
};
export const reachGoal = (lab: string, i: number) => {
    const was = progress.get().labs[lab] ?? { goals: [] };
    if (!was.goals.includes(i)) put('labs', lab, { ...was, goals: [...was.goals, i].sort((a, b) => a - b) });
};
export const recordBest = (lab: string, value: number, better: 'low' | 'high') => {
    const was = progress.get().labs[lab] ?? { goals: [] };
    if (was.best === undefined || (better === 'low' ? value < was.best : value > was.best)) put('labs', lab, { ...was, best: value });
};
export const recordExercise = (key: string, score: number) => put('exercises', key, { at: Date.now(), score });
export const knowTerm = (key: string, known: boolean) =>
    progress.set(old => {
        const terms = { ...old.terms };
        if (known) terms[key] = Date.now();
        else delete terms[key];
        return { ...old, terms };
    });
export const recordRush = (chapter: number, ms: number) => {
    const was = progress.get().rush[chapter];
    if (was === undefined || ms < was) put('rush', String(chapter), ms);
};

/** How many things there are to show for it, all chapters together. */
export function useLearnt(): number {
    const p = progress.use();
    return [p.parts, p.labs, p.exercises, p.terms, p.rush].reduce((n, kept) => n + Object.keys(kept).length, 0);
}
