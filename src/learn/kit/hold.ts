import { useEffect, useRef, type RefObject } from 'react';

/* What a finger means where things can be carried and the page can be scrolled:
   if it moves on at once it scrolls, and if it rests on a thing for a moment
   it has taken hold of it. A mouse, or a finger on a handle, needn't wait. */

const REST = 180;

export interface Hold {
    /** A finger is down; `lift` is called if it stays. */
    rest: (lift: () => void) => void;
    /** It has moved on, or has been taken away. */
    pass: () => void;
}
/** `carried` tells whether something is in hand: from then on the page stays where it is. */
export function useHold(root: RefObject<HTMLElement | null>, carried: () => boolean): Hold {
    const timer = useRef<number | undefined>(undefined);
    const held = useRef(carried);
    held.current = carried;
    useEffect(() => {
        const el = root.current;
        if (!el) return;
        const stay = (e: Event) => {
            if (e.cancelable && held.current()) e.preventDefault();
        };
        // React's own listeners can't keep a page from scrolling.
        el.addEventListener('touchmove', stay, { passive: false });
        el.addEventListener('contextmenu', stay);
        return () => {
            window.clearTimeout(timer.current);
            el.removeEventListener('touchmove', stay);
            el.removeEventListener('contextmenu', stay);
        };
    }, [root]);
    return {
        rest: lift => {
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(lift, REST);
        },
        pass: () => window.clearTimeout(timer.current),
    };
}
