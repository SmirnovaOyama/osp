/* What a pen does to a multiple-choice paper: a loop round the letter that's
   right (or, in an exam, chosen), and a stroke through the one that wasn't.
   Drawn by hand: a little off round, and past its own start where it closes. */

const LOOP = 'M20.8 4.9 C 13.4 2.3, 4.7 7, 4.3 15.6 C 4 23.8, 10.2 28.5, 16.8 28.1 C 24 27.6, 28.5 21.9, 27.9 14.9 C 27.3 8.4, 21.6 3.9, 13.6 5';
const STROKE = 'M7.4 24.8 C 12.6 19.9, 19.2 13.2, 25 6.6';

/** `turn` starts each letter's loop somewhere else, as a hand would. */
export function PenMark({ loop, draw, turn = 0 }: { loop: boolean; draw: boolean; turn?: number }) {
    return (
        <svg viewBox="0 0 32 32" aria-hidden="true" className={`pen-mark ${draw ? 'ink-draw' : ''}`} data-loop={loop || undefined} style={loop ? { rotate: `${turn}deg` } : undefined}>
            <path d={loop ? LOOP : STROKE} pathLength={1} />
        </svg>
    );
}
