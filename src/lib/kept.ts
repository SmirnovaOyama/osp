import { useSyncExternalStore } from 'react';

/* A value kept in this browser, shared by whatever on the page reads it and
   by the site's other tabs. With storage closed off (a private window) it
   still holds until the page closes. */

export interface Kept<T> {
    get: () => T;
    set: (next: T | ((old: T) => T)) => void;
    use: () => T;
    subscribe: (f: () => void) => () => void;
}

export function kept<T>(key: string, first: T, clean: (raw: unknown) => T): Kept<T> {
    const read = (): T => {
        try {
            const line = localStorage.getItem(key);
            return line === null ? first : clean(JSON.parse(line));
        } catch {
            return first;
        }
    };
    let now = read();
    const subs = new Set<() => void>();
    const tell = () => subs.forEach(f => f());
    window.addEventListener('storage', e => {
        if (e.key !== key && e.key !== null) return;
        now = read();
        tell();
    });
    const subscribe = (f: () => void) => {
        subs.add(f);
        return () => void subs.delete(f);
    };
    const get = () => now;
    return {
        get,
        subscribe,
        set(next) {
            now = typeof next === 'function' ? (next as (old: T) => T)(now) : next;
            try {
                localStorage.setItem(key, JSON.stringify(now));
            } catch {
                /* private window, or full */
            }
            tell();
        },
        use: () => useSyncExternalStore(subscribe, get),
    };
}
