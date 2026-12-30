import type { Letter } from '../data/types';

export type State = 'right' | 'wrong' | 'picked' | undefined;
const SAYS = { right: '回答正确', wrong: '回答错误', picked: '已经作答' };

export const stateOf = (pick: Letter | undefined, answer: Letter, show = true): State =>
    !pick ? undefined : !show ? 'picked' : pick === answer ? 'right' : 'wrong';

/** The answer sheet: a button a question, in the order they're gone through,
 *  by its number, or in an exam by its place in the exam. */
export function Sheet({ ids, current, exam, state, onGo }: { ids: number[]; current?: number; exam?: boolean; state: (n: number) => State; onGo: (n: number) => void }) {
    return (
        <div className="sheet">
            {ids.map((n, i) => {
                const s = state(n);
                const no = exam ? i + 1 : n;
                return (
                    <button
                        key={n}
                        type="button"
                        className="sheet-cell"
                        data-q={n}
                        data-state={s}
                        aria-current={n === current ? 'step' : undefined}
                        aria-label={`第 ${no} 题${s ? `，${SAYS[s]}` : ''}`}
                        onClick={() => onGo(n)}
                    >
                        {no}
                    </button>
                );
            })}
        </div>
    );
}
