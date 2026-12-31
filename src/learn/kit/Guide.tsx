import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ChevronRight } from '../../components/icons';
import { Rich, Terms } from '../../components/Rich';
import Tick from '../../components/Tick';
import { play } from '../../lib/sound';
import { reducedMotion } from '../../lib/spring';
import { foldGuide, leadTo, led } from '../led';
import { termsIn } from '../terms';
import type { GuideStep } from '../types';
import { useFlip } from './flip';

/* The way to a level's solution, a step at a time (labs/<id>.guide.ts), for
   whoever doesn't see where to begin. What was found out last stays over
   what's asked next, and once the level is solved all of it can be read from
   the top. A step that's done by something that happened in the lab waits to
   be gone on from: until then the panel is as tall as it was, for under it
   somebody is at work. A word that may be new to the reader can be pressed,
   as in a lesson: it says what it means where the hint would stand. */

/** How many of its steps are done. The last one is the level itself. */
export function useLed(id: string, steps: readonly GuideStep[] | undefined, solved: boolean) {
    const was = led.use().at[id] ?? 0;
    return !steps ? 0 : solved ? steps.length : Math.min(was, steps.length - 1);
}
/** Brings it before the reader's eyes, wherever they are in the lab. */
export function callGuide(root: RefObject<HTMLElement>) {
    foldGuide(false);
    requestAnimationFrame(() => {
        const el = root.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const still = reducedMotion();
        if (r.top < parseFloat(getComputedStyle(el).scrollMarginTop) || r.bottom > innerHeight) el.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
        else if (!still) el.animate([{}, { backgroundColor: 'color-mix(in oklab, var(--accent) 20%, var(--bg))', offset: 0.3 }, {}], { duration: 700, easing: 'ease-out' });
    });
}

