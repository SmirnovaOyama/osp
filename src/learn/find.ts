import type { Block as Figure } from '../data/types';
import type { Route } from '../lib/router';
import { blockWords, plain } from '../lib/words';
import type { ChapterContent } from './index';
import { termsOf } from './terms';
import type { Ask, Block } from './types';

/* What there is to find in the lessons, the labs and the exercises. */

export interface Found {
    kind: 'lesson' | 'lab' | 'exercise' | 'term';
    key: string;
    chapter: number;
    to: Route;
    name: string;
    /** Under its name: where it is, or what it says. */
    about: string;
}
interface Entry extends Found {
    head: string;
    text: string;
}

/** The words of anything that asks for something. */
function asked(a: Ask | Block): string {
    if (typeof a === 'string') return plain(a);
    if ('pick' in a) return [a.pick.ask, ...a.pick.options].map(plain).join(' ');
    if ('judge' in a) return plain(a.judge.ask);
    if ('count' in a) return plain(a.count.ask);
    if ('sort' in a) return [a.sort.ask, ...a.sort.bins, ...a.sort.items.map(i => i[0])].map(plain).join(' ');
    if ('order' in a) return [a.order.ask, ...a.order.steps].map(plain).join(' ');
    if ('match' in a) return [a.match.ask, ...a.match.pairs.flat()].map(plain).join(' ');
    if ('cloze' in a) return `${plain(a.cloze.ask)} ${a.cloze.code}`;
    return '';
}
function words(b: Block): string {
    if (typeof b === 'string') return plain(b);
    if ('h' in b) return plain(b.h);
    if ('points' in b) return b.points.map(plain).join(' ');
    if ('key' in b) return plain(b.key);
    if ('flow' in b) return [b.flow.name, ...b.flow.nodes.map(n => n.name), ...b.flow.steps.map(s => s.say)].map(plain).join(' ');
    if ('think' in b) return `${plain(b.think.ask)} ${typeof b.think.say === 'string' ? plain(b.think.say) : b.think.say.map(words).join(' ')}`;
    if ('lab' in b) return '';
    if ('graph' in b) return b.graph.nodes.map(n => plain(n.name ?? n.id)).join(' ');
    return asked(b) || blockWords(b as Figure);
}

const made = new Map<number, Entry[]>();
function entries(id: number, c: ChapterContent): Entry[] {
    const had = made.get(id);
    if (had) return had;
    const out: Entry[] = [];
    const add = (e: Omit<Entry, 'chapter' | 'head' | 'text'>, text: string) => out.push({ ...e, chapter: id, head: e.name.toLowerCase(), text: `${e.name} ${text}`.toLowerCase() });
    c.lessons.forEach((l, i) =>
        l.parts.forEach(p =>
            add({ kind: 'lesson', key: `${id}.${i + 1}.${p.id}`, to: { page: 'lesson', id, lesson: i + 1, part: p.id }, name: p.title, about: `${id}.${i + 1} ${l.title}` }, `${l.title} ${p.body.map(words).join(' ')}`),
        ),
    );
    for (const l of c.labs) add({ kind: 'lab', key: `${id}.${l.id}`, to: { page: 'lab', id, lab: l.id }, name: l.name, about: l.about }, [l.about, ...(l.goals ?? [])].join(' '));
    for (const t of termsOf(c)) add({ kind: 'term', key: `${id}.${t.name}`, to: { page: 'lesson', id, lesson: t.lesson, part: t.part }, name: t.name, about: plain(t.says) }, '');
    c.exercises.forEach((x, i) => {
        const stem = x.stem.map(words).filter(Boolean).join(' ');
        add({ kind: 'exercise', key: `${id}.${i + 1}`, to: { page: 'exercise', id, n: i + 1 }, name: stem.slice(0, 120) || x.topic, about: `${x.kind} · ${x.topic}` }, `${x.topic} ${stem} ${x.ask.map(asked).join(' ')}`);
    });
    made.set(id, out);
    return out;
}

/** Everything holding all of the words: the ones named after them first. */
export function find(all: Map<number, ChapterContent>, words: string[]): Record<Found['kind'], Found[]> {
    const out: Record<Found['kind'], Found[]> = { lesson: [], lab: [], term: [], exercise: [] };
    if (!words.length) return out;
    const hits: { e: Entry; rank: number }[] = [];
    for (const [id, c] of [...all].sort((a, b) => a[0] - b[0]))
        for (const e of entries(id, c)) {
            // A term answers to its own name only.
            const named = words.every(w => e.head.includes(w));
            if (named || (e.kind !== 'term' && words.every(w => e.text.includes(w)))) hits.push({ e, rank: named ? 0 : 1 });
        }
    hits.sort((a, b) => a.rank - b.rank);
    for (const { e } of hits) out[e.kind].push(e);
    return out;
}
