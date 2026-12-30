/* What a question is made of. Text may hold `code`, **bold** and
   formulas in LaTeX, $2^{10}$ in a line or $$…$$ on a line of its own
   (components/Rich.tsx draws it, lib/tex.ts says what a formula may hold). */

export type Letter = 'A' | 'B' | 'C' | 'D';

export interface TableBlock {
    head: string[];
    rows: (string | number)[][];
    caption?: string;
    /** Rows to pick out, counted from 0. */
    mark?: number[];
}

/** Who had a device when: one lane a device, one bar a turn. */
export interface GanttBlock {
    lanes: { name: string; bars: [start: number, end: number, who: string][] }[];
    end: number;
    unit: string;
    caption?: string;
}

/** Where a disk's head went, track by track. */
export interface DiskBlock {
    path: number[];
    max: number;
    /** Legs (by the stop they start from) where it flies back serving nothing. */
    jump?: number[];
    /** Stops that are only the disk's edge, with no request there. */
    edge?: number[];
    caption?: string;
}

/** Page frames after each reference; a reference that faults is marked. */
export interface FramesBlock {
    refs: (number | string)[];
    frames: (number | string)[][];
    fault: boolean[];
    /** References that also threw a page out. */
    swap?: boolean[];
    caption?: string;
}

/** An address cut into its fields. */
export interface BitsBlock {
    fields: { name: string; bits?: number; value?: string }[];
    caption?: string;
}

export type Block =
    | string
    | { list: [mark: string, text: string][] }
    | { code: string; title?: string }
    | { codes: { title: string; code: string }[] }
    | { table: TableBlock }
    | { gantt: GanttBlock }
    | { disk: DiskBlock }
    | { frames: FramesBlock }
    | { bits: BitsBlock };

export interface Question {
    /** Its number, 1 to 162. */
    n: number;
    /** What it examines, in a few words. */
    topic: string;
    stem: Block[];
    options: [string, string, string, string];
    answer: Letter;
    /** The reasoning, from the start to the answer. */
    why: Block[];
    /** For a question of statements I, II, III: whether each holds, and why. */
    parts?: [mark: string, holds: boolean, text: string][];
    /** Otherwise, what each option is, A to D. */
    each?: [string, string, string, string];
    /** What to take away. */
    tip: string;
}

export interface Chapter {
    id: number;
    name: string;
    /** What's in it, for its row. */
    about: string;
    questions: Question[];
}