export function Guide({ root, id, steps, done, held, tried, laid, onNext }: { root: RefObject<HTMLElement>; id: string; steps: readonly GuideStep[]; done: number; /** The step that was done by what happened in the lab, until the reader goes on. */ held?: number; /** An attempt has been seen to its end. */ tried: boolean; /** What the reader has put together. */ laid: Readonly<Record<string, string>>; /** Goes on, from what was done or from what was answered. */ onNext: (done?: number) => void }) {
    const { shut } = led.use();
    const step = held === undefined ? (steps[done] as GuideStep | undefined) : undefined;
    const room = useRef<HTMLDivElement>(null);
    /** Answers that were given and don't hold, the last of them last. */
    const [wrong, setWrong] = useState<readonly string[]>([]);
    const [helped, setHelped] = useState(false);
    /** The word that was pressed, and what it means. */
    const [asked, setAsked] = useState<string>();
    const [was, setWas] = useState(done);
    if (was !== done) {
        setWas(done);
        setWrong([]);
        setHelped(false);
        setAsked(undefined);
    }
    const terms = useMemo(() => ({ open: asked ?? null, press: (name: string) => setAsked(old => (old === name ? undefined : name)) }), [asked]);
    const go = useRef(() => {});
    go.current = () => {
        play('place');
        leadTo(id, done + 1);
    };
    useEffect(() => {
        if (shut || !step || step.pick || (!step.run && !step.done) || (step.run && !tried)) return;
        // Not between one letter and the next.
        const t = setTimeout(() => holds(step, laid) && go.current(), step.done ? 180 : 0);
        return () => clearTimeout(t);
    }, [shut, step, tried, laid]);
    const tall = useRef(0);
    useLayoutEffect(() => {
        const el = room.current;
        if (!el) return;
        el.style.minHeight = held === undefined ? '' : `${tall.current}px`;
        tall.current = el.offsetHeight;
    });

    const list = useFlip<HTMLOListElement>();
    const last = wrong[wrong.length - 1];
    return (
        <section ref={root} className="lab-guide" aria-label="引导" data-shut={shut || undefined}>
            <header>
                <button
                    type="button"
                    className="guide-fold"
                    aria-expanded={!shut}
                    onClick={() => {
                        play('page');
                        foldGuide(!shut);
                    }}
                >
                    引导
                    <small>{shut ? '' : `${Math.min((held ?? done) + 1, steps.length)} / ${steps.length}`}</small>
                    <ChevronRight size={14} strokeWidth={2.25} />
                </button>
                {!shut && (held !== undefined || (step?.help && !helped)) && (
                    <button
                        type="button"
                        className="guide-turn"
                        onClick={() => {
                            play('page');
                            setAsked(undefined);
                            if (held === undefined) setHelped(true);
                            else onNext();
                        }}
                    >
                        {held === undefined ? '提示' : done === steps.length ? '回顾' : '下一步'}
                    </button>
                )}
            </header>
            {!shut && (
                <div ref={room} className="guide-room">
                    <ol ref={list}>
                        {steps.map((s, i) => {
                            const at = held ?? done;
                            if (i > at || (i < at - 1 && at < steps.length)) return null;
                            const found = i < done;
                            return (
                                <li key={i} data-flip={i} data-done={found || undefined}>
                                    <span className="lab-box">
                                        <Tick on={found} size={14} strokeWidth={2.5} tone="current" />
                                    </span>
                                    {found ? (
                                        <p key="note" className="m-appear">
                                            <Rich text={s.note} />
                                        </p>
                                    ) : (
                                        <div key="step" className="m-appear">
                                            <Terms.Provider value={terms}>
                                                <p>
                                                    <Rich text={s.say} />
                                                </p>
                                            </Terms.Provider>
                                            {s.pick && (
                                                <div className="guide-picks">
                                                    {s.pick.map(([option, why]) => (
                                                        <button
                                                            key={option}
                                                            type="button"
                                                            data-wrong={wrong.includes(option) || undefined}
                                                            data-last={last === option || undefined}
                                                            onClick={() => {
                                                                if (why === undefined) {
                                                                    onNext(done + 1);
                                                                    return go.current();
                                                                }
                                                                play('wrong');
                                                                setAsked(undefined);
                                                                setWrong(old => [...old.filter(o => o !== option), option]);
                                                            }}
                                                        >
                                                            <Rich text={option} />
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                            <p className="guide-more" data-tone={last && !asked ? 'bad' : undefined} aria-live="polite">
                                                <Rich text={meanings(s).find(([name]) => name === asked)?.[1] ?? (last ? s.pick?.find(([o]) => o === last)?.[1] : helped ? s.help : undefined) ?? ''} />
                                            </p>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                    <Room steps={steps} />
                </div>
            )}
        </section>
    );
}

/** The words a step explains, each with what's said of it. */
const meanings = (s: GuideStep) => termsIn(s.say).map(([name, says]) => [name, `**${name}** ${says}`] as const);

/** Every step in the same place, unseen: where the lab is wide, the panel is as tall as the tallest of them. */
const Room = memo(({ steps }: { steps: readonly GuideStep[] }) => {
    const note = (s: GuideStep, i: number) => (
        <li key={i}>
            <span className="lab-box" />
            <p>
                <Rich text={s.note} />
            </p>
        </li>
    );
    return (
        <>
            {steps.map((s, i) => (
                <ol key={i} aria-hidden="true">
                    {i > 0 && note(steps[i - 1], i - 1)}
                    <li>
                        <span className="lab-box" />
                        <div>
                            <p>
                                <Rich text={s.say} />
                            </p>
                            {s.pick && (
                                <div className="guide-picks">
                                    {s.pick.map(([option]) => (
                                        <span key={option}>
                                            <Rich text={option} />
                                        </span>
                                    ))}
                                </div>
                            )}
                            <div className="guide-says">
                                {[...(s.pick ?? []).map(p => p[1]), s.help, ...meanings(s).map(m => m[1])].map(
                                    (text, j) =>
                                        text && (
                                            <p key={j} className="guide-more">
                                                <Rich text={text} />
                                            </p>
                                        ),
                                )}
                            </div>
                        </div>
                    </li>
                </ol>
            ))}
        </>
    );
});

/** A program in the middle of being written may be anything at all. */
function holds(step: GuideStep, laid: Readonly<Record<string, string>>) {
    try {
        return step.done ? !!step.done(laid) : true;
    } catch {
        return false;
    }
}
