import { useEffect, useState, type ComponentType } from 'react';
import { OUTLINE } from './outline';
import type { ChapterData } from './types';

/* A chapter's lessons, labs and exercises, fetched when they're first asked
   for (in the one-file build they're already here, and arrive at once). Each
   lab is a file of its own, chN/labs/<id>.tsx: one that doesn't load is
   missing from its page, and nothing else is. */

export interface ChapterContent extends ChapterData {
    /** What each lab draws, by its id. */
    views: Record<string, ComponentType>;
}

const files = import.meta.glob<{ default: ChapterData }>('./ch*/index.ts');
const labs = import.meta.glob<{ default: ComponentType }>('./ch*/labs/*.tsx');
const here = new Map<number, ChapterContent>();
const coming = new Map<number, Promise<void>>();

async function fetchAll(id: number) {
    const views: Record<string, ComponentType> = {};
    const [data] = await Promise.all([
        files[`./ch${id}/index.ts`](),
        ...Object.entries(labs)
            .filter(([path]) => path.startsWith(`./ch${id}/`))
            .map(([path, get]) =>
                get().then(
                    m => void (views[path.split('/').pop()!.slice(0, -4)] = m.default),
                    e => console.error(`${path} 没有载入`, e),
                ),
            ),
    ]);
    // A lab that isn't built yet isn't there: not on a page, not in a lesson, not to be found.
    here.set(id, { ...data.default, labs: data.default.labs.filter(l => views[l.id]), views });
}

export function load(id: number): Promise<void> {
    if (!files[`./ch${id}/index.ts`] || here.has(id)) return Promise.resolve();
    let p = coming.get(id);
    if (!p) {
        p = fetchAll(id).catch(e => {
            coming.delete(id);
            console.error(`第 ${id} 章没有载入`, e);
        });
        coming.set(id, p);
    }
    return p;
}

export const loadAll = () => Promise.all(OUTLINE.map(c => load(c.id))).then(() => undefined);

export function useContent(id: number): ChapterContent | undefined {
    const [, again] = useState(0);
    useEffect(() => {
        let on = true;
        if (!here.has(id)) void load(id).then(() => on && again(n => n + 1));
        return () => {
            on = false;
        };
    }, [id]);
    return here.get(id);
}

/** Every chapter there is, once they've all come. */
export function useAllContent(): Map<number, ChapterContent> {
    const [, again] = useState(0);
    useEffect(() => {
        let on = true;
        if (OUTLINE.some(c => !here.has(c.id))) void loadAll().then(() => on && again(n => n + 1));
        return () => {
            on = false;
        };
    }, []);
    return here;
}
