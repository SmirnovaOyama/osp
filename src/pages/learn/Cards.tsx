import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '../../components/Link';
import PageHeader, { PAGE_COLUMN } from '../../components/PageHeader';
import PixelCat from '../../components/PixelCat';
import { Rich } from '../../components/Rich';
import { useContent } from '../../learn/index';
import { inkOf, outline } from '../../learn/outline';
import { knowTerm, useProgress } from '../../learn/progress';
import { termsOf, type Term } from '../../learn/terms';
import { backOr, go } from '../../lib/router';
import { useTitle } from '../../lib/title';
import { Waiting, chapterName, muted } from './shared';

/* A chapter's terms, a card each: its name on one side, what it means on the
   other. One not known goes to the back of the pile and comes round again. */

export function CardsPage({ id }: { id: number }) {
    const content = useContent(id);
    const terms = useMemo(() => (content ? termsOf(content) : []), [content]);
    const gone = !outline(id) || (content && !terms.length);
    useTitle('术语卡');
    useEffect(() => {
        if (gone) go({ page: 'learn' }, { replace: true });
    }, [gone]);
    if (!terms.length) return <Waiting title="术语卡" up={{ page: 'learn-chapter', id }} />;
    return <View id={id} terms={terms} />;
}

function View({ id, terms }: { id: number; terms: Term[] }) {
    const known = useProgress().terms;
    const isKnown = (t: Term) => !!known[`${id}.${t.name}`];
    // The pile as it was when it was picked up: what's known already isn't in it.
    const [pile, setPile] = useState<Term[]>(() => terms.filter(t => !isKnown(t)));
    const [open, setOpen] = useState(false);
    const [turns, setTurns] = useState(0);
    const t = pile[0];
    const count = terms.filter(isKnown).length;

    const put = (knows: boolean) => {
        if (!t) return;
        knowTerm(`${id}.${t.name}`, knows);
        setPile(([first, ...rest]) => (knows ? rest : [...rest, first]));
        setOpen(false);
        setTurns(n => n + 1);
    };
    const keys = useRef({ put, flip: () => setOpen(o => !o) });
    keys.current = { put, flip: () => setOpen(o => !o) };
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
            if (e.key === ' ' || e.key === 'Enter') {
                if ((e.target as HTMLElement).closest('a, button:not(.flash)')) return;
                keys.current.flip();
            } else if (e.key === 'ArrowRight') keys.current.put(true);
            else if (e.key === 'ArrowLeft') keys.current.put(false);
            else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, []);

    return (
        <>
            <PageHeader
                title="术语卡"
                onBack={() => backOr({ page: 'learn-chapter', id })}
                subtitle={
                    <Link to={{ page: 'learn-chapter', id }} className="font-medium no-underline" style={{ color: inkOf(id) }}>
                        {chapterName(id)}
                    </Link>
                }
                actions={
                    <span className={`me-2 text-sm tabular-nums ${muted}`}>
                        已记住 {count} / {terms.length}
                    </span>
                }
            />
            <div className={`${PAGE_COLUMN} pt-3 pb-8`}>
                {t ? (
                    <>
                        <button key={`${turns}${t.name}`} type="button" className={`flash ${turns ? 'view-enter-forward' : ''}`} data-open={open} aria-expanded={open} aria-label={open ? `${t.name}：${t.says}` : t.name} onClick={() => setOpen(o => !o)}>
                            <span className="flash-front font-display text-[1.625rem] leading-9 font-semibold tracking-[-0.02em]" aria-hidden="true">
                                {t.name}
                            </span>
                            <span className="flash-back text-start text-sm" aria-hidden="true">
                                <span className="mx-auto max-w-[26rem]">
                                    <Rich text={t.says} />
                                </span>
                            </span>
                        </button>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            <button type="button" className="btn-secondary !h-11" onClick={() => put(false)}>
                                尚不熟悉
                            </button>
                            <button type="button" className={`${open ? 'btn-primary' : 'btn-secondary'} !h-11`} onClick={() => put(true)}>
                                已经记住
                            </button>
                        </div>
                        <p className="mt-5 text-center text-xs">
                            <Link to={{ page: 'lesson', id, lesson: t.lesson, part: t.part }} className={`no-underline ${muted}`}>
                                {id}.{t.lesson} {outline(id)!.lessons[t.lesson - 1]}
                            </Link>
                        </p>
                    </>
                ) : (
                    <div className="flex flex-col items-center pt-16 text-center">
                        <PixelCat pose="donut" size={112} state="napping" />
                        <p className="mt-5 text-sm font-semibold">读者已经记住全部 {terms.length} 个术语</p>
                        <button
                            type="button"
                            className="btn-primary mt-6"
                            onClick={() => {
                                setPile(terms);
                                setTurns(0);
                            }}
                        >
                            重新复习
                        </button>
                    </div>
                )}
            </div>
        </>
    );
}
