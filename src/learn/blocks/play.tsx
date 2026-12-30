import type { ReactNode } from 'react';
import { Retry } from '../../components/icons';
import { Rich } from '../../components/Rich';
import type { Mark } from '../progress';
import type { Block } from '../types';
import { Show } from './Show';

/* What every question and game in a lesson has in common: a frame, what's
   asked, and under it how it went and why. */

export interface PlayProps {
    /** Shuffles it, the same way each time. */
    id: string;
    /** How it was answered, if it has been. Without `v` it's being done over;
     *  with SHOWN there, its answer was looked at instead. */
    mark?: Mark;
    onDone: (m: Mark) => void;
    onAgain?: () => void;
}

/** The answer of something that hasn't been done, laid open. */
export const SHOWN: Mark = { ok: false, v: [-1] };

export const Ask = ({ children }: { children: string }) => (
    <p className="play-ask">
        <Rich text={children} />
    </p>
);

/** Reasons are words and figures; a string is one paragraph. */
export function Why({ why }: { why?: Block[] | string }) {
    if (!why || (Array.isArray(why) && !why.length)) return null;
    return (
        <div className="q-body">
            {typeof why === 'string' ? <Show block={why} /> : why.map((b, i) => <Show key={i} block={b} />)}
        </div>
    );
}

export function Verdict({ ok, says, why, fresh, onAgain, children }: { ok: boolean; says?: string; why?: Block[] | string; /** Just now: it comes up. */ fresh?: boolean; onAgain?: () => void; children?: ReactNode }) {
    return (
        <div className={`play-verdict ${fresh ? 'm-appear' : ''}`} aria-live="polite">
            <div className="play-line">
                <p className={ok ? 'tone-positive' : says === '答案' ? undefined : 'tone-danger'}>{says ?? (ok ? '回答正确' : '回答错误')}</p>
                {onAgain && (
                    <button type="button" className="lab-icon tap-target" aria-label="重做" title="重做" onClick={onAgain}>
                        <Retry size={18} />
                    </button>
                )}
            </div>
            <Why why={why} />
            {children}
        </div>
    );
}
