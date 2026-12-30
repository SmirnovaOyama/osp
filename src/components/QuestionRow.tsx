import { chapterOf } from '../data';
import type { Question } from '../data/types';
import type { Answer } from '../lib/store';
import { line } from '../lib/words';
import { rowBleed } from './SettingsListItem';

/** The ink a chapter's name is written in: its colour on the chart. */
export const inkOfChapter = (id: number) => `var(--curve-${id}-ink)`;
export const colorOfChapter = (id: number) => `var(--curve-${id})`;

/** A question in a list: its number, its first words, what it examines, and how it stands. */
export function QuestionRow({ q, no = q.n, last, withChapter, onOpen }: { q: Question; /** Its place in an exam, in place of its number. */ no?: number; last?: Answer; withChapter?: boolean; onOpen: () => void }) {
    const c = chapterOf(q.n);
    return (
        <button type="button" onClick={onOpen} style={{ '--divider-inset': '2.75rem' } as React.CSSProperties} className={`w-full min-h-14 flex items-start gap-3 py-3.5 text-start ${rowBleed}`}>
            <span className="w-8 shrink-0 text-sm tabular-nums text-[var(--text-muted)]">{no}</span>
            <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm text-[var(--text)]">{line(q)}</span>
                <span className="mt-0.5 block truncate text-xs text-[var(--text-muted)]">
                    {withChapter && (
                        <span className="me-2 font-medium" style={{ color: inkOfChapter(c.id) }}>
                            {c.name}
                        </span>
                    )}
                    {q.topic}
                </span>
            </span>
            {last && <span className={`shrink-0 text-sm font-medium ${last.ok ? 'tone-positive' : 'tone-danger'}`}>{last.ok ? '正确' : '错误'}</span>}
        </button>
    );
}
