import type { CSSProperties } from 'react';
import { Link } from '../../components/Link';
import PageHeader, { PAGE_COLUMN } from '../../components/PageHeader';
import Tick from '../../components/Tick';
import { useAllContent } from '../../learn/index';
import { OUTLINE, colorOf, outline } from '../../learn/outline';
import { useProgress } from '../../learn/progress';
import type { LabInfo } from '../../learn/types';
import { backOr, type Route } from '../../lib/router';

/* What the learning pages share. */

export const muted = 'text-[var(--text-muted)]';

/** The lesson to go on with: the one read last, or the first after it that isn't done. */
export function useNextLesson(): { id: number; n: number; name: string } | undefined {
    const { last, done } = useProgress();
    const content = useAllContent();
    const all = OUTLINE.flatMap(c => c.lessons.map((name, i) => ({ id: c.id, n: i + 1, name }))).filter(l => content.get(l.id)?.lessons[l.n - 1]);
    const at = Math.max(0, all.findIndex(l => `${l.id}.${l.n}` === last));
    return [...all.slice(at), ...all.slice(0, at)].find(l => !done[`${l.id}.${l.n}`]);
}

/** A lab's card: what it's called, what it shows, how many of its tasks are done. */
export function LabCard({ chapter, info }: { chapter: number; info: LabInfo }) {
    const done = useProgress().solved[`${chapter}.${info.id}`]?.goals.length ?? 0;
    const of = info.goals?.length ?? 0;
    return (
        <Link to={{ page: 'lab', id: chapter, lab: info.id }} className="flex min-w-0 flex-col rounded-[14px] bg-[var(--surface-muted)] p-3.5 no-underline" style={{ '--c': colorOf(chapter) } as CSSProperties}>
            <span className="text-sm font-medium text-[var(--text)]">{info.name}</span>
            <span className={`mt-0.5 mb-2 text-xs ${muted}`}>{info.about}</span>
            {of > 0 && (
                <span className={`mt-auto flex h-5 items-center gap-1 text-xs tabular-nums ${muted}`}>
                    {done === of ? <Tick on size={16} /> : `${done} / ${of}`}
                </span>
            )}
        </Link>
    );
}

export const cardGrid = 'grid grid-cols-2 gap-2 @min-[40rem]:grid-cols-3';

/** While a chapter is on its way, and for one that isn't there. */
export function Waiting({ title, up }: { title: string; up: Route }) {
    return (
        <>
            <PageHeader title={title} onBack={() => backOr(up)} />
            <div className={PAGE_COLUMN} aria-busy="true" />
        </>
    );
}

export const chapterName = (id: number) => outline(id)?.name ?? '';
