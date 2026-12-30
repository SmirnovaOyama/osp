import type { Block, ChapterData } from './types.ts';

/* The terms a chapter's lessons explain, for its cards. */

export interface Term {
    name: string;
    says: string;
    /** Where it comes up: its lesson, from 1, and the part. */
    lesson: number;
    part: string;
}

const wordsIn = (b: Block): string[] => (typeof b === 'string' ? [b] : 'points' in b ? b.points : 'key' in b ? [b.key] : []);

export function termsOf({ lessons }: ChapterData): Term[] {
    const out = new Map<string, Term>();
    lessons.forEach((l, i) =>
        l.parts.forEach(p =>
            p.body.flatMap(wordsIn).forEach(text => {
                for (const [, name, says] of text.matchAll(/\[\[([^|\]]+)\|((?:[^\]]|\](?!\]))+)\]\]/g)) if (!out.has(name)) out.set(name, { name, says, lesson: i + 1, part: p.id });
            }),
        ),
    );
    return [...out.values()];
}
