import type { CSSProperties, ReactNode } from 'react';
import { ink, type Tone } from './figures';
import { rem } from './size';

/* A floor with places on it, and somebody who goes from one to another with
   something in their hands: the CPU between the cells of memory, a request
   between the queues. Where they are is all the lab says; the walking is done
   here. */

export interface Spot {
    id: string;
    /** Its middle: across in %, down in px. */
    x: number;
    y: number;
    w?: number;
    h?: number;
    /** Its address or its name, over what's in it. */
    name?: ReactNode;
    children?: ReactNode;
    k?: number;
    tone?: Tone;
    says?: string;
}
export interface Walker {
    id: string;
    name: ReactNode;
    /** The place they're at. */
    at: string;
    /** What they have in their hands. */
    holds?: ReactNode;
    k?: number;
    tone?: Tone;
    /** Aside from the middle of the place, in px. */
    dx?: number;
    dy?: number;
}

export function Floor({ h, spots, walkers = [], onSpot, label, pace, children }: { h: number; /** How long a frame stands, in ms: the walking is done within it. */ pace?: number; spots: readonly Spot[]; walkers?: readonly Walker[]; onSpot?: (id: string) => void; label: string; children?: ReactNode }) {
    return (
        <div className="floor" style={{ height: rem(h), ...(pace ? { '--walk': `${Math.min(420, Math.round(pace * 0.85))}ms` } : null) } as CSSProperties} role="group" aria-label={label}>
            {spots.map(s => {
                const rest = { className: 'spot', 'data-tone': s.tone, 'data-k': s.k ? '' : undefined, 'data-named': s.name !== undefined || undefined, style: { left: `${s.x}%`, top: rem(s.y), width: rem(s.w ?? 52), height: rem(s.h ?? 48), ...ink(s.k) }, 'aria-label': s.says };
                const inside = (
                    <>
                        {s.name !== undefined && <small>{s.name}</small>}
                        <span>{s.children}</span>
                    </>
                );
                return onSpot ? (
                    <button key={s.id} type="button" {...rest} onClick={() => onSpot(s.id)}>
                        {inside}
                    </button>
                ) : (
                    <div key={s.id} {...rest}>
                        {inside}
                    </div>
                );
            })}
            {walkers.map(w => {
                const s = spots.find(x => x.id === w.at);
                if (!s) return null;
                return (
                    <span key={w.id} className="walker" data-tone={w.tone} data-k={w.k ? '' : undefined} style={{ left: `calc(${s.x}% + ${rem(w.dx ?? 0)})`, top: rem(s.y + (w.dy ?? 0)), ...ink(w.k) }}>
                        {w.holds !== undefined && <i>{w.holds}</i>}
                        <b>{w.name}</b>
                    </span>
                );
            })}
            {children}
        </div>
    );
}
