import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Ptr } from 'react';
import { play } from '../../lib/sound';
import { ink } from './figures';
import { useFlip } from './flip';
import { useHold } from './hold';
import { rem, useUnit } from './size';

/* A program put together out of cards: they're taken from a deck, laid in a
   list, moved about in it and thrown out of it. A jump comes with the place
   it lands on, and a line shows which goes with which. Running it is the
   lab's to do; it says which card is being carried out. */

export interface CardDef {
    op: string;
    /** What's written on it. */
    name: string;
    /** What has to be said with it: a place in the list to go to, or one of these. */
    arg?: 'jump' | readonly { v: string; name: string }[];
    k?: number;
}
export interface Step {
    id: number;
    op: string;
    /** For a jump, the number of the place it lands on. */
    arg?: string;
}
/** The place a jump lands on: it's in the list, and does nothing. */
export const MARK = '·';

/** From one line to the next, and what's over the first: in learn.css too. */
const PITCH = 34;
const PAD = 6;
const LETTERS = 'abcdefgh';

/** Steps that do something, in order: a place to land on isn't one. */
export const real = (steps: readonly Step[]) => steps.filter(s => s.op !== MARK);
/** Where a jump goes: which of the real steps comes after its landing place. */
export const lands = (steps: readonly Step[], jump: Step) => real(steps.slice(0, steps.findIndex(s => String(s.id) === jump.arg))).length;
/** As a line of text, to be kept, and back. What isn't in the deck is left out. */
export const pack = (steps: readonly Step[]) => steps.map(s => `${s.id}:${s.op}${s.arg === undefined ? '' : `:${s.arg}`}`).join(' ');
export function unpack(text: string, deck: readonly CardDef[]): Step[] {
    const all = text.split(' ').flatMap((x): Step[] => {
        const [id, op, arg] = x.split(':');
        return Number(id) && (op === MARK || deck.some(d => d.op === op)) ? [{ id: Number(id), op, ...(arg === undefined ? null : { arg }) }] : [];
    });
    const there = new Set(all.filter(s => s.op === MARK).map(s => String(s.id)));
    const jumps = all.filter(s => deck.find(d => d.op === s.op)?.arg === 'jump');
    return all.filter(s => (s.op === MARK ? jumps.some(j => j.arg === String(s.id)) : !jumps.includes(s) || there.has(s.arg!)));
}

