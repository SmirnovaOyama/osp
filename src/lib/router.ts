import { useSyncExternalStore } from 'react';
import { chapter } from '../data';
import { runViewMove, type ViewMove } from '../motion/viewMove';

/* Journal's router, with the page's address after the # so the site also
   opens as a file on its own, with no server behind it:
   #/              the questions, and #/exam beside it
   #/c/3           a chapter
   #/q/45          a question, in its chapter
   #/r/45          a question, in the run being gone through (lib/store.ts)
   #/sit/45        a question, in the exam being sat
   #/exam/<time>   an exam handed in
   #/search, #/topic/…, #/wrong, #/saved, #/settings, #/settings/…       */

export type SettingsSub = 'general' | 'data' | 'about' | 'appearance' | 'keys';
const SUBS: readonly string[] = ['general', 'data', 'about', 'appearance', 'keys'];

/** Where a question is opened: in its chapter, the run, or the exam. */
export type Within = 'chapter' | 'run' | 'exam';

export type Route =
    | { page: 'home'; tab?: 'exam' }
    | { page: 'chapter'; id: number }
    | { page: 'question'; n: number; within: Within }
    | { page: 'result'; at: number }
    | { page: 'search' }
    | { page: 'topic'; topic: string }
    | { page: 'wrong' }
    | { page: 'saved' }
    | { page: 'settings'; sub?: SettingsSub };

const WITHIN: Record<string, Within> = { q: 'chapter', r: 'run', sit: 'exam' };

export function parse(hash: string): Route {
    const [head = '', rest = ''] = hash.replace(/^#?\/?/, '').split('/');
    const num = Number(rest);
    if (head in WITHIN && num) return { page: 'question', n: num, within: WITHIN[head] };
    switch (head) {
        case 'c':
            return num ? { page: 'chapter', id: num } : { page: 'home' };
        case 'exam':
            return num ? { page: 'result', at: num } : { page: 'home', tab: 'exam' };
        case 'topic':
            try {
                return { page: 'topic', topic: decodeURIComponent(rest) };
            } catch {
                return { page: 'search' };
            }
        case 'search':
        case 'wrong':
        case 'saved':
            return { page: head };
        case 'settings':
            return { page: 'settings', sub: SUBS.includes(rest) ? (rest as SettingsSub) : undefined };
        default:
            return { page: 'home' };
    }
}

export function href(r: Route): string {
    switch (r.page) {
        case 'home':
            return r.tab ? '#/exam' : '#/';
        case 'chapter':
            return `#/c/${r.id}`;
        case 'question':
            return `#/${Object.keys(WITHIN).find(k => WITHIN[k] === r.within)}/${r.n}`;
        case 'result':
            return `#/exam/${r.at}`;
        case 'topic':
            return `#/topic/${encodeURIComponent(r.topic)}`;
        case 'settings':
            return r.sub ? `#/settings/${r.sub}` : '#/settings';
        default:
            return `#/${r.page}`;
    }
}

const here = () => location.hash || '#/';
let current = parse(here());
let currentPath = here();
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
    subs.add(f);
    return () => void subs.delete(f);
};

/** How deep in the site's own history the visitor is, kept in each entry so
 *  it's right after a reload and going forward as well as back. */
const depthHere = () => (history.state as { depth?: number } | null)?.depth ?? 0;
let depth = depthHere();
let returned = false;
export const cameBack = () => returned;
export const entryKey = () => `${depthHere()}:${here()}`;

function sync() {
    if (here() === currentPath) return;
    currentPath = here();
    current = parse(currentPath);
    subs.forEach(f => f());
}

/** The questions that go across between a chapter's card and its page. */
function dealtBetween(a: Route, b: Route): number[] | undefined {
    const [home, other] = a.page === 'home' ? [a, b] : [b, a];
    if (home.page !== 'home' || home.tab || other.page !== 'chapter') return;
    return chapter(other.id)?.questions.map(q => q.n);
}

let ownBack = false;
window.addEventListener('popstate', ev => {
    // Back by the browser's own gesture has already slid the page away.
    const byGesture = !ownBack && !!(ev as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition;
    ownBack = false;
    if (here() === currentPath) return;
    returned = true;
    depth = depthHere();
    const dealt = dealtBetween(current, parse(here()));
    runViewMove(byGesture ? 'none' : dealt ? 'deal' : 'pop', sync, undefined, dealt);
});

/** `deal`: questions shown on this page and the next, to go across between them. */
export function go(r: Route, opts: { replace?: boolean; move?: ViewMove; deal?: number[] } = {}) {
    const next = href(r);
    if (next === here()) return;
    const dealt = opts.deal ?? dealtBetween(current, r);
    const apply = () => {
        returned = false;
        if (opts.replace) history.replaceState(history.state, '', next);
        else history.pushState({ depth: ++depth }, '', next);
        sync();
    };
    runViewMove(opts.replace ? 'none' : (opts.move ?? (dealt ? 'deal' : 'push')), apply, undefined, dealt);
}

/** Back to the page this one was opened from, or up to `up` when it was opened from outside. */
export function backOr(up: Route) {
    if (depth > 0) {
        ownBack = true;
        history.back();
    } else go(up, { replace: true });
}

export const back = () => backOr({ page: 'home' });

export const useRoute = (): Route => useSyncExternalStore(subscribe, () => current);
