import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from '../../components/icons';
import { play } from '../../lib/sound';
import { reducedMotion } from '../../lib/spring';
import { useTicker } from './steps';

/* A run that has been worked out to its end before anything is shown of it,
   and is then played, one frame after another. Whoever can't wait goes to the
   end; whoever wants to know where it went wrong goes back from there. */

export interface Reel {
    /** The frame that's shown; none before the first run. */
    at?: number;
    last: number;
    /** It's playing by itself. */
    running: boolean;
    /** It has been seen to its end, and what came of it can be said, also when one goes back in it. */
    over: boolean;
    start: () => void;
    skip: () => void;
    by: (n: number) => void;
    clear: () => void;
}

/** `last` is the number of the last frame; `ms` how long a frame stands, `heard` what's to be heard as it comes. */
export function useReel(last: number, ms: number | ((at: number) => number), heard?: (at: number) => void): Reel {
    const [at, setAt] = useState<number>();
    const [running, setRunning] = useState(false);
    const [over, setOver] = useState(false);
    const go = (n: number) => {
        setAt(n);
        if (n >= last) {
            setOver(true);
            setRunning(false);
        }
    };
    useTicker(running, typeof ms === 'number' ? ms : ms(at ?? 0), () => {
        heard?.(at! + 1);
        go(at! + 1);
    });
    return {
        at: at === undefined ? undefined : Math.min(at, last),
        last,
        running,
        over,
        start: () => {
            play('switch');
            setOver(false);
            setRunning(true);
            go(reducedMotion() ? last : 0);
        },
        skip: () => go(last),
        by: n => {
            if (at === undefined) return;
            play('tick');
            setRunning(false);
            go(Math.max(0, Math.min(last, at + n)));
        },
        clear: () => {
            setAt(undefined);
            setRunning(false);
            setOver(false);
        },
    };
}

/** The button that runs it, and the two that go through it a frame at a time. */
export function RunRow({ reel, children, disabled }: { reel: Reel; children: ReactNode; disabled?: boolean }) {
    return (
        <>
            <button type="button" className="btn-primary btn-sm run" disabled={disabled} onClick={reel.running ? reel.skip : reel.start}>
                <span aria-hidden={reel.running || undefined}>{children}</span>
                <span aria-hidden={!reel.running || undefined}>跳到结尾</span>
            </button>
            <button type="button" className="lab-icon" aria-label="上一步" title="上一步" disabled={!reel.at} onClick={() => reel.by(-1)}>
                <ArrowLeft size={18} />
            </button>
            <button type="button" className="lab-icon" aria-label="下一步" title="下一步" disabled={reel.at === undefined || reel.at >= reel.last} onClick={() => reel.by(1)}>
                <ArrowRight size={18} />
            </button>
        </>
    );
}
