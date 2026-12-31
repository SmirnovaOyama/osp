import type { Block as Figure } from '../data/types.ts';

/* What a chapter of the learning module is made of. Everything here is plain
   data, so scripts/learn.ts can read it without a browser; what a lab draws
   is in chN/labs/<its id>.tsx, and a lesson only names it.

   Text may hold `code`, **bold**, a formula in LaTeX
   ($…$, or $$…$$ on a line of its own) and, in a paragraph, [[a term|what
   it means]] (components/Rich.tsx draws them). */

/** Pick one, or every one that holds. */
export interface Choice {
    ask: string;
    options: string[];
    /** Which are right, counted from 0. More than one: all of them are wanted. */
    answer: number | number[];
    why: Block[] | string;
    /** The options are in an order of their own (numbers, sizes): never shuffled. */
    keep?: true;
}

/** Does it hold? */
export interface Judge {
    ask: string;
    holds: boolean;
    why: Block[] | string;
}

/** A number, or a few that belong together, each marked by itself. */
export interface Count {
    ask: string;
    fields: { name: string; answer: number; unit?: string; /** How far off still counts. */ near?: number }[];
    why: Block[] | string;
}

/** Each thing goes in one of the bins. */
export interface Sort {
    ask: string;
    bins: string[];
    items: [thing: string, bin: number, why?: string][];
}

/** The steps, in their right order: shown shuffled. */
export interface Order {
    ask: string;
    steps: string[];
    why?: string;
}

/** Things that belong together, joined by a line. */
export interface Match {
    ask: string;
    pairs: [left: string, right: string][];
    why?: string;
}

/** Code with places left out: {{P(mutex)}} is one. {{a|b}} takes either. */
export interface Cloze {
    ask: string;
    code: string;
    /** Wrong pieces laid out among the right ones. */
    also?: string[];
    why?: Block[] | string;
}

/** Something to think over before reading what there is to say. */
export interface Think {
    ask: string;
    say: Block[] | string;
}

/** Boxes, and what goes between them, a step at a time. */
export interface Flow {
    name: string;
    /** Height of the drawing in px, on a phone as on a desk. */
    h: number;
    nodes: FlowNode[];
    edges?: [string, string][];
    /** The lines run one way, from the first named to the second. */
    arrows?: true;
    /** Bands behind the boxes: a name, and from where to where in px. */
    bands?: { name: string; from: number; to: number }[];
    steps: FlowStep[];
}
export interface FlowNode {
    id: string;
    /** The middle of the box: across in %, down in px. */
    x: number;
    y: number;
    name: string;
    sub?: string;
    /** Its width in px. */
    w?: number;
}
export interface FlowStep {
    /** From one box to another, carrying a word. */
    go?: [from: string, to: string];
    carry?: string;
    say: string;
    /** Boxes at work in this step (the one arrived at, if left out). */
    on?: string[];
    /** New words under a box's name, from this step on. */
    set?: Record<string, string>;
}

/** Boxes and arrows standing still: who goes before whom, a tree, who waits for what. */
export interface Drawing {
    /** Its height in px. */
    h: number;
    /** A box's middle: across in %, down in px. Named by its id unless it has a name. */
    nodes: { id: string; x: number; y: number; name?: string; sub?: string; w?: number; round?: true }[];
    edges: [from: string, to: string, name?: string][];
    /** Lines without arrowheads: a tree. */
    plain?: true;
    caption?: string;
}

export type Block =
    | Figure
    | { graph: Drawing }
    /** A small heading inside a part. */
    | { h: string }
    /** Short points one under another. */
    | { points: string[] }
    /** What to take away. */
    | { key: string }
    /** A lab, by its id in the chapter's labs.ts. */
    | { lab: string }
    | { flow: Flow }
    | { pick: Choice }
    | { judge: Judge }
    | { count: Count }
    | { sort: Sort }
    | { order: Order }
    | { match: Match }
    | { cloze: Cloze }
    | { think: Think };

/** One thing learnt: a few words, something to do, a question. */
export interface Part {
    /** For its address, unique in its lesson: letters, digits, hyphens. */
    id: string;
    title: string;
    body: Block[];
}

export interface Lesson {
    title: string;
    /** What's in it, for its row. */
    about: string;
    parts: Part[];
    /** The numbers of the choice questions that go with it (src/data). */
    related?: number[];
}

/** What an exercise wants, in the order it wants it. */
export type Ask =
    /** Said in one's own words, then held against the points a full answer has. */
    | { points: string[] }
    | { count: Count }
    | { pick: Choice }
    | { judge: Judge }
    | { sort: Sort }
    | { order: Order }
    | { match: Match }
    | { cloze: Cloze };

export interface Exercise {
    kind: '简答' | '计算' | '应用' | '选择' | '判断' | '填空';
    /** Set in a postgraduate entrance exam. */
    exam?: true;
    /** What it examines, in a few words. */
    topic: string;
    stem: Block[];
    ask: Ask[];
    /** The answer in full. */
    why: Block[];
    /** Where it's taught: a lesson, and a part of it. */
    at: [lesson: number, part?: string];
}

/** The quick round: a card at a time, put where it belongs, against the clock. */
export interface Rush {
    ask: string;
    bins: string[];
    items: [thing: string, bin: number, why: string][];
}

/** What a lab is called and what there is to do in it. */
export interface LabInfo {
    /** For its address: letters, digits, hyphens. */
    id: string;
    name: string;
    /** What it shows, in a few words, for its card. */
    about: string;
    /** The lesson it belongs to, counted from 1. */
    lesson: number;
    /** Tasks, each ticked off as it's done (kit: useGoal). */
    goals?: string[];
}

/** How a level of a lab is solved, for whoever asks to see it: labs/<id>.key.ts has one for each. */
export interface Key {
    /** What a reader would have put together, under the names the lab keeps it by (useDraft). */
    lay?: Record<string, string>;
    /** Why it has to be so. */
    why: string[];
}

/** One step of the way to a level's solution, for whoever doesn't see where to begin: labs/<id>.guide.ts has a few of
 *  them for each level. It's a question (`pick`), an attempt to be made (`run`), or something to be put together (`done`);
 *  the last one is the level itself, and has none of these. The level stays as hard as it is: a step says what to look at,
 *  and never what the answer is. */
export interface GuideStep {
    /** What there is to see, to think over or to bring about, in a sentence or two. */
    say: string;
    /** The answers to choose from. The right one stands alone; each of the others comes with what would be the matter with it. */
    pick?: readonly (readonly [option: string, why?: string])[];
    /** Done once an attempt has been seen to its end. */
    run?: true;
    /** Done once this holds for what the reader has put together, under the names the lab keeps it by (useDraft).
     *  What hasn't been touched yet isn't there. */
    done?: (laid: Readonly<Record<string, string>>) => boolean;
    /** What one could have put together by then: for the checks. */
    such?: Readonly<Record<string, string>>;
    /** What has been found out by it, in a line: all of them together are the way there. */
    note: string;
    /** A plainer word for whoever is stuck, which still leaves the deed to be done. */
    help?: string;
}

export interface ChapterData {
    lessons: Lesson[];
    labs: LabInfo[];
    exercises: Exercise[];
    rush: Rush;
}
