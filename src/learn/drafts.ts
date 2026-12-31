import { createContext, useCallback, useContext, useState } from 'react';
import { kept } from '../lib/kept';
import { LabName } from './kit/name';

/* The code a reader has written in a lab, kept in this browser as it is
   typed: a page that's left, or reloads, doesn't take it along. */

const MOST = 80;
const LONGEST = 3000;

const drafts = kept<Record<string, string>>('os-quiz.drafts.v1', {}, raw =>
    raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length <= LONGEST)) : {},
);

export const clearDrafts = () => drafts.set({});
/** Begun afresh: what was written in this lab goes. */
export const forget = (lab: string) => drafts.set(old => Object.fromEntries(Object.entries(old).filter(([k]) => !k.startsWith(`${lab}#`))));

/** An answer that has been laid out to be looked at. The reader's own work is out of sight meanwhile,
 *  and whatever is done to the answer is gone with it. */
export const Laid = createContext<Readonly<Record<string, string>> | null>(null);

/** What the answer says under a name, while it's looked at: for a lab that goes through it step by step. */
export const useLaid = (name: string): string | undefined => useContext(Laid)?.[name];

/** Like useState, for what a reader writes: `name` tells it from the lab's others. */
export function useDraft(name: string, first: string): [text: string, set: (text: string) => void] {
    const key = `${useContext(LabName)}#${name}`;
    const laid = useContext(Laid);
    const [text, setText] = useState(() => (laid ?? { [name]: drafts.get()[key] })[name] ?? first);
    const set = useCallback(
        (next: string) => {
            setText(next);
            if (laid) return;
            drafts.set(old => {
                const { [key]: _, ...rest } = old;
                void _;
                return next === first || next.length > LONGEST ? rest : Object.fromEntries([...Object.entries(rest), [key, next] as const].slice(-MOST));
            });
        },
        [key, first, laid],
    );
    return [text, set];
}
