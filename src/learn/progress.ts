import { kept } from '../lib/kept';
import { cleanProgress, NO_PROGRESS, type Mark, type Progress } from '../lib/records';
import { clearDrafts } from './drafts';
import { unlead } from './led';

export type { Mark };

/* How far the reader has got, kept in this browser like the answers are. What
   each thing is called there is in lib/records.ts. */

const progress = kept<Progress>('os-quiz.learn.v1', NO_PROGRESS, cleanProgress);

export const useProgress = progress.use;
export const getProgress = progress.get;
export const setProgress = (p: Progress) => progress.set(p);
export const clearProgress = () => {
    progress.set(NO_PROGRESS);
    clearDrafts();
    unlead();
};

const put = <K extends 'parts' | 'done' | 'checks' | 'solved' | 'exercises' | 'terms' | 'rush'>(part: K, key: string, value: Progress[K][string]) =>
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
    const was = progress.get().solved[lab] ?? { goals: [] };
    if (!was.goals.includes(i)) put('solved', lab, { ...was, goals: [...was.goals, i].sort((a, b) => a - b) });
};
/** Its answer has been looked at: it can be gone on from, though it isn't solved. */
export const showKey = (lab: string, i: number) => {
    const was = progress.get().solved[lab] ?? { goals: [] };
    if (!was.goals.includes(i) && !was.shown?.includes(i)) put('solved', lab, { ...was, shown: [...(was.shown ?? []), i].sort((a, b) => a - b) });
};
export const recordBest = (lab: string, value: number, better: 'low' | 'high') => {
    const was = progress.get().solved[lab] ?? { goals: [] };
    if (was.best === undefined || (better === 'low' ? value < was.best : value > was.best)) put('solved', lab, { ...was, best: value, ...(better === 'low' && { low: true }) });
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
    return [p.parts, p.solved, p.exercises, p.terms, p.rush].reduce((n, kept) => n + Object.keys(kept).length, 0);
}
