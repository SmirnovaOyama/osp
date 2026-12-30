import { useLayoutEffect, useRef } from 'react';
import { reducedMotion } from '../../lib/spring';

/* Things that change place go there: whatever carries data-flip="its name"
   inside the box is moved from where it stood to where it stands now, each
   time the box is drawn again. One that's new comes up where it is. */

/** Let go of by a finger (drag.ts), this far from its place: it goes on from there. */
export const dropped = new Map<string, { x: number; y: number }>();

const MOVE = { duration: 460, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' };

export function useFlip<T extends HTMLElement = HTMLDivElement>() {
    const box = useRef<T>(null);
    const was = useRef<Map<string, { x: number; y: number }> | null>(null);
    useLayoutEffect(() => {
        const el = box.current;
        if (!el) return;
        const still = reducedMotion();
        const from = el.getBoundingClientRect();
        const old = was.current;
        const now = new Map<string, { x: number; y: number }>();
        el.querySelectorAll<HTMLElement>('[data-flip]').forEach(x => {
            const name = x.dataset.flip!;
            // On its way somewhere already: it carries on from where it is.
            const running = x.getAnimations().filter(a => a.id === 'flip');
            const on = running.length ? new DOMMatrix(getComputedStyle(x).transform) : null;
            running.forEach(a => a.cancel());
            const r = x.getBoundingClientRect();
            const at = { x: r.left - from.left, y: r.top - from.top };
            now.set(name, at);
            if (still || !old) return;
            const before = old.get(name);
            if (!before) {
                x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
                return;
            }
            const off = dropped.get(name);
            dropped.delete(name);
            const dx = before.x + (on?.e ?? 0) + (off?.x ?? 0) - at.x;
            const dy = before.y + (on?.f ?? 0) + (off?.y ?? 0) - at.y;
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
            const a = x.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], MOVE);
            a.id = 'flip';
        });
        was.current = now;
    });
    return box;
}
