import { useEffect, useRef, useState, type ReactNode } from 'react';
import { play } from '../../lib/sound';
import { reducedMotion } from '../../lib/spring';
import { Note, useGoal, useLab } from './Lab';

/* A lab that's a riddle in several levels, one for each of its goals. The
   goals over it are what a level is chosen by (Lab.tsx); under it stand its
   buttons, what came of the last attempt, and a hint for whoever asks. */

export function Foot({ children, won, says, tried = says !== undefined, turn, tone, hints = [], lines = 3 }: { children?: ReactNode; /** The level is solved, by what's in the lab now. */ won: boolean; says?: string; /** An attempt has been seen to its end; so it has when there's something to say of it, unless the lab talks at other times too. */ tried?: boolean; /** Another one with every attempt, where the same may be said twice in a row. */ turn?: unknown; tone?: 'good' | 'bad'; /** From the faintest to the plainest; the last one still leaves the answer to be found. */ hints?: readonly string[]; lines?: number }) {
    const { level, levels, go, shown, back, guide, tell } = useLab();
    const [told, setTold] = useState(0);
    const [open, setOpen] = useState(false);
    useGoal(level, won);
    useEffect(() => tell(tried), [tell, tried, turn]);
    // Something has come of an attempt: that's what is read now.
    useEffect(() => setOpen(false), [says, turn]);
    // On a phone it may stand under the edge of the screen. Whoever pressed a
    // button here gets to see it; whoever is busy further up isn't moved.
    const last = useRef<HTMLDivElement>(null);
    const pressed = useRef(false);
    const text = open ? hints[told] : says;
    useEffect(() => {
        if (text && pressed.current) last.current?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
        if (!text) pressed.current = false;
    }, [text]);
    const more = level + 1 < levels;
    const ask = () => {
        play('page');
        setTold(open ? (told + 1) % hints.length : told);
        setOpen(true);
    };
    return (
        <>
            <div className="foot" onClickCapture={() => (pressed.current = true)}>
                <div className="lab-row">{children}</div>
                {won && more ? (
                    <button type="button" className="btn-primary btn-sm" onClick={() => go(level + 1)}>
                        下一关
                    </button>
                ) : shown ? (
                    <button type="button" className="btn-ghost btn-sm" onClick={back}>
                        返回
                    </button>
                ) : guide && !won ? (
                    <button type="button" className="btn-ghost btn-sm" data-news={guide.news || undefined} onClick={guide.call}>
                        引导
                        <small>
                            {guide.at} / {guide.of}
                        </small>
                    </button>
                ) : (
                    hints.length > 0 &&
                    !guide &&
                    !won && (
                        <button type="button" className="btn-ghost btn-sm" aria-expanded={open} onClick={ask}>
                            提示
                            <small>{open ? `${told + 1} / ${hints.length}` : ''}</small>
                        </button>
                    )
                )}
            </div>
            <div ref={last}>
                <Note lines={lines} tone={open ? undefined : tone ?? (won ? 'good' : undefined)}>
                    {text}
                </Note>
            </div>
        </>
    );
}
