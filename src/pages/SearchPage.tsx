import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CHAPTERS, QUESTIONS } from '../data';
import { ChevronRight } from '../components/icons';
import { Link } from '../components/Link';
import PageHeader, { PAGE_COLUMN } from '../components/PageHeader';
import PixelCat from '../components/PixelCat';
import { QuestionRow, inkOfChapter } from '../components/QuestionRow';
import { SearchField } from '../components/SearchField';
import { rowBleed, settingsSection } from '../components/SettingsListItem';
import { find, type Found } from '../learn/find';
import { useAllContent } from '../learn/index';
import { inkOf, outline } from '../learn/outline';
import { go } from '../lib/router';
import { useAnswers } from '../lib/store';
import { useTitle } from '../lib/title';
import { wordsOf } from '../lib/words';

const muted = 'text-[var(--text-muted)]';
/** How many of a kind are shown before “全部” is pressed. */
const FEW = 5;
/** What was typed, kept while the site is open: back from a question, it's there still. */
let typed = '';

export function SearchPage() {
    const [q, setQ] = useState(typed);
    typed = q;
    const input = useRef<HTMLInputElement>(null);
    const { last } = useAnswers();
    const content = useAllContent();
    useTitle('搜索');

    const hits = useMemo(() => {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        if (!words.length) return [];
        const n = Number(q.trim());
        return QUESTIONS.map(x => {
            const w = wordsOf(x);
            if (n && x.n === n) return { x, rank: 0 };
            if (words.every(k => x.topic.toLowerCase().includes(k))) return { x, rank: 1 };
            if (words.every(k => w.stem.includes(k))) return { x, rank: 2 };
            return { x, rank: words.every(k => w.stem.includes(k) || w.rest.includes(k)) ? 3 : 9 };
        })
            .filter(h => h.rank < 9)
            .sort((a, b) => a.rank - b.rank || a.x.n - b.x.n)
            .map(h => h.x);
    }, [q]);
    // A number is a question's.
    const learn = useMemo(() => find(content, /^\s*\d+\s*$/.test(q) ? [] : q.toLowerCase().split(/\s+/).filter(Boolean)), [content, content.size, q]);
    const topics = useMemo(
        () => CHAPTERS.map(c => ({ c, topics: [...new Set(c.questions.map(x => x.topic))] })),
        [],
    );
    const open = (n: number) => go({ page: 'question', n, within: 'chapter' });
    const any = hits.length + learn.lesson.length + learn.lab.length + learn.term.length + learn.exercise.length > 0;

    return (
        <>
            <PageHeader
                title="搜索"
                subtitle={`${QUESTIONS.length} 道题`}
                actions={
                    <span className="flex items-end gap-1 pe-2" aria-hidden="true">
                        <PixelCat pose="donut" size={32} />
                        <PixelCat pose="loaf" size={32} />
                    </span>
                }
            />
            <div className={`${PAGE_COLUMN} pt-1 pb-8`}>
                <SearchField
                    ref={input}
                    value={q}
                    onChange={setQ}
                    label="搜索"
                    placeholder="题号、考点、术语或题目中的词语"
                    onKeyDown={e => {
                        if (e.key === 'Enter' && hits[0]) open(hits[0].n);
                    }}
                    autoFocus={!('ontouchstart' in window)}
                />
                {q.trim() ? (
                    any ? (
                        <div key={q.trim()} className="mt-5 space-y-7">
                            <Group name="术语" all={learn.term} row={x => <FoundRow key={x.key} x={x} />} />
                            <Group name="课文" all={learn.lesson} row={x => <FoundRow key={x.key} x={x} />} />
                            <Group name="实验" all={learn.lab} row={x => <FoundRow key={x.key} x={x} />} />
                            <Group name="选择题" all={hits} row={x => <QuestionRow key={x.n} q={x} last={last.get(x.n)} withChapter onOpen={() => open(x.n)} />} />
                            <Group name="课后习题" all={learn.exercise} row={x => <FoundRow key={x.key} x={x} />} />
                        </div>
                    ) : (
                        <div className="mt-8 text-sm">
                            <p className="font-semibold">题库中没有与「{q.trim()}」相符的内容</p>
                            <p className={`mt-1 ${muted}`}>读者可以改用其他关键词，例如「死锁」「LRU」「inode」。</p>
                        </div>
                    )
                ) : (
                    <div className="mt-7 space-y-7">
                        {topics.map(({ c, topics }) => (
                            <section key={c.id}>
                                <Link to={{ page: 'chapter', id: c.id }} className={`mb-1.5 flex min-h-10 items-center justify-between gap-4 no-underline ${rowBleed}`}>
                                    <h2 className="group-heading" style={{ color: inkOfChapter(c.id) }}>
                                        {c.name}
                                    </h2>
                                    <span className={`flex items-center gap-1 text-xs tabular-nums ${muted}`}>
                                        {c.questions.length} 题
                                        <ChevronRight size={16} className="opacity-70" />
                                    </span>
                                </Link>
                                <div className="flex flex-wrap gap-2">
                                    {topics.map(t => (
                                        <Link key={t} to={{ page: 'topic', topic: t }} className="chip chip-static">
                                            {t}
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}

/** One kind of thing found: the first few, and the rest when they're asked for. */
function Group<T>({ name, all, row }: { name: string; all: readonly T[]; row: (x: T) => ReactNode }) {
    const [whole, setWhole] = useState(false);
    if (!all.length) return null;
    return (
        <section>
            <h2 className="group-heading mb-1 flex justify-between">
                {name}
                <span className="font-normal tabular-nums">{all.length}</span>
            </h2>
            <div className={settingsSection}>{(whole ? all : all.slice(0, FEW)).map(row)}</div>
            {!whole && all.length > FEW && (
                <button type="button" className="btn-secondary btn-sm mt-3" onClick={() => setWhole(true)}>
                    全部 {all.length} 条
                </button>
            )}
        </section>
    );
}

const FoundRow = ({ x }: { x: Found }) => (
    <Link to={x.to} className={`flex min-h-14 flex-col justify-center py-3.5 no-underline ${rowBleed}`} style={{ '--divider-inset': '0rem' } as CSSProperties}>
        <span className="line-clamp-2 text-sm text-[var(--text)]">{x.name}</span>
        <span className={`mt-0.5 truncate text-xs ${muted}`}>
            <span className="me-2 font-medium" style={{ color: inkOf(x.chapter) }}>
                {outline(x.chapter)?.name}
            </span>
            {x.about}
        </span>
    </Link>
);
