/**
 * The app's icons, drawn by hand on a 24px grid in the same hand as the
 * doodles: one ink, round caps and joins, strokes a little off true, and
 * outlines that run a touch past where they began instead of closing on a
 * point. No jitter, so nothing reads as shaky, and every enclosed space stays
 * at least 3px across so it still reads open at a 1.75 stroke.
 *
 * A stroke is a path string, or an object for the special cases: `dot` (a
 * point inked with a heavier pen), `fill` (a shape filled with the ink),
 * `tint` (a shape washed with the ink, faintly, to give a drawing depth) and
 * `thin` (a lighter line: an edge seen through glass, a glint).
 */
export type Stroke = string | { d: string; dot?: true; fill?: true; tint?: true; thin?: true };

const circle = 'M12.1 3.7c-4.6-.1-8.5 3.7-8.4 8.4.1 4.5 3.8 8.3 8.4 8.2 4.5-.1 8.2-3.8 8.1-8.3-.1-4.5-3.7-8.3-8.3-8.3';
// A heart, the saved tab's doodle drawn on this grid: what you keep.
const heart = 'M12 19.93C7.68 16.76 3.65 13.74 3.79 9.42C3.94 6.25 6.53 4.38 8.98 4.67C10.56 4.81 11.57 5.96 12 7.26C12.58 5.82 13.73 4.67 15.46 4.67C18.05 4.67 20.35 6.68 20.06 9.85C19.78 13.88 16.03 16.91 11.71 20.22';

export const GLYPHS = {
    // The General settings group: four tiles, one washed, for the settings
    // gathered under it.
    general: [
        { d: 'M14.90 4.25h3.60q1.3 .02 1.32 1.3v3.60q-.02 1.3-1.32 1.3h-3.60q-1.3-.02-1.3-1.3v-3.55q.03-1.27 1.35-1.3', tint: true },
        'M5.50 4.20h3.60q1.3 .02 1.32 1.3v3.60q-.02 1.3-1.32 1.3h-3.60q-1.3-.02-1.3-1.3v-3.55q.03-1.27 1.35-1.3',
        'M14.90 4.25h3.60q1.3 .02 1.32 1.3v3.60q-.02 1.3-1.32 1.3h-3.60q-1.3-.02-1.3-1.3v-3.55q.03-1.27 1.35-1.3',
        'M5.55 13.60h3.60q1.3 .02 1.32 1.3v3.60q-.02 1.3-1.32 1.3h-3.60q-1.3-.02-1.3-1.3v-3.55q.03-1.27 1.35-1.3',
        'M14.90 13.60h3.60q1.3 .02 1.32 1.3v3.60q-.02 1.3-1.32 1.3h-3.60q-1.3-.02-1.3-1.3v-3.55q.03-1.27 1.35-1.3',
    ],
    close: ['M6.4 6.3c3.8 3.7 7.5 7.6 11.3 11.5', 'M17.6 6.5c-3.8 3.7-7.5 7.5-11.2 11.3'],
    // Two straight legs at a right angle. Starts at the left tip, so it is
    // written short leg first (.tick-draw).
    check: ['M5 12.5 9.5 17 19 7.5'],
    // Round again, clockwise, the arrowhead at the top right.
    retry: [
        'M18.8 9.4c-1-2.9-3.8-4.9-7-4.8-4 .1-7.2 3.4-7 7.4.1 4 3.4 7.1 7.4 7 2.7-.1 5-1.6 6.2-3.9',
        'M19.2 4.9c0 1.6-.1 3.2-.3 4.8-1.6.1-3.2.1-4.7-.1',
    ],
    // Start, and hold: a run that goes by itself.
    play: ['M8.4 5.5c3.5 2 6.9 4.2 10.2 6.5-3.3 2.3-6.7 4.5-10.2 6.5-.2-4.3-.2-8.7 0-13.4'],
    pause: ['M9.1 5.6c-.15 4.3-.15 8.5.05 12.8', 'M15 5.6c.15 4.3.15 8.5-.05 12.8'],
    plus: ['M12.15 5.1c.05 2.35-.1 9.4-.2 13.85', 'M5.2 12.25c2.5-.15 9.6-.25 13.6-.05'],
    minus: ['M5.2 12.15c2.5-.12 9.6-.2 13.6-.02'],
    'arrow-right': ['M4.8 12.1c4.6-.1 9.3-.05 13.9.05', 'M13.4 6.5c1.8 1.9 3.6 3.7 5.4 5.6-1.8 1.9-3.6 3.7-5.5 5.5'],
    'arrow-left': ['M19.2 12.1c-4.6-.1-9.3-.05-13.9.05', 'M10.6 6.5c-1.8 1.9-3.6 3.7-5.4 5.6 1.8 1.9 3.6 3.7 5.5 5.5'],
    'chevron-right': ['M9.5 5.9c2 2 4.1 4 6 6.1-1.9 2.1-4 4.1-6 6.1'],
    search: [
        'M10.7 4.6c-3.3-.1-6 2.6-5.9 5.9.1 3.2 2.8 5.7 6 5.6 3.1-.1 5.6-2.7 5.5-5.8-.1-3.1-2.6-5.6-5.6-5.7z',
        'M15.2 15.3c1.4 1.3 2.8 2.7 4.1 4.1',
    ],
    heart: [heart],
    info: [circle, 'M12.05 11.2c.05 1.8.05 3.55-.05 5.3', { d: 'M12 7.9h.05', dot: true }],
    database: [
        'M12 3.9c-4.1 0-7.4 1.2-7.4 2.7s3.3 2.7 7.4 2.7 7.4-1.2 7.4-2.7-3.2-2.7-7.6-2.7',
        'M4.6 6.6c-.1 3.6-.1 7.2 0 10.8.1 1.5 3.4 2.7 7.4 2.7s7.3-1.2 7.4-2.7c.1-3.6.1-7.2 0-10.8',
        'M4.6 12c.1 1.5 3.4 2.7 7.4 2.7s7.3-1.2 7.4-2.7',
    ],
} satisfies Record<string, Stroke[]>;

export type GlyphName = keyof typeof GLYPHS;
