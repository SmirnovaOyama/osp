import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from '../../components/icons';
import { Odometer } from '../../components/Odometer';
import { Rich } from '../../components/Rich';
import { play } from '../../lib/sound';

/* Going through something a step at a time, by hand or by itself. */

/** Calls `tick` every `ms` while `on`, and not while the page is out of sight. */
export function useTicker(on: boolean, ms: number, tick: () => void) {
    const now = useRef(tick);
    now.current = tick;
    useEffect(() => {
        if (!on) return;
        const t = setInterval(() => !document.hidden && now.current(), ms);
        return () => clearInterval(t);
    }, [on, ms]);
}

export interface Steps {
    /** Which step it's at, from 0. */
    at: number;
    total: number;
    playing: boolean;
    /** At the last one. */
    ended: boolean;
    next: () => void;
    prev: () => void;
    set: (i: number) => void;
    /** Goes by itself, or holds; from the end it begins again. */
    toggle: () => void;
    reset: () => void;
}

/** `total` steps, the first being how things stand before anything happens.
 *  Give `run` whatever the steps were worked out from: when it changes, they
 *  begin again. */
export function useSteps(total: number, { ms = 1100, run }: { ms?: number; run?: unknown } = {}): Steps {
    const [at, setAt] = useState(0);
    const [playing, setPlaying] = useState(false);
    const was = useRef(run);
    const last = Math.max(0, total - 1);
    let here = Math.min(at, last);
    if (was.current !== run) {
        was.current = run;
        here = 0;
        if (at) setAt(0);
        if (playing) setPlaying(false);
    }
    useTicker(playing, ms, () => {
        if (here < last) {
            play('tick');
            setAt(here + 1);
        }
        if (here + 1 >= last) setPlaying(false);
    });
    const set = useCallback((i: number) => setAt(Math.max(0, i)), []);
    return {
        at: here,
        total,
        playing,
        ended: here >= last,
        next: () => {
            setPlaying(false);
            play('tick');
            setAt(Math.min(last, here + 1));
        },
        prev: () => {
            setPlaying(false);
            play('tick');
            setAt(Math.max(0, here - 1));
        },
        set: i => {
            setPlaying(false);
            set(Math.min(last, i));
        },
        toggle: () => {
            if (!playing && here >= last) setAt(0);
            setPlaying(!playing);
        },
        reset: () => {
            setPlaying(false);
            setAt(0);
        },
    };
}

/** Back, go, on, and which step it is; more buttons can go after it. */
export function StepBar({ s, children }: { s: Steps; children?: ReactNode }) {
    return (
        <div className="step-bar" role="group" aria-label="步骤">
            <button type="button" className="lab-key" aria-label="上一步" title="上一步" disabled={s.at === 0} onClick={s.prev}>
                <ArrowLeft size={18} />
            </button>
            <button type="button" className="lab-key" aria-label={s.playing ? '暂停' : '播放'} title={s.playing ? '暂停' : '播放'} onClick={s.toggle}>
                {s.playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button type="button" className="lab-key" aria-label="下一步" title="下一步" disabled={s.ended} onClick={s.next}>
                <ArrowRight size={18} />
            </button>
            <span className="step-count">
                <Odometer value={s.at + 1} decimals={0} places={String(s.at + 1).length} />
                <span>{` / ${s.total}`}</span>
            </span>
            {children && <span className="step-more">{children}</span>}
        </div>
    );
}

/** What's happening at this step. All the sentences are laid in the one place
 *  and only the current one is seen, so the page doesn't move between them. */
export function Say({ all, at }: { all: readonly ReactNode[]; at: number }) {
    return (
        <div className="lab-say" aria-live="polite">
            {all.map((text, i) => (
                <p key={i} aria-hidden={i !== at || undefined} data-on={i === at || undefined}>
                    {typeof text === 'string' ? <Rich text={text} /> : text}
                </p>
            ))}
        </div>
    );
}
