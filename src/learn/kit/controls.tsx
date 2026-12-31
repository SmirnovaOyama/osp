import { useId, useRef, useState, type ReactNode } from 'react';
import { Minus, Plus } from '../../components/icons';
import { Odometer } from '../../components/Odometer';
import Switch from '../../components/Switch';
import { useRailPress } from '../../hooks/useRailPress';
import { play } from '../../lib/sound';
import { ink } from './figures';

/* What sets a number in a lab. */

const clamp = (low: number, x: number, high: number) => Math.min(high, Math.max(low, x));
const tidy = (x: number) => Number(x.toFixed(6));
const digits = (x: number, decimals: number) => String(Math.round(Math.abs(x) * 10 ** decimals)).length;

interface NumberProps {
    name: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    unit?: string;
    /** The colour what it sets has elsewhere in the lab: its name wears it. */
    k?: number;
    /** While something runs by this number it can't be changed. */
    locked?: boolean;
    onChange: (v: number) => void;
}

/** A ruler to run a finger along: the ticks up to the value are inked, and the
 *  value is the tall one. */
export function Slider({ name, value, min, max, step = 1, unit, k, locked, decimals = 0, show, onChange }: NumberProps & { decimals?: number; /** What to write in place of the number. */ show?: (v: number) => ReactNode }) {
    const stops = Math.max(1, Math.round((max - min) / step));
    const ticks = stops <= 48 ? stops + 1 : 41;
    const at = clamp(0, (value - min) / (max - min), 1);
    const [held, setHeld] = useState(false);
    const before = useRef(value);
    const id = useId();
    const to = (v: number) => {
        const next = tidy(clamp(min, min + Math.round((v - min) / step) * step, max));
        if (locked || next === value) return;
        play('notch');
        onChange(next);
    };
    const press = useRailPress({
        begin: () => {
            before.current = value;
            setHeld(!locked);
        },
        to: (el, x) => {
            const r = el.getBoundingClientRect();
            to(min + clamp(0, (x - r.left - 1) / Math.max(1, r.width - 2), 1) * (max - min));
        },
        end: () => setHeld(false),
        undo: () => {
            setHeld(false);
            to(before.current);
        },
        tap: true,
    });
    return (
        <div className="slider">
            <div className="slider-head">
                <span id={id} data-k={k ? '' : undefined} style={ink(k)}>
                    {name}
                </span>
                <span className="slider-value">
                    {show ? show(value) : <Odometer value={value} decimals={decimals} places={digits(value, decimals)} instant={held} />}
                    {unit && <small>{unit}</small>}
                </span>
            </div>
            <div
                role="slider"
                tabIndex={0}
                aria-labelledby={id}
                aria-disabled={locked || undefined}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-valuenow={value}
                aria-valuetext={`${tidy(value)}${unit ? ` ${unit}` : ''}`}
                className="slider-rail"
                data-held={held || undefined}
                onKeyDown={e => {
                    const far = Math.max(step, (max - min) / 10);
                    const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: far, PageDown: -far }[e.key];
                    if (by) to(value + by);
                    else if (e.key === 'Home') to(min);
                    else if (e.key === 'End') to(max);
                    else return;
                    e.preventDefault();
                }}
                {...press}
            >
                {Array.from({ length: ticks }, (_, i) => (
                    <i key={i} data-on={i / (ticks - 1) <= at + 1e-6 || undefined} />
                ))}
                <b style={{ left: `calc(1px + ${at} * (100% - 2px))` }} />
            </div>
        </div>
    );
}

/** A small whole number, one more or one fewer at a time. */
export function Stepper({ name, value, min, max, step = 1, unit, k, locked, onChange }: NumberProps) {
    const to = (v: number) => {
        play('key');
        onChange(tidy(v));
    };
    return (
        <div className="stepper" role="group" aria-label={name}>
            <span data-k={k ? '' : undefined} style={ink(k)}>
                {name}
            </span>
            <span className="stepper-keys">
                <button type="button" className="lab-key tap-target" aria-label={`${name}减少`} disabled={locked || value <= min} onClick={() => to(Math.max(min, value - step))}>
                    <Minus size={16} />
                </button>
                <span className="stepper-value" aria-live="polite">
                    <Odometer value={value} decimals={0} places={digits(value, 0)} />
                    {unit && <small>{unit}</small>}
                </span>
                <button type="button" className="lab-key tap-target" aria-label={`${name}增加`} disabled={locked || value >= max} onClick={() => to(Math.min(max, value + step))}>
                    <Plus size={16} />
                </button>
            </span>
        </div>
    );
}

/** On or off, with its name before it. */
export function Toggle({ name, on, onChange }: { name: string; on: boolean; onChange: (on: boolean) => void }) {
    const id = useId();
    return (
        <div className="stepper">
            <label htmlFor={id}>{name}</label>
            <Switch
                id={id}
                checked={on}
                onChange={next => {
                    play('switch');
                    onChange(next);
                }}
            />
        </div>
    );
}

/** What was typed, as a number: NaN if it isn't one. */
export const read = (typed: string) => {
    const t = typed.trim().replace(/[，,]/g, '').replace(/。/g, '.').replace(/％|%$/, '');
    const half = t.match(/^(-?[\d.]+)\/([\d.]+)$/);
    return t === '' ? NaN : half ? Number(half[1]) / Number(half[2]) : Number(t);
};

/** A field for a number, with its name before it and its unit after. */
export function NumberField({ name, value, unit, state, readOnly, onChange, onEnter }: { name: string; value: string; unit?: string; state?: 'right' | 'wrong'; readOnly?: boolean; onChange: (typed: string) => void; onEnter?: () => void }) {
    const id = useId();
    return (
        <div className="number" data-state={state}>
            <label htmlFor={id}>{name}</label>
            <input
                id={id}
                className="input-base tabular-nums"
                inputMode="decimal"
                autoComplete="off"
                value={value}
                readOnly={readOnly}
                aria-invalid={state === 'wrong' || undefined}
                onChange={e => onChange(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && onEnter?.()}
            />
            <small>{unit ?? ''}</small>
        </div>
    );
}
