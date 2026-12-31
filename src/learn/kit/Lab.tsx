import { Component, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { Retry } from '../../components/icons';
import { Coded, Rich } from '../../components/Rich';
import Tick from '../../components/Tick';
import { play } from '../../lib/sound';
import { reducedMotion } from '../../lib/spring';
import { forget, Laid } from '../drafts';
import { reachGoal, recordBest, showKey, useProgress } from '../progress';
import { spoken, type Speech } from '../lang/phrases';
import type { Key, LabInfo } from '../types';
import { ink } from './figures';
import { LabName } from './name';
import { padMode, type PadMode } from './mode';

/* A lab: something to work, in a frame of its own, with its tasks under its
   name. The frame knows which lab it is, so what's inside only says which
   task has been done (useGoal) or what the score was (useBest).

   Whoever asks for the answer gets it laid out in the lab itself, where it
   can be run like anything else, with the reasons over it. Their own work is
   there again when they go back to it. */

interface LabApi {
    goals: readonly number[];
    reach: (i: number) => void;
    best?: number;
    record: (value: number, better: 'low' | 'high') => void;
    /** Which level is being played, counted from 0, and how many there are. */
    level: number;
    levels: number;
    go: (level: number) => void;
    /** Says that the tasks are levels, to be gone to by pressing them. */
    inLevels: () => void;
    /** What lies in it is the answer, and not the reader's own. */
    shown: boolean;
    /** To the reader's own. */
    back: () => void;
    /** Says that there's code in it, which can also be put together from pieces, and how those are called. */
    withCode: (words: Words) => () => void;
}
/** What the pieces of a pad say, and the names in it with a colour of their own. */
export interface Words {
    speech?: Speech;
    names?: Record<string, number>;
}
const Api = createContext<LabApi>({ goals: [], reach: () => undefined, record: () => undefined, level: 0, levels: 0, go: () => undefined, inLevels: () => undefined, shown: false, back: () => undefined, withCode: () => () => undefined });

/** Task `i` (counted from 0) is done as soon as `when` holds. */
export function useGoal(i: number, when: boolean) {
    const { reach } = useContext(Api);
    const go = useRef(reach);
    go.current = reach;
    useEffect(() => {
        if (when) go.current(i);
    }, [i, when]);
}

/** For a task done in passing: `reach(1)`, from a press or an effect. */
export const useLab = () => useContext(Api);

/** For a lab in levels, one for each of its goals: the goals over it are pressed to go to one. */
export function useLevel(): [level: number, go: (level: number) => void] {
    const { level, go, inLevels } = useContext(Api);
    useLayoutEffect(inLevels, [inLevels]);
    return [level, go];
}

/** For code: which of the two ways it's to be seen in, chosen over the lab. */
export function usePadMode(words: Words): PadMode {
    const { withCode } = useContext(Api);
    // By what's in it, since a lab may make it anew each time it's drawn.
    const same = JSON.stringify(words);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useLayoutEffect(() => withCode(words), [withCode, same]);
    return padMode.use();
}
/** What a bit of code is called in a picture of the lab's own, where the program is in pieces; nothing, where it's text. */
export function useSpoken(): ((code: string) => string) | undefined {
    const coded = useContext(Coded);
    return coded ? code => (coded(code, true) as string | undefined) ?? code : undefined;
}

/** The best score so far, and what records another. */
export function useBest(better: 'low' | 'high'): [best: number | undefined, record: (value: number) => void] {
    const { best, record } = useContext(Api);
    return [best, value => record(value, better)];
}

export function LabFrame({ chapter, info, View, keys }: { chapter: number; info: LabInfo; View?: ComponentType; /** How each level is solved. */ keys?: readonly Key[] }) {
    const key = `${chapter}.${info.id}`;
    const mine = useProgress().solved[key];
    const [run, setRun] = useState(0);
    const goals = mine?.goals;
    const seen = mine?.shown;
    const best = mine?.best;
    const levels = info.goals?.length ?? 0;
    const [levelled, setLevelled] = useState(false);
    // It opens at the first one that hasn't been solved, nor its answer read.
    const [level, setLevel] = useState(() => {
        const left = (info.goals ?? []).flatMap((_, i) => (goals?.includes(i) ? [] : [i]));
        return left.find(i => !seen?.includes(i)) ?? left[0] ?? 0;
    });
    const [pads, setPads] = useState<readonly Words[]>([]);
    const mode = padMode.use();
    /** What the lab tells of a program, it tells in the words the program is seen in. */
    const coded = useMemo(() => {
        if (mode !== 'pieces' || !pads.some(w => w.speech)) return null;
        return (code: string, plain?: boolean) => {
            for (const { speech, names } of pads) {
                const it = speech && spoken(code, speech);
                if (!it) continue;
                if (plain) return it.text.replace(/^「(.*)」$/, '$1');
                if (it.plain && !it.text.startsWith('「')) return it.text;
                const call = it.p?.k === 'do' ? (it.p.e.k === 'set' ? it.p.e.v : it.p.e) : undefined;
                const flow = !!it.p && it.p.k !== 'do' && it.p.k !== 'let';
                const k = call?.k === 'call' ? names?.[call.name] ?? 2 : undefined;
                return (
                    <span className="said" data-kind={flow ? 'flow' : undefined} data-k={k ? '' : undefined} style={ink(k)}>
                        {it.plain ? it.text : `「${it.text}」`}
                    </span>
                );
            }
            return undefined;
        };
    }, [mode, pads]);
    const [shown, setShown] = useState(false);
    const answer = keys?.[level];
    const laid = shown ? (answer?.lay ?? NONE) : null;
    const frame = useRef<HTMLElement>(null);
    const show = (on: boolean) => {
        play('page');
        setShown(on);
        if (on) showKey(key, level);
        // Asked for at the foot of the lab, it's to be read from its top.
        const top = frame.current?.getBoundingClientRect().top ?? 0;
        if (top < 0) frame.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
    };
    const api = useMemo<LabApi>(
        () => ({
            goals: goals ?? [],
            best,
            reach: i => {
                if (shown) return;
                play('done');
                reachGoal(key, i);
            },
            record: (v, better) => shown || recordBest(key, v, better),
            level,
            levels,
            go: i => {
                play('page');
                setShown(false);
                setLevel(i);
            },
            inLevels: () => setLevelled(true),
            shown,
            back: () => show(false),
            withCode: words => {
                setPads(all => [...all, words]);
                return () => setPads(all => all.filter(w => w !== words));
            },
        }),
        // What `show` holds is the level and the lab, and they're named here.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [key, goals, best, level, levels, shown],
    );
    return (
        <section ref={frame} className="lab" aria-label={info.name} data-lab={info.id}>
            <header className="lab-head">
                <h3>{info.name}</h3>
                {pads.length > 0 && (
                    <div className="lab-mode" role="tablist" aria-label="编写方式">
                        {MODES.map(([id, name]) => (
                            <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => padMode.set(id)}>
                                {name}
                            </button>
                        ))}
                    </div>
                )}
                {answer && (
                    <button type="button" className="lab-answer" aria-pressed={shown} onClick={() => show(!shown)}>
                        {shown ? '返回' : '答案'}
                    </button>
                )}
                <button type="button" className="lab-icon tap-target" aria-label="重新开始" title="重新开始" onClick={() => {
                        if (!shown) forget(key);
                        setRun(r => r + 1);
                    }}>
                    <Retry size={18} />
                </button>
            </header>
            {info.goals && (
                <ol className="lab-goals">
                    {info.goals.map((g, i) => {
                        const inside = (
                            <>
                                <span className="lab-box">
                                    <Tick on={!!goals?.includes(i)} size={14} strokeWidth={2.5} tone="current" />
                                </span>
                                <span>{g}</span>
                            </>
                        );
                        return (
                            <li key={g} data-done={goals?.includes(i) || undefined} data-seen={(!goals?.includes(i) && seen?.includes(i)) || undefined}>
                                {levelled ? (
                                    <button type="button" aria-current={i === level ? 'step' : undefined} onClick={() => i !== level && api.go(i)}>
                                        {inside}
                                    </button>
                                ) : (
                                    inside
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
            <Coded.Provider value={coded}>
                {shown && answer && (
                    <div className="lab-why m-appear" key={level}>
                        <p className="lab-label">解析</p>
                        {answer.why.map(w => (
                            <p key={w}>
                                <Rich text={w} />
                            </p>
                        ))}
                    </div>
                )}
                <LabName.Provider value={key}>
                    <Laid.Provider value={laid}>
                        <Api.Provider value={api}>
                            <Guard key={shown ? `${run} ${level}` : run} name={info.name}>
                                <div className="lab-body">{View && <View />}</div>
                            </Guard>
                        </Api.Provider>
                    </Laid.Provider>
                </LabName.Provider>
            </Coded.Provider>
        </section>
    );
}

const NONE = {};
const MODES: readonly [PadMode, string][] = [
    ['pieces', '积木'],
    ['text', '代码'],
];

/** One lab that fails takes nothing else on the page with it. */
class Guard extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError = () => ({ failed: true });
    componentDidCatch(e: unknown) {
        console.error(`实验「${this.props.name}」出错`, e);
    }
    render() {
        return this.state.failed ? <p className="lab-body text-sm text-[var(--text-muted)]">页面未能载入这个实验。</p> : this.props.children;
    }
}

/** Where a lab draws: as tall as `h` whatever is in it, so nothing under it moves. */
export const Stage = ({ h, children, className = '', style }: { h?: number; children: ReactNode; className?: string; style?: CSSProperties }) => (
    <div className={`lab-stage ${className}`} style={{ ...(h ? { height: h } : null), ...style }}>
        {children}
    </div>
);

/** Buttons and choices in a row, wrapping where there's no room. */
export const Row = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`lab-row ${className}`}>{children}</div>;

/** Sliders and steppers: one under another on a phone, two beside each other with room. */
export const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`lab-panel ${className}`}>{children}</div>;

/** What has just come of it, in a space kept for `lines` lines of words. */
export function Note({ children, lines = 2, tone }: { children?: ReactNode; lines?: number; tone?: 'good' | 'bad' }) {
    const said = useRef(children);
    useEffect(() => {
        if (said.current !== children && tone === 'bad') play('wrong');
        said.current = children;
    }, [children, tone]);
    return (
        <p className="lab-note" data-tone={tone} style={{ '--lines': lines } as CSSProperties} aria-live="polite">
            {typeof children === 'string' ? <Rich text={children} /> : children}
        </p>
    );
}

/** A small heading inside a lab. */
export const Label = ({ children }: { children: ReactNode }) => <p className="lab-label">{children}</p>;
