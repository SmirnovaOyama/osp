import type { ReactNode } from 'react';
import { ink } from './figures';

/* The lines of a short program side by side, and the one that's being run. A
   mark between two of them says how it went when something came just there. */
export function Strip({ name, more, lines, at, k, marks }: { name: ReactNode; /** At the other end of its name: what it has printed, how far it is. */ more?: ReactNode; lines: readonly ReactNode[]; at?: number; k?: number; /** In front of each line: it held, or it didn't. */ marks?: readonly (boolean | undefined)[] }) {
    return (
        <div className="strip" data-k={k ? '' : undefined} style={ink(k)}>
            <p>
                <span>{name}</span>
                <span>{more}</span>
            </p>
            <div>
                {lines.map((l, i) => (
                    <span key={i} data-at={i === at || undefined}>
                        {l}
                        {marks?.[i] !== undefined && <i data-tone={marks[i] ? 'good' : 'bad'} />}
                    </span>
                ))}
            </div>
        </div>
    );
}
