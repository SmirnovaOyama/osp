import { useMemo, useState } from 'react';
import { PenMark } from '../../components/PenMark';
import { Rich } from '../../components/Rich';
import { NumberField, read } from '../kit/controls';
import { mixed, seedOf } from '../kit/rand';
import type { Choice, Count, Judge, Think } from '../types';
import { Ask, Verdict, Why, type PlayProps } from './play';

/* Questions with an answer: one of several, true or not, a number. */

const LETTERS = 'ABCDEFGH';
const TURNS = [0, -24, 14, -10, 20, -6, 9, -16];
const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every(x => b.includes(x));

/** One answer: a rounded rectangle to press, marked as a question's options are. */
function Option({ mark, state, text, says, draw, onClick, i }: { mark?: string; state?: 'right' | 'wrong' | 'picked' | 'other'; text: string; says?: string; draw: boolean; onClick?: () => void; i: number }) {
    return (
        <button type="button" className="option" data-state={state} aria-pressed={state !== undefined && state !== 'other'} aria-disabled={!onClick || undefined} onClick={onClick}>
            <span className="option-letter">
                {mark}
                {state && state !== 'other' && <PenMark loop={state !== 'wrong'} draw={draw} turn={TURNS[i % TURNS.length]} />}
            </span>
            <span className="option-text">
                <Rich text={text} />
            </span>
            {says && <span className="option-says">{says}</span>}
        </button>
    );
}

export function PickBox({ q, id, mark, onDone, onAgain }: { q: Choice } & PlayProps) {
    const many = Array.isArray(q.answer);
    const right = useMemo(() => (Array.isArray(q.answer) ? q.answer : [q.answer]), [q.answer]);
    const order = useMemo(() => (q.keep ? q.options.map((_, i) => i) : mixed(q.options.length, seedOf(id))), [q, id]);
    const [picked, setPicked] = useState<number[]>([]);
    const [fresh, setFresh] = useState(false);
    const given = mark?.v;
    const chosen = given ?? picked;
    const finish = (v: number[]) => {
        setFresh(true);
        setPicked([]);
        onDone({ ok: same(v, right), v });
    };
    return (
        <div className="play">
            <Ask>{q.ask}</Ask>
            <div className="play-options" role="group" aria-label="选项">
                {order.map((o, i) => {
                    const mine = chosen.includes(o);
                    const state = given ? (right.includes(o) ? 'right' : mine ? 'wrong' : 'other') : mine ? 'picked' : undefined;
                    return (
                        <Option
                            key={o}
                            i={i}
                            mark={LETTERS[i]}
                            text={q.options[o]}
                            state={state}
                            draw={fresh || !given}
                            says={given?.length && many && right.includes(o) && !mine ? '漏选' : undefined}
                            onClick={given ? undefined : () => (many ? setPicked(p => (p.includes(o) ? p.filter(x => x !== o) : [...p, o])) : finish([o]))}
                        />
                    );
                })}
            </div>
            {many && !given && (
                <button type="button" className={`${picked.length ? 'btn-primary' : 'btn-secondary'} play-go`} disabled={!picked.length} onClick={() => finish(picked)}>
                    核对答案
                </button>
            )}
            {given && <Verdict ok={same(given, right)} says={given.length ? undefined : '答案'} why={q.why} fresh={fresh} onAgain={onAgain} />}
        </div>
    );
}

export function JudgeBox({ q, mark, onDone, onAgain }: { q: Judge } & PlayProps) {
    const [fresh, setFresh] = useState(false);
    const given = mark?.v?.[0];
    const answer = q.holds ? 1 : 0;
    return (
        <div className="play">
            <Ask>{q.ask}</Ask>
            <div className="play-options play-two" role="group" aria-label="选项">
                {[1, 0].map((v, i) => (
                    <Option
                        key={v}
                        i={i}
                        text={v ? '正确' : '错误'}
                        state={given === undefined ? undefined : v === answer ? 'right' : v === given ? 'wrong' : 'other'}
                        draw={fresh}
                        onClick={
                            given === undefined
                                ? () => {
                                      setFresh(true);
                                      onDone({ ok: v === answer, v: [v] });
                                  }
                                : undefined
                        }
                    />
                ))}
            </div>
            {given !== undefined && <Verdict ok={given === answer} says={given < 0 ? '答案' : undefined} why={q.why} fresh={fresh} onAgain={onAgain} />}
        </div>
    );
}

/** Whether what was typed is the answer, near enough. */
export const fits = (f: Count['fields'][number], typed: string) => Math.abs(read(typed) - f.answer) <= (f.near ?? (Number.isInteger(f.answer) ? 0 : Math.max(0.005, Math.abs(f.answer) * 0.002))) + 1e-9;

export function CountBox({ q, mark, onDone, onAgain }: { q: Count } & PlayProps) {
    const [typed, setTyped] = useState<string[]>(() => q.fields.map(() => ''));
    const [checked, setChecked] = useState<string[] | null>(null);
    const [tries, setTries] = useState(0);
    const [fresh, setFresh] = useState(false);
    const given = mark?.v?.[0];
    const ready = typed.every(t => !Number.isNaN(read(t)));
    const check = () => {
        if (!ready) return;
        setChecked(typed);
        if (q.fields.every((f, i) => fits(f, typed[i]))) {
            setFresh(true);
            onDone({ ok: tries === 0, v: [1] });
        } else setTries(n => n + 1);
    };
    return (
        <div className="play">
            <Ask>{q.ask}</Ask>
            <div className="play-numbers">
                {q.fields.map((f, i) => (
                    <NumberField
                        key={f.name}
                        name={f.name}
                        unit={f.unit}
                        value={given === undefined ? typed[i] : String(f.answer)}
                        readOnly={given !== undefined}
                        state={given !== undefined ? 'right' : checked && checked[i] === typed[i] ? (fits(f, typed[i]) ? 'right' : 'wrong') : undefined}
                        onChange={t => setTyped(old => old.map((x, k) => (k === i ? t : x)))}
                        onEnter={check}
                    />
                ))}
            </div>
            {given === undefined ? (
                <div className="play-go flex gap-2">
                    <button type="button" className={ready ? 'btn-primary' : 'btn-secondary'} disabled={!ready} onClick={check}>
                        核对答案
                    </button>
                    {tries > 0 && (
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                                setFresh(true);
                                onDone({ ok: false, v: [0] });
                            }}
                        >
                            查看答案
                        </button>
                    )}
                </div>
            ) : (
                <Verdict
                    ok={given === 1}
                    says={given === 1 ? '计算正确' : '答案'}
                    why={q.why}
                    fresh={fresh}
                    onAgain={
                        onAgain &&
                        (() => {
                            setTyped(q.fields.map(() => ''));
                            setChecked(null);
                            setTries(0);
                            onAgain();
                        })
                    }
                />
            )}
        </div>
    );
}

/** Thought over first, then read. */
export function ThinkBox({ q, mark, onDone }: { q: Think } & PlayProps) {
    const [fresh, setFresh] = useState(false);
    return (
        <div className="play">
            <Ask>{q.ask}</Ask>
            {mark?.v ? (
                <div className={fresh ? 'm-appear' : undefined}>
                    <Why why={q.say} />
                </div>
            ) : (
                <button
                    type="button"
                    className="btn-secondary play-go"
                    onClick={() => {
                        setFresh(true);
                        onDone({ ok: true, v: [1] });
                    }}
                >
                    查看答案
                </button>
            )}
        </div>
    );
}
