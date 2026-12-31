import { useRef, useState, type PointerEvent as Ptr } from 'react';
import { play } from '../../lib/sound';
import { dropped } from './flip';

/* Picking something up and putting it down somewhere: whatever carries
   data-drag="its name" goes with the finger, and on a data-drop="place" it's
   let go there. A press that doesn't go anywhere is a tap (`tap`). */

const SLOP = 6;

export function useDrag({ drop, tap, can = () => true }: { drop: (thing: string, place: string) => void; tap?: (thing: string) => void; /** Whether it can be picked up just now. */ can?: (thing: string) => boolean }) {
    const press = useRef<{ id: number; x: number; y: number; el: HTMLElement; thing: string; moved: boolean } | null>(null);
    const [held, setHeld] = useState<string | null>(null);
    const [over, setOver] = useState<string | null>(null);

    const under = (x: number, y: number) => {
        for (const el of document.elementsFromPoint(x, y)) {
            const place = el instanceof HTMLElement ? el.closest<HTMLElement>('[data-drop]') : null;
            if (place) return place.dataset.drop!;
        }
        return null;
    };
    const letGo = () => {
        const p = press.current;
        press.current = null;
        if (p) {
            p.el.style.translate = '';
            p.el.removeAttribute('data-held');
        }
        setHeld(null);
        setOver(null);
        return p;
    };
    return {
        held,
        over,
        /** Put on the box that holds both the things and the places. */
        on: {
            onPointerDown: (e: Ptr<HTMLElement>) => {
                const el = (e.target as HTMLElement).closest<HTMLElement>('[data-drag]');
                if (!el || e.button !== 0 || !e.isPrimary || !can(el.dataset.drag!)) return;
                press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, el, thing: el.dataset.drag!, moved: false };
            },
            onPointerMove: (e: Ptr<HTMLElement>) => {
                const p = press.current;
                if (p?.id !== e.pointerId) return;
                const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
                if (!p.moved) {
                    if (Math.hypot(dx, dy) < SLOP) return;
                    p.moved = true;
                    play('lift');
                    p.el.setAttribute('data-held', '');
                    try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                        /* let go of already */
                    }
                    setHeld(p.thing);
                }
                p.el.style.translate = `${dx}px ${dy}px`;
                const place = under(e.clientX, e.clientY);
                if (place !== over) setOver(place);
            },
            onPointerUp: (e: Ptr<HTMLElement>) => {
                if (press.current?.id !== e.pointerId) return;
                const place = press.current.moved ? under(e.clientX, e.clientY) : null;
                const p = letGo()!;
                if (!p.moved) return;
                if (p.el.dataset.flip) dropped.set(p.el.dataset.flip, { x: e.clientX - p.x, y: e.clientY - p.y });
                if (place) {
                    play('place');
                    drop(p.thing, place);
                }
                // The click that follows a drag isn't a tap.
                const stop = (c: Event) => {
                    c.stopPropagation();
                    c.preventDefault();
                };
                window.addEventListener('click', stop, { capture: true, once: true });
                setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
            },
            onPointerCancel: (e: Ptr<HTMLElement>) => {
                if (press.current?.id === e.pointerId) letGo();
            },
            onClick: (e: React.MouseEvent<HTMLElement>) => {
                const el = (e.target as HTMLElement).closest<HTMLElement>('[data-drag]');
                if (!el || !tap || !can(el.dataset.drag!)) return;
                play('place');
                tap(el.dataset.drag!);
            },
        },
    };
}
