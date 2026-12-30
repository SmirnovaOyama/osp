import { useSyncExternalStore } from 'react';
import type { CatStyle } from '../contexts/PixelCatContext';
import { kept } from './kept';
import type { ChristmasParts } from './season';

/* The settings the reader chooses, under Journal's own names for them, so
   its cats and Christmas decorations work here as they are. */

export interface Prefs {
    /** The season Christmas was turned off in, by the year of its December; 0, not at all. */
    'christmas.off': number;
    'christmas.hat': ChristmasParts['hat'];
    'christmas.lights': boolean;
    'christmas.snow': boolean;
    'christmas.tree': boolean;
    'cats.on': boolean;
    'cats.style': CatStyle;
}
type PrefId = keyof Prefs;

const FIRST: Prefs = {
    'christmas.off': 0,
    'christmas.hat': 'holly',
    'christmas.lights': true,
    'christmas.snow': true,
    'christmas.tree': true,
    'cats.on': true,
    'cats.style': 'flag',
};
const ONE_OF: Partial<Record<PrefId, readonly unknown[]>> = {
    'christmas.hat': ['holly', 'slouch', 'small', 'none'],
    'cats.style': ['flag', 'blue', 'pink'],
};

const store = kept<Partial<Prefs>>('os-quiz.prefs.v1', {}, raw => {
    const out: Record<string, unknown> = {};
    for (const [id, v] of Object.entries((raw ?? {}) as object)) {
        if (!(id in FIRST) || typeof v !== typeof FIRST[id as PrefId]) continue;
        const all = ONE_OF[id as PrefId];
        if (!all || all.includes(v)) out[id] = v;
    }
    return out as Partial<Prefs>;
});

export const subscribePrefs = store.subscribe;
export const pref = <K extends PrefId>(id: K): Prefs[K] => (store.get()[id] ?? FIRST[id]) as Prefs[K];
export const setPrefs = (values: Partial<Prefs>) =>
    store.set(old => ({ ...old, ...Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) }));
export const setPref = <K extends PrefId>(id: K, v: Prefs[K]) => setPrefs({ [id]: v } as Partial<Prefs>);
export const usePref = <K extends PrefId>(id: K): Prefs[K] => useSyncExternalStore(subscribePrefs, () => pref(id));
