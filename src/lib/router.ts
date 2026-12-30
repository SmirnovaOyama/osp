import { useSyncExternalStore } from 'react';
import { chapter } from '../data';
import { runViewMove, type ViewMove } from '../motion/viewMove';

/* Journal's router, with the page's address after the # so the site also
   opens as a file on its own, with no server behind it:
   #/              the questions, with #/exam and #/wrong beside it
   #/c/3           a chapter
   #/q/45          a question, in its chapter
   #/r/45          a question, in the run being gone through (lib/store.ts)
   #/sit/45        a question, in the exam being sat
   #/exam/<time>   an exam handed in
   #/learn         the chapters to learn, and #/learn/labs all their labs
   #/learn/3       a chapter of it, with #/learn/3/2 its second lesson (and a
                   part of that after it), /x/7 an exercise, /lab/… one lab,
                   /cards its terms and /rush its quick round
   #/import        records from another device, with #/import/<digits> one of
                   the codes they came in (lib/pack.ts)
   #/start         how to learn here, which #/ is too for someone new
   #/search, #/topic/…, #/saved, #/settings, #/settings/…                */

export type SettingsSub = 'general' | 'data' | 'about' | 'appearance' | 'keys' | 'code';
const SUBS: readonly string[] = ['general', 'data', 'about', 'appearance', 'keys', 'code'];

/** Where a question is opened: in its chapter, the run, or the exam. */
export type Within = 'chapter' | 'run' | 'exam';

export type Route =
    | { page: 'home'; tab?: 'exam' | 'wrong' }
    | { page: 'start' }
    | { page: 'chapter'; id: number }
    | { page: 'question'; n: number; within: Within }
    | { page: 'result'; at: number }
    | { page: 'learn'; tab?: 'labs' }
    | { page: 'learn-chapter'; id: number }
    | { page: 'lesson'; id: number; lesson: number; part?: string }
    | { page: 'exercise'; id: number; n: number }
    | { page: 'lab'; id: number; lab: string }
    | { page: 'cards'; id: number }
    | { page: 'rush'; id: number }
    | { page: 'search' }
    | { page: 'topic'; topic: string }
    | { page: 'saved' }
    | { page: 'import'; code?: string }
    | { page: 'settings'; sub?: SettingsSub };

const WITHIN: Record<string, Within> = { q: 'chapter', r: 'run', sit: 'exam' };

function parseLearn([first = '', second = '', third = '']: string[]): Route {
    const id = Number(first);
    if (!id) return { page: 'learn', tab: first === 'labs' ? 'labs' : undefined };
    if (Number(second)) return { page: 'lesson', id, lesson: Number(second), part: third || undefined };
    if (second === 'x' && Number(third)) return { page: 'exercise', id, n: Number(third) };
    if (second === 'lab' && third) return { page: 'lab', id, lab: third };
    if (second === 'cards' || second === 'rush') return { page: second, id };
    return { page: 'learn-chapter', id };
}

export function parse(hash: string): Route {
    const [head = '', rest = '', ...more] = hash.replace(/^#?\/?/, '').split('/');
    const num = Number(rest);
    if (head in WITHIN && num) return { page: 'question', n: num, within: WITHIN[head] };
    switch (head) {
        case 'c':
            return num ? { page: 'chapter', id: num } : { page: 'home' };
        case 'exam':
            return num ? { page: 'result', at: num } : { page: 'home', tab: 'exam' };
        case 'wrong':
            return { page: 'home', tab: 'wrong' };
        case 'learn':
            return parseLearn([rest, ...more]);
        case 'topic':
            try {
                return { page: 'topic', topic: decodeURIComponent(rest) };
            } catch {
                return { page: 'search' };
            }
        case 'start':
        case 'search':
        case 'saved':
            return { page: head };
        case 'import':
            return { page: 'import', code: rest || undefined };
        case 'settings':
            return { page: 'settings', sub: SUBS.includes(rest) ? (rest as SettingsSub) : undefined };
        default:
            return { page: 'home' };
    }
}

export function href(r: Route): string {
    switch (r.page) {
        case 'home':
            return r.tab ? `#/${r.tab}` : '#/';
        case 'chapter':
            return `#/c/${r.id}`;
        case 'question':
            return `#/${Object.keys(WITHIN).find(k => WITHIN[k] === r.within)}/${r.n}`;
        case 'result':
            return `#/exam/${r.at}`;
        case 'learn':
            return r.tab ? '#/learn/labs' : '#/learn';
        case 'learn-chapter':
            return `#/learn/${r.id}`;
        case 'lesson':
            return `#/learn/${r.id}/${r.lesson}${r.part ? `/${r.part}` : ''}`;
        case 'exercise':
            return `#/learn/${r.id}/x/${r.n}`;
        case 'lab':
            return `#/learn/${r.id}/lab/${r.lab}`;
        case 'cards':
        case 'rush':
            return `#/learn/${r.id}/${r.page}`;
        case 'topic':
            return `#/topic/${encodeURIComponent(r.topic)}`;
        case 'import':
            return r.code ? `#/import/${r.code}` : '#/import';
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
/** An address typed or pasted while the site is open makes an entry with no
 *  depth yet: a page gone to, not one come back to. */
const unmarked = () => (history.state as { depth?: number } | null)?.depth === undefined;
const mark = (at: number) => history.replaceState({ ...history.state, depth: at }, '');
if (unmarked()) mark(0);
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
    const typed = unmarked();
    if (typed) mark(depth + 1);
    returned = !typed;
    depth = depthHere();
    const dealt = dealtBetween(current, parse(here()));
    runViewMove(byGesture ? 'none' : dealt ? 'deal' : typed ? 'push' : 'pop', sync, undefined, dealt);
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
