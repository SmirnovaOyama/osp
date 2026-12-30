import { useMemo, useState } from 'react';
import { CountBox } from '../blocks/Checks';
import { Why } from '../blocks/play';
import type { Mark } from '../progress';
import type { Block, Count } from '../types';
import { useBest, useGoal } from './Lab';
import { rand, type Rand } from './rand';

/* One problem after another, each with other numbers, worked out by the same
   code that marks it. How many right in a row is what counts. */

export interface Problem {
    /** What's given: words, a table. */
    given?: Block[];
    ask: string;
    fields: Count['fields'];
    why: Block[];
}

let salt = 0;

/** `goal`, the lab's task that's done once `want` are right in a row. */
export function Drill({ make, want = 3, goal = 0 }: { make: (r: Rand) => Problem; want?: number; goal?: number }) {
    const [seed, setSeed] = useState(() => (Date.now() + ++salt * 7919) >>> 0);
    const [mark, setMark] = useState<Mark>();
    const [row, setRow] = useState(0);
    const [best, record] = useBest('high');
    const p = useMemo(() => make(rand(seed)), [make, seed]);
    useGoal(goal, row >= want);
    return (
        <div className="drill">
            {p.given && <Why why={p.given} />}
            <CountBox
                key={seed}
                id={String(seed)}
                q={{ ask: p.ask, fields: p.fields, why: p.why }}
                mark={mark}
                onDone={m => {
                    setMark(m);
                    const n = m.ok ? row + 1 : 0;
                    setRow(n);
                    if (n) record(n);
                }}
            />
            <div className="drill-foot">
                <span>
                    连续正确 {row} 题
                    {best !== undefined && `，最多 ${best} 题`}
                </span>
                <button
                    type="button"
                    className={mark ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                    onClick={() => {
                        setSeed(s => s + 1);
                        setMark(undefined);
                        if (!mark) setRow(0);
                    }}
                >
                    换一题
                </button>
            </div>
        </div>
    );
}
