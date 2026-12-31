import { createContext, useContext, useState } from 'react';
import { Rich, Terms } from '../../components/Rich';
import { useKept } from '../../lib/spring';
import type { ChapterContent } from '../index';
import { LabFrame } from '../kit/Lab';
import { markCheck, redoCheck, useProgress } from '../progress';
import type { Block } from '../types';
import { CountBox, JudgeBox, PickBox, ThinkBox } from './Checks';
import { FlowBox } from './FlowBox';
import { ClozeBox, MatchBox, OrderBox, SortBox } from './Games';
import type { PlayProps } from './play';
import { Show } from './Show';

/* A lesson's words, figures, labs and questions, one under another. */

/** The chapter being read, for the labs its lessons name. */
export const Chapter = createContext<{ id: number; content: ChapterContent } | null>(null);

/** What's asked in it and marked, so a part knows when there's nothing left to answer. */
export const isAsked = (b: Block) => typeof b === 'object' && ('pick' in b || 'judge' in b || 'count' in b || 'sort' in b || 'order' in b || 'match' in b || 'cloze' in b);

export function Body({ blocks, id }: { blocks: Block[]; /** Its place: '3.2.part'. */ id: string }) {
    return (
        <div className="q-body learn-body">
            {blocks.map((b, i) => (
                <One key={i} block={b} id={`${id}.${i}`} />
            ))}
        </div>
    );
}

function One({ block: b, id }: { block: Block; id: string }) {
    const chapter = useContext(Chapter);
    const mark = useProgress().checks[id];
    if (typeof b === 'string') return <Para text={b} />;
    if ('h' in b) return <h3 className="learn-h">{b.h}</h3>;
    if ('points' in b)
        return (
            <ul className="points learn-points">
                {b.points.map((p, i) => (
                    <li key={i}>
                        <Para text={p} />
                    </li>
                ))}
            </ul>
        );
    if ('key' in b)
        return (
            <div className="q-tip">
                <Para text={b.key} />
            </div>
        );
    if ('lab' in b) {
        const info = chapter?.content.labs.find(l => l.id === b.lab);
        return info ? <LabFrame chapter={chapter!.id} info={info} View={chapter!.content.views[info.id]} keys={chapter!.content.keys[info.id]} guides={chapter!.content.guides[info.id]} /> : null;
    }
    if ('flow' in b) return <FlowBox flow={b.flow} />;
    const play: PlayProps = { id, mark, onDone: m => markCheck(id, m), onAgain: () => redoCheck(id) };
    if ('pick' in b) return <PickBox q={b.pick} {...play} />;
    if ('judge' in b) return <JudgeBox q={b.judge} {...play} />;
    if ('count' in b) return <CountBox q={b.count} {...play} />;
    if ('sort' in b) return <SortBox q={b.sort} {...play} />;
    if ('order' in b) return <OrderBox q={b.order} {...play} />;
    if ('match' in b) return <MatchBox q={b.match} {...play} />;
    if ('cloze' in b) return <ClozeBox q={b.cloze} {...play} />;
    if ('think' in b) return <ThinkBox q={b.think} {...play} />;
    return <Show block={b} />;
}

/** A paragraph. A term pressed in it says what it means right under it. */
export function Para({ text }: { text: string }) {
    const [term, setTerm] = useState<{ name: string; says: string } | null>(null);
    const [open, setOpen] = useState(false);
    const kept = useKept(open);
    if (!text.includes('[['))
        return (
            <p>
                <Rich text={text} />
            </p>
        );
    const press = (name: string, says: string) => {
        setOpen(!(open && term?.name === name));
        setTerm({ name, says });
    };
    return (
        <div>
            <Terms.Provider value={{ open: open ? (term?.name ?? null) : null, press }}>
                <p>
                    <Rich text={text} />
                </p>
            </Terms.Provider>
            <div className="disclosure" data-open={open}>
                <div className="term-fold" aria-live="polite">
                    {kept && term && (
                        <p className="term-says">
                            <strong>{term.name}</strong>
                            <Rich text={term.says} />
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
