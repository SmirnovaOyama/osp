import { flushSync } from 'react-dom';

/**
 * How one view gives way to the next (motion.css, "pages"): `push` into a
 * page from the one above it and `pop` back up animate. `fade` (across, to a
 * sibling page or another tab's page) and `none` (a tab chosen from a menu)
 * just show the new page: nothing was entered or left, and a cross-fade
 * between two pages reads as a flash. `deal` is between two pages that show
 * the same questions, a dot each on one and a numbered cell on the other: the
 * page itself stays put, and each question goes from the one to the other.
 */
export type ViewMove = 'push' | 'pop' | 'fade' | 'none' | 'deal';

/** Names the questions `dealt` where the page now shows them, for the browser
 *  to follow from the old page to the new. */
function nameDealt(dealt: number[]) {
    const wanted = new Set(dealt.map(String));
    document.querySelectorAll<HTMLElement>('.main-view [data-q]').forEach(el => {
        const n = el.dataset.q!;
        el.style.setProperty('view-transition-name', wanted.has(n) ? `q-${n}` : '');
        el.style.setProperty('view-transition-class', wanted.has(n) ? 'q' : '');
    });
}

type ViewTransitionDocument = Document & {
    startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> };
};

/**
 * Applies a change of view as a move. The page area is captured on its own
 * (`.main-view`), so the sidebar and the bottom bar stay out of it. With
 * reduced motion, without view transitions, or in a window nobody is looking
 * at (which has none to give), the change just happens.
 * `settle` runs once the arriving page has rendered in full inside the move
 * (a chart that measures itself has grown), for a scroll that needs the
 * page's final height to land.
 */
export function runViewMove(move: ViewMove, apply: () => void, settle?: () => void, dealt: number[] = []): void {
    const doc = document as ViewTransitionDocument;
    if (
        (move !== 'push' && move !== 'pop' && move !== 'deal') ||
        !doc.startViewTransition ||
        document.hidden ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
        apply();
        return;
    }
    const root = document.documentElement;
    root.dataset.move = move;
    if (move === 'deal') nameDealt(dealt);
    // The update stays synchronous. The browser draws no frame until it
    // returns, so waiting for one in here (to let the page settle) held the
    // old page frozen until the move timed out, four seconds later. flushSync
    // has already run every render the page asks for as it lays itself out.
    const transition = doc.startViewTransition(() => {
        flushSync(apply);
        settle?.();
        if (move === 'deal') nameDealt(dealt);
    });
    transition.finished.finally(() => {
        if (root.dataset.move === move) delete root.dataset.move;
        if (move === 'deal') nameDealt([]);
    });
}
