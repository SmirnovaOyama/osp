import React from 'react';

const WASH = 'fill-[var(--illustration-wash)]';
const SHADE = 'fill-[var(--illustration-shade)]';

/** One pen stroke. */
const Line: React.FC<{ d: string; w?: number }> = ({ d, w }) => <path d={d} strokeWidth={w} />;

/** The small drawings, all in one hand: one line colour, a flat wash, paths a
 *  little off true, outlines that overshoot where they close. */
export type DoodleName = 'notebook' | 'book' | 'flask' | 'pencil' | 'heart' | 'gear' | 'lens' | 'report';

const DRAWINGS: Partial<Record<DoodleName, React.ReactNode>> = {
    // Search: a magnifying glass, its lens washed with a glint across it and
    // the handle a shaded grip running off to the lower right.
    lens: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M17.2 8 C 22.4 7.8, 26.2 11.8, 26 17 C 25.9 22.2, 22 26.1, 16.9 26 C 11.8 25.9, 8 22, 8.1 16.9 C 8.2 11.9, 12.2 8.1, 17.2 8 Z"
            />
            <path
                className={SHADE}
                stroke="none"
                d="M23.6 25.4 C 25.8 27.6, 28 29.8, 30.2 32 C 31.2 33, 32.8 32.8, 33.4 31.8 C 34 30.8, 33.8 29.8, 33 29 C 30.8 26.8, 28.6 24.6, 26.4 22.6 Z"
            />
            <Line d="M17.2 8 C 22.4 7.8, 26.2 11.8, 26 17 C 25.9 22.2, 22 26.1, 16.9 26 C 11.8 25.9, 8 22, 8.1 16.9 C 8.2 11.9, 12.2 8.1, 17.8 8.1" />
            <Line d="M12.3 15.6 C 12.6 13.4, 14.1 11.7, 16.3 11.2" w={1.6} />
            <Line d="M23.4 25.6 C 25.6 27.8, 27.9 30, 30.2 32.1 C 31.3 33.1, 32.9 32.9, 33.5 31.8 C 34 30.8, 33.7 29.7, 32.9 28.9 C 30.7 26.8, 28.6 24.6, 26.4 22.5" />
        </>
    ),
    // Mix: a conical flask, its liquid washed in, the surface drawn across
    // and bubbles rising through it.
    flask: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M10.6 26 C 15.4 25.2, 24.6 26.8, 29.4 25.8 C 30.8 28.2, 31.9 30.2, 32.4 31.6 C 32.8 33, 31.8 33.8, 30.4 33.8 C 23.4 34, 16.6 34, 9.6 33.8 C 8.2 33.8, 7.2 32.8, 7.8 31.6 C 8.6 29.8, 9.6 27.8, 10.6 26 Z"
            />
            <Line d="M16.6 7.6 C 16.8 11, 16.7 14.4, 16.5 17.4 C 13.8 22.2, 10.6 27.2, 7.8 31.6 C 7.2 32.8, 8.2 33.8, 9.6 33.8 C 16.6 34, 23.4 34, 30.4 33.8 C 31.8 33.8, 32.8 33, 32.4 31.6 C 29.6 27, 26.4 22.2, 23.6 17.4 C 23.4 14.4, 23.3 11, 23.5 7.2" />
            <Line d="M14.4 7.7 C 18 7.2, 21.8 7.5, 25.6 7.3" />
            <Line d="M10.6 26 C 15.4 25.2, 24.6 26.8, 29.4 25.8" w={1.6} />
            <Line d="M17.4 30.6 C 17.4 29.8, 18.1 29.2, 18.9 29.3 C 19.6 29.4, 20.1 30.1, 19.9 30.8 C 19.7 31.5, 18.9 31.8, 18.2 31.5" w={1.4} />
            <Line d="M23.6 29.4 C 23.7 28.9, 24.2 28.6, 24.7 28.8 C 25.2 29, 25.3 29.6, 25 30" w={1.3} />
            <Line d="M20.6 21.6 C 20.7 21, 21.3 20.7, 21.8 20.9 C 22.3 21.1, 22.4 21.7, 22.1 22.1" w={1.3} />
        </>
    ),
    // A heart, the left lobe a little rounder than the right.
    heart: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M20 31 C 14 26.6, 8.4 22.4, 8.6 16.4 C 8.8 12, 12.4 9.4, 15.8 9.8 C 18 10, 19.4 11.6, 20 13.4 C 20.8 11.4, 22.4 9.8, 24.8 9.8 C 28.4 9.8, 31.6 12.6, 31.2 17 C 30.8 22.6, 25.6 26.8, 20 31 Z"
            />
            <Line d="M20 31 C 14 26.6, 8.4 22.4, 8.6 16.4 C 8.8 12, 12.4 9.4, 15.8 9.8 C 18 10, 19.4 11.6, 20 13.4 C 20.8 11.4, 22.4 9.8, 24.8 9.8 C 28.4 9.8, 31.6 12.6, 31.2 17 C 30.8 22.6, 25.6 26.8, 19.6 31.4" />
        </>
    ),
    // A book lying open: words on the left page, a curve on the right one.
    book: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M20 12.4 C 16.2 9.6, 11.2 8.8, 6.4 9.5 C 6.2 16.4, 6.6 23.2, 6.3 30 C 11.2 29.3, 16.2 30.1, 20 32.7 C 20.2 26, 19.8 19.2, 20 12.4 Z"
            />
            <path
                className={SHADE}
                stroke="none"
                d="M20 12.4 C 23.8 9.6, 28.8 8.8, 33.6 9.5 C 33.8 16.4, 33.4 23.2, 33.7 30 C 28.8 29.3, 23.8 30.1, 20 32.7 C 19.8 26, 20.2 19.2, 20 12.4 Z"
            />
            <Line d="M20 12.4 C 16.2 9.6, 11.2 8.8, 6.4 9.5 C 6.2 16.4, 6.6 23.2, 6.3 30 C 11.2 29.3, 16.2 30.1, 20 32.7 C 23.8 30.1, 28.8 29.3, 33.7 30 C 33.4 23.2, 33.8 16.4, 33.6 9.5 C 28.8 8.8, 23.8 9.6, 19.4 12.9" />
            {/* The spine */}
            <Line d="M20 12.6 C 19.8 19.2, 20.2 26, 20 32.4" w={1.5} />
            <Line d="M9.8 14.8 C 12.2 14.6, 14.4 15.1, 16.5 16.1" w={1.5} />
            <Line d="M9.8 19.6 C 12.2 19.4, 14.4 19.9, 16.5 20.9" w={1.5} />
            <Line d="M9.8 24.4 C 11.4 24.2, 12.9 24.5, 14.3 25.1" w={1.5} />
            <Line d="M23.6 24.6 C 24.9 19.8, 26 15.4, 27.6 15.2 C 29 15.2, 29.4 20.4, 30.6 22.6" w={1.7} />
        </>
    ),
    // A notebook page, the first line ticked off.
    notebook: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M11.6 7.8 C 17 7.4, 23.4 8, 29 7.6 C 30.6 7.6, 31.4 8.6, 31.4 10.2 C 31 17, 31.6 25, 31.2 30.6 C 31.2 32, 30.2 32.8, 28.8 32.6 C 23 32.9, 17 32.4, 11.4 32.8 C 9.8 32.8, 9 31.8, 9 30.4 C 9.4 23.6, 8.8 16.6, 9.2 10.2 C 9.1 8.6, 10 7.7, 11.6 7.8 Z"
            />
            <Line d="M11.6 7.8 C 17 7.4, 23.4 8, 29 7.6 C 30.6 7.6, 31.4 8.6, 31.4 10.2 C 31 17, 31.6 25, 31.2 30.6 C 31.2 32, 30.2 32.8, 28.8 32.6 C 23 32.9, 17 32.4, 11.4 32.8 C 9.8 32.8, 9 31.8, 9 30.4 C 9.4 23.6, 8.8 16.6, 9.2 10.2 C 9.1 8.6, 10 7.7, 12.2 7.7" />
            {/* The tick */}
            <Line d="M13.4 14.6 C 14.2 15.3, 14.9 16.1, 15.6 17 C 16.8 15.3, 18 13.8, 19.6 12.4" w={1.8} />
            {/* Lines, the last one shorter */}
            <Line d="M22 15.2 C 23.8 15, 25.8 15.3, 27.6 15.1" w={1.5} />
            <Line d="M13.4 21.4 C 18 21.1, 23 21.5, 27.6 21.2" w={1.5} />
            <Line d="M13.4 26.8 C 16.8 26.6, 20.4 26.9, 23.4 26.7" w={1.5} />
        </>
    ),
    // Settings: a gear with eight teeth, a little uneven, its hub hollow.
    gear: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M20.0 9.9 L 21.4 7.1 L 24.1 7.4 L 24.1 10.9 Q 26.3 10.9, 27.2 12.8 L 30.2 11.8 L 31.6 14.1 L 29.5 16.4 Q 30.9 18.0, 30.0 20.0 L 33.1 21.4 L 32.3 24.0 L 29.1 24.1 Q 29.1 26.3, 27.2 27.2 L 28.4 30.4 L 25.9 31.6 L 23.6 29.4 Q 22.0 30.9, 20.0 30.3 L 18.5 33.3 L 15.9 32.6 L 15.8 29.2 Q 13.7 29.1, 12.6 27.4 L 9.9 28.1 L 8.1 26.1 L 10.6 23.6 Q 9.1 22.0, 10.0 20.0 L 7.1 18.6 L 7.5 16.0 L 10.6 15.7 Q 10.9 13.7, 12.9 12.9 L 11.7 9.7 L 14.0 8.2 L 16.4 10.5 Q 18.0 9.1, 20.0 9.9 Z"
            />
            <Line d="M20.0 9.9 L 21.4 7.1 L 24.1 7.4 L 24.1 10.9 Q 26.3 10.9, 27.2 12.8 L 30.2 11.8 L 31.6 14.1 L 29.5 16.4 Q 30.9 18.0, 30.0 20.0 L 33.1 21.4 L 32.3 24.0 L 29.1 24.1 Q 29.1 26.3, 27.2 27.2 L 28.4 30.4 L 25.9 31.6 L 23.6 29.4 Q 22.0 30.9, 20.0 30.3 L 18.5 33.3 L 15.9 32.6 L 15.8 29.2 Q 13.7 29.1, 12.6 27.4 L 9.9 28.1 L 8.1 26.1 L 10.6 23.6 Q 9.1 22.0, 10.0 20.0 L 7.1 18.6 L 7.5 16.0 L 10.6 15.7 Q 10.9 13.7, 12.9 12.9 L 11.7 9.7 L 14.0 8.2 L 16.4 10.5 Q 18.0 9.1, 20.0 9.9 L 20.5 8.9" />
            <path
                className={SHADE}
                d="M20 15.6 C 22.5 15.5, 24.5 17.5, 24.4 20 C 24.4 22.5, 22.4 24.5, 19.9 24.4 C 17.4 24.4, 15.5 22.4, 15.6 19.9 C 15.6 17.4, 17.6 15.5, 20.4 15.7"
            />
        </>
    ),
    // A lab report: a sheet with a little curve on it and the lines under it.
    report: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M11.6 7.8 C 17 7.4, 23.4 8, 29 7.6 C 30.6 7.6, 31.4 8.6, 31.4 10.2 C 31 17, 31.6 25, 31.2 30.6 C 31.2 32, 30.2 32.8, 28.8 32.6 C 23 32.9, 17 32.4, 11.4 32.8 C 9.8 32.8, 9 31.8, 9 30.4 C 9.4 23.6, 8.8 16.6, 9.2 10.2 C 9.1 8.6, 10 7.7, 11.6 7.8 Z"
            />
            <Line d="M11.6 7.8 C 17 7.4, 23.4 8, 29 7.6 C 30.6 7.6, 31.4 8.6, 31.4 10.2 C 31 17, 31.6 25, 31.2 30.6 C 31.2 32, 30.2 32.8, 28.8 32.6 C 23 32.9, 17 32.4, 11.4 32.8 C 9.8 32.8, 9 31.8, 9 30.4 C 9.4 23.6, 8.8 16.6, 9.2 10.2 C 9.1 8.6, 10 7.7, 12.2 7.7" />
            {/* A curve */}
            <Line
                d="M13 20.4 C 14.6 15.6, 16 12.4, 18 12.6 C 20 12.8, 21 17, 23.2 18.6 C 24.6 19.6, 26.4 20, 27.8 20.2"
                w={1.6}
            />
            <Line d="M13.4 25.2 C 18 24.9, 23 25.3, 27.6 25" w={1.4} />
            <Line d="M13.4 29 C 16.4 28.8, 19.4 29.1, 22.2 28.9" w={1.4} />
        </>
    ),
    // A pencil on the slant, point down to the left, with a line it has just
    // struck through: what a report got wrong.
    pencil: (
        <>
            <path
                className={WASH}
                stroke="none"
                d="M27.4 7.6 C 29.4 8.8, 31.4 10.6, 32.6 12.6 C 27.8 17.6, 21.4 23.8, 16 29 C 14 28.2, 11.8 26, 11 24 C 16.4 18.6, 22.4 12.6, 27.4 7.6 Z"
            />
            <Line d="M27.4 7.6 C 29.4 8.8, 31.4 10.6, 32.6 12.6 C 27.8 17.6, 21.4 23.8, 16 29 C 14 28.2, 11.8 26, 11 24 C 16.4 18.6, 22.4 12.6, 27.8 7.2" />
            <Line d="M11 24 C 10 26.6, 9.2 29, 8.4 31.4 C 10.8 30.6, 13.4 29.8, 16 29" />
            <Line d="M24.4 10.6 C 26.4 11.8, 28.2 13.6, 29.4 15.6" w={1.5} />
            <Line d="M9.8 29.6 L 8.8 30.9" w={2.4} />
            <Line d="M6.6 35 C 14 34.6, 22 35.2, 33.4 34.6" w={1.5} />
        </>
    ),
};

/** Each page's own drawing, for the sidebar. A page
 *  without one (Admin) keeps its line icon. */
export const NAV_DOODLES: Record<string, DoodleName> = {
    search: 'lens',
    journal: 'notebook',
    learn: 'book',
    browse: 'notebook',
    mix: 'flask',
    saved: 'heart',
    settings: 'gear',
};

interface DoodleProps {
    name: DoodleName;
    /** Rendered width and height in rem, so it scales with the type beside it. */
    size?: number;
    /** Grey: a row whose turn has not come, or that can't be chosen. */
    asleep?: boolean;
    className?: string;
}

const Doodle: React.FC<DoodleProps> = ({ name, size = 2.25, asleep = false, className = '' }) => (
    <svg
        viewBox="0 0 40 40"
        aria-hidden="true"
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ width: `${size}rem`, height: `${size}rem` }}
        className={`shrink-0 text-[var(--illustration-line)] ${asleep ? 'dd-asleep' : ''} ${className}`}
    >
        {DRAWINGS[name]}
    </svg>
);

export default Doodle;
