import type { Block, ChapterData } from './types.ts';

/* The terms a text explains, `[[name|what it means]]`, and those of a chapter's lessons, for its cards. */

export interface Term {
    name: string;
    says: string;
    /** Where it comes up: its lesson, from 1, and the part. */
    lesson: number;
    part: string;
}

export const termsIn = (text: string) => [...text.matchAll(/\[\[([^|\]]+)\|((?:[^\]]|\](?!\]))+)\]\]/g)].map(m => [m[1], m[2]] as const);

const wordsIn = (b: Block): string[] => (typeof b === 'string' ? [b] : 'points' in b ? b.points : 'key' in b ? [b.key] : []);

export function termsOf({ lessons }: ChapterData): Term[] {
    const out = new Map<string, Term>();
    lessons.forEach((l, i) =>
        l.parts.forEach(p =>
            p.body.flatMap(wordsIn).forEach(text => {
                for (const [name, says] of termsIn(text)) if (!out.has(name)) out.set(name, { name, says, lesson: i + 1, part: p.id });
            }),
        ),
    );
    return [...out.values()];
}