export function Cards({ deck, steps, onChange, rows, at, fault, from = 1, most = 40, locked, label, name }: { /** Said over it, with how many cards there are of how many there may be. */ name?: string; deck: readonly CardDef[]; steps: readonly Step[]; onChange: (steps: Step[]) => void; /** How many lines are seen at once. */ rows: number; /** The step being carried out, by its id. */ at?: number; fault?: number; /** The number of the first line. */ from?: number; most?: number; locked?: boolean; label: string }) {
    const box = useRef<HTMLDivElement>(null);
    const list = useFlip<HTMLDivElement>();
    const u = useUnit();
    const ghost = useRef<HTMLDivElement>(null);
    const press = useRef<{ pointer: number; x: number; y: number; card: string; moved: boolean; dx: number; dy: number; w: number; /** A finger that has begun to scroll. */ off?: boolean } | null>(null);
    const [held, setHeld] = useState<{ card: string; w: number; slot?: number }>();
    /** The step that new ones are put after, and the one whose word is being chosen. */
    const [after, setAfter] = useState<number>();
    const [asking, setAsking] = useState<number>();
    const kind = (op: string) => deck.find(d => d.op === op);
    const asked = steps.find(s => s.id === asking);
    const options = asked && !locked ? kind(asked.op)?.arg : undefined;
    const marks = steps.filter(s => s.op === MARK).map(s => String(s.id));
    const letter = (id?: string) => LETTERS[marks.indexOf(id ?? '') % LETTERS.length] ?? '';

    const put = (next: Step[], sound: 'place' | 'unplug' = 'place') => {
        play(sound);
        onChange(next);
    };
    const add = (op: string, slot: number) => {
        const d = kind(op);
        if (!d || real(steps).length >= most) return;
        const id = Math.max(0, ...steps.map(s => s.id)) + 1;
        const more: Step[] = d.arg === 'jump' ? [{ id: id + 1, op: MARK }, { id, op, arg: String(id + 1) }] : [{ id, op, ...(d.arg ? { arg: d.arg[0].v } : null) }];
        put([...steps.slice(0, slot), ...more, ...steps.slice(slot)]);
        setAfter(id);
        setAsking(Array.isArray(d.arg) && d.arg.length > 1 ? id : undefined);
    };
    const remove = (id: number) => {
        const s = steps.find(x => x.id === id);
        if (!s) return;
        // A jump and the place it lands on go together.
        const pair = s.op === MARK ? steps.find(x => x.arg === String(id) && kind(x.op)?.arg === 'jump')?.id : kind(s.op)?.arg === 'jump' ? Number(s.arg) : undefined;
        put(steps.filter(x => x.id !== id && x.id !== pair), 'unplug');
        setAsking(undefined);
        setAfter(undefined);
    };
    const move = (id: number, slot: number) => {
        const i = steps.findIndex(s => s.id === id);
        const rest = steps.filter(s => s.id !== id);
        const to = slot > i ? slot - 1 : slot;
        put([...rest.slice(0, to), steps[i], ...rest.slice(to)]);
        setAfter(id);
    };

    // The card being carried out, or the one just laid down, is always one that can be seen.
    const eye = at ?? after;
    useEffect(() => {
        const view = list.current?.parentElement;
        const i = steps.findIndex(s => s.id === eye);
        if (!view || i < 0) return;
        const top = i * PITCH * u;
        const to = Math.min(top, Math.max(view.scrollTop, top + (PITCH + PAD * 2) * u - view.clientHeight));
        if (to !== view.scrollTop) view.scrollTo({ top: to, behavior: 'smooth' });
        // Only when another card is meant, or there is one more: not on every drawing.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eye, steps.length]);

    const slotAt = (e: { clientX: number; clientY: number }) => {
        const r = list.current?.parentElement?.getBoundingClientRect();
        if (!r || e.clientX < r.left - 16 || e.clientX > r.right + 10 || e.clientY < r.top - 24 || e.clientY > r.bottom + 24) return undefined;
        return Math.min(steps.length, Math.max(0, Math.round((e.clientY - r.top + list.current!.parentElement!.scrollTop - PAD * u) / (PITCH * u))));
    };
    const hold = useHold(box, () => !!press.current?.moved);
    const letGo = () => {
        const p = press.current;
        press.current = null;
        hold.pass();
        setHeld(undefined);
        return p;
    };
    /** It's in hand from here on. */
    const lift = () => {
        const p = press.current;
        if (!p || p.moved) return;
        p.moved = true;
        try {
            box.current?.setPointerCapture(p.pointer);
        } catch {
            /* let go of already */
        }
        play('lift');
        setAsking(undefined);
    };
    const carry = (e: { clientX: number; clientY: number }) => {
        const p = press.current!;
        const slot = slotAt(e);
        if (held?.card !== p.card || held.slot !== slot) setHeld({ card: p.card, w: p.w, slot });
        const r = box.current!.getBoundingClientRect();
        const z = r.width / (box.current!.offsetWidth || 1) || 1;
        const go = () => ghost.current && (ghost.current.style.translate = `${(e.clientX - r.left - p.dx) / z}px ${(e.clientY - r.top - p.dy) / z}px`);
        if (ghost.current) go();
        else queueMicrotask(go);
    };
    const hands = {
        onPointerDown: (e: Ptr<HTMLElement>) => {
            const el = (e.target as HTMLElement).closest<HTMLElement>('[data-card]');
            if (!el || locked || e.button !== 0 || !e.isPrimary || (e.target as HTMLElement).closest('[data-still]')) return;
            const r = el.getBoundingClientRect();
            press.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, card: el.dataset.card!, moved: false, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width };
            if (e.pointerType === 'touch' && !(e.target as HTMLElement).closest('.step-grip'))
                hold.rest(() => {
                    const p = press.current;
                    if (!p || p.off) return;
                    lift();
                    carry({ clientX: p.x, clientY: p.y });
                });
        },
        onPointerMove: (e: Ptr<HTMLElement>) => {
            const p = press.current;
            if (p?.pointer !== e.pointerId) return;
            if (!p.moved) {
                const [x, y] = [e.clientX - p.x, e.clientY - p.y];
                if (p.off || Math.hypot(x, y) < 6) return;
                // Down or up is where the page goes, so a finger that hasn't waited means the page.
                p.off = e.pointerType === 'touch' && !(e.target as HTMLElement).closest('.step-grip') && Math.abs(y) > Math.abs(x);
                hold.pass();
                if (p.off) return;
                lift();
            }
            carry(e);
        },
        onPointerUp: (e: Ptr<HTMLElement>) => {
            if (press.current?.pointer !== e.pointerId) return;
            const slot = press.current.moved ? slotAt(e) : undefined;
            const p = letGo()!;
            if (!p.moved) return;
            if (p.card.startsWith('+')) slot !== undefined && add(p.card.slice(1), slot);
            else if (slot === undefined) remove(Number(p.card));
            else move(Number(p.card), slot);
            const stop = (c: Event) => {
                c.stopPropagation();
                c.preventDefault();
            };
            window.addEventListener('click', stop, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50);
        },
        onPointerCancel: (e: Ptr<HTMLElement>) => {
            if (press.current?.pointer === e.pointerId) letGo();
        },
    };
    const keys = (e: KeyboardEvent, i: number) => {
        const s = steps[i];
        if (locked) return;
        if (e.key === 'Delete' || e.key === 'Backspace') remove(s.id);
        else if (e.altKey && e.key === 'ArrowUp' && i > 0) move(s.id, i - 1);
        else if (e.altKey && e.key === 'ArrowDown' && i < steps.length - 1) move(s.id, i + 2);
        else return;
        e.preventDefault();
    };

    let line = from - 1;
    const numbers = steps.map(s => (s.op === MARK ? undefined : ++line));
    const words = (s: Step) => {
        const d = kind(s.op);
        if (s.op === MARK) return letter(String(s.id));
        return d?.name ?? '';
    };
    const said = (s: Step) => {
        const arg = kind(s.op)?.arg;
        return arg === 'jump' ? letter(s.arg) : arg?.find(o => o.v === s.arg)?.name;
    };
    const jumps = steps.flatMap((s, i) => {
        if (kind(s.op)?.arg !== 'jump') return [];
        const j = steps.findIndex(x => String(x.id) === s.arg);
        return j < 0 ? [] : [{ id: s.id, i, j }];
    });
    const hand = held && (held.card.startsWith('+') ? kind(held.card.slice(1))?.name : steps.filter(s => String(s.id) === held.card).map(s => `${words(s)}${said(s) ? ` ${said(s)}` : ''}`)[0]);
    const dial = held && (held.card.startsWith('+') ? kind(held.card.slice(1)) : kind(steps.find(s => String(s.id) === held.card)?.op ?? ''));
    return (
<div ref={box} className="cards" role="group" aria-label={label} data-held={held ? '' : undefined} data-jumps={deck.some(d => d.arg === 'jump') || undefined} {...hands}>
            {name !== undefined && (
                <p className="cards-name">
                    <span>{name}</span>
                    {most < 40 && (
                        <span data-over={real(steps).length > most || undefined}>
                            {real(steps).length} / {most} 张
                        </span>
                    )}
                </p>
            )}
            <div className="cards-view scrollbar-hide" style={{ height: rem(rows * PITCH + PAD * 2) }} data-long={steps.length > rows || undefined}>
                <div ref={list} className="cards-list">
                    {steps.map((s, i) => {
                        const d = kind(s.op);
                        const arg = said(s);
                        return (
                            <div key={s.id} className="step" data-flip={`s${s.id}`} data-card={s.id} data-gone={held?.card === String(s.id) || undefined} data-at={at === s.id || undefined} data-fault={fault === s.id || undefined} data-after={(after === s.id && !locked && i < steps.length - 1) || undefined}>
                                <span className="step-no">{numbers[i] ?? ''}</span>
                                <span className="card" data-mark={s.op === MARK || undefined} data-k={d?.k ? '' : undefined} style={ink(d?.k)}>
                                    <button type="button" disabled={locked} aria-label={`${numbers[i] ?? '落点'} ${words(s)}${arg ? ` ${arg}` : ''}`} aria-pressed={after === s.id} onClick={() => setAfter(after === s.id ? undefined : s.id)} onKeyDown={e => keys(e, i)}>
                                        {words(s)}
                                        {arg !== undefined && d?.arg === 'jump' ? ` ${arg}` : ''}
                                    </button>
                                    {arg !== undefined && d?.arg !== 'jump' && (
                                        <button type="button" className="card-arg" data-still="" disabled={locked} aria-expanded={asking === s.id} onClick={() => setAsking(asking === s.id ? undefined : s.id)}>
                                            {arg}
                                        </button>
                                    )}
                                </span>
                                <span className="step-grip" aria-hidden="true" />
                            </div>
                        );
                    })}
                    {jumps.length > 0 && (
                        <svg className="cards-jumps" width="26" height={steps.length * PITCH * u} aria-hidden="true">
                            {jumps.map(({ id, i, j }) => {
                                const [a, b] = [i, j].map(n => (n + 0.5) * PITCH * u);
                                const out = 8 + Math.min(16, Math.abs(i - j) * 3);
                                return (
                                    <g key={id}>
                                        <path d={`M1 ${a}C${out + 6} ${a} ${out + 6} ${b} 2 ${b}`} />
                                        <path d={`M6 ${b - 4}L2 ${b}L6 ${b + 4}`} />
                                    </g>
                                );
                            })}
                        </svg>
                    )}
                    {held?.slot !== undefined && <span className="cards-slot" style={{ top: held.slot * PITCH * u - 1 }} />}
                </div>
            </div>
            <div className="cards-deck" data-out={(held && !held.card.startsWith('+') && held.slot === undefined) || undefined}>
                {Array.isArray(options)
                    ? (options as readonly { v: string; name: string }[]).map(o => (
                          <button
                              key={o.v}
                              type="button"
                              className="card card-option"
                              aria-pressed={asked!.arg === o.v}
                              onClick={() => {
                                  play('key');
                                  onChange(steps.map(s => (s.id === asked!.id ? { ...s, arg: o.v } : s)));
                                  setAsking(undefined);
                              }}
                          >
                              {o.name}
                          </button>
                      ))
                    : deck.map(d => (
                          <button key={d.op} type="button" className="card" data-card={`+${d.op}`} data-k={d.k ? '' : undefined} style={ink(d.k)} disabled={locked} onClick={() => add(d.op, after === undefined ? steps.length : steps.findIndex(s => s.id === after) + 1 || steps.length)}>
                              {d.name}
                          </button>
                      ))}
            </div>
            {held && (
                <div ref={ghost} className="card card-ghost" data-k={dial?.k ? '' : undefined} style={{ width: Math.min(held.w, 150), ...ink(dial?.k) }} aria-hidden="true">
                    {hand}
                </div>
            )}
        </div>
    );
}
