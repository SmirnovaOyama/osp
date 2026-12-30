import { useState, type CSSProperties } from 'react';
import { Board, Label, Note, Row, Stats, ink, useDrag, useGoal } from '../../kit';
import { KIND, NAME, P, PLACES, QUEUE, finish, goOn, move, redo, start, write, type Pcb, type Place } from './primitives.sim';

/* The reader is the primitive: takes a PCB, writes its state field, puts it in
   a queue, and says when it's done. Nothing reminds them that the two have to
   agree, or that a CPU left empty wants somebody. */

const WANT = 5;
/** Neighbours in number are far apart in colour. */
const HUE = [2, 5, 10, 3, 6, 8, 4, 9, 7, 1];
const RING = 'inset 0 0 0 1.5px var(--c-ink)';
const EDGE = 'inset 0 0 0 1px color-mix(in oklab, var(--c) 35%, transparent)';

function Tile({ p, on, lost }: { p: Pcb; on: boolean; lost: boolean }) {
    const style: CSSProperties = lost
        ? { boxShadow: 'inset 0 0 0 1px var(--danger)', color: 'var(--danger)' }
        : { ...ink(HUE[(p.id - 1) % HUE.length]), background: 'color-mix(in oklab, var(--c) 16%, var(--bg))', color: 'var(--c-ink)', boxShadow: on ? RING : EDGE };
    return (
        <button
            type="button"
            className="relative z-10 grid h-10 min-w-0 touch-none content-center rounded-[8px] px-1.5 text-xs leading-[1.0625rem] select-none data-held:pointer-events-none data-held:z-20"
            style={style}
            data-drag={p.id}
            data-flip={p.id}
            aria-pressed={on}
            aria-label={`${P(p.id)}，优先级 ${p.prio}，${NAME[p.state]}${lost ? '，已丢失' : ''}`}
        >
            <span className="flex justify-between font-semibold tabular-nums">
                {P(p.id)}
                <span className="font-normal">{lost ? '丢失' : p.prio}</span>
            </span>
            <span className="text-start whitespace-nowrap">{NAME[p.state]}</span>
        </button>
    );
}

export default function Primitives() {
    const [game, setGame] = useState(() => start(1 + Math.floor(Math.random() * 1e6)));
    const [held, setHeld] = useState<number | null>(null);
    const lost = game.lost.length > 0;
    const untouched = game.now === game.was;
    const sel = lost ? undefined : game.now.find(p => p.id === held);
    useGoal(0, game.right >= WANT);
    useGoal(1, game.gone > 0);
    useGoal(2, game.seized);

    const drag = useDrag({
        can: () => !lost,
        tap: id => setHeld(held === Number(id) ? null : Number(id)),
        drop: (id, to) => {
            setHeld(Number(id));
            setGame(move(game, Number(id), to as Place));
        },
    });
    // A second press in quick succession would answer what the first one only just showed.
    const act = (next: typeof game) => {
        setGame(next);
        if (next.n !== game.n || next.lost.length) setHeld(null);
    };
    const queue = (at: Place) => (
        <div key={at} data-drop={at} className={`relative rounded-[12px] p-2 transition-colors duration-150 ${drag.over === at ? 'bg-[var(--accent-subtle)]' : 'bg-[var(--surface-muted)]'}`}>
            <button type="button" className="absolute inset-0 rounded-[12px] px-2.5 pt-2 text-start text-xs leading-[1.125rem] font-medium text-[var(--text-muted)] enabled:text-[var(--text)]" disabled={!sel} onClick={() => sel && setGame(move(game, sel.id, at))}>
                <span className="absolute top-2 left-2.5">{QUEUE[at]}</span>
            </button>
            <div className={`mt-[1.375rem] grid grid-cols-2 content-start gap-1 @min-[30rem]:h-10 @min-[30rem]:grid-cols-4 ${at === 'run' ? 'h-10' : 'h-[5.25rem]'}`}>
                {game.now
                    .filter(p => p.at === at)
                    .map(p => (
                        <Tile key={p.id} p={p} on={sel?.id === p.id} lost={game.lost.includes(p.id)} />
                    ))}
            </div>
        </div>
    );
    return (
        <>
            {/* Broken only after a comma. */}
            <p className="min-h-14 break-keep text-lg text-balance leading-7 font-semibold" aria-live="polite">
                {KIND[game.op.kind].says(P(game.op.who)).replaceAll(' ', '\u00a0')}
            </p>
            <div {...drag.on}>
                <Board className="grid grid-cols-2 gap-2">
                    {queue('run')}
                    <p className="self-center px-2.5 text-xs text-[var(--text-muted)]">PCB 右上角的数值表示优先级，数值越大，优先级越高。</p>
                    {PLACES.filter(at => at !== 'run').map(queue)}
                </Board>
            </div>
            <div className="grid gap-1.5">
                <Label>{sel ? `${P(sel.id)} 的状态字段` : '状态字段'}</Label>
                <div className="grid grid-cols-[0.7fr_repeat(4,1fr)] gap-1" role="group" aria-label="状态字段">
                    {(['run', 'ready', 'readyS', 'block', 'blockS'] as const).map(s => (
                        <button
                            key={s}
                            type="button"
                            className="h-9 rounded-[8px] border border-[var(--border-strong)] text-xs whitespace-nowrap transition-colors duration-150 disabled:border-[var(--border)] disabled:text-[var(--text-muted)] aria-pressed:border-transparent aria-pressed:bg-[var(--accent-subtle)] aria-pressed:font-semibold aria-pressed:text-[var(--accent-ink)]"
                            disabled={!sel}
                            aria-pressed={sel?.state === s}
                            onClick={() => sel && setGame(write(game, sel.id, s))}
                        >
                            {NAME[s]}
                        </button>
                    ))}
                </div>
            </div>
            <Row>
                <button type="button" className="btn-primary btn-sm" disabled={untouched} onClick={e => e.detail < 2 && act(lost ? goOn(game) : finish(game))}>
                    {lost ? '继续' : '完成'}
                </button>
                <button type="button" className="btn-secondary btn-sm" disabled={untouched} onClick={() => act(redo(game))}>
                    重做此项
                </button>
            </Row>
            <Note lines={3} tone={game.said?.tone}>
                {game.said?.text}
            </Note>
            <Stats
                cols={2}
                items={[
                    { name: '无误完成的操作', value: game.right, unit: '项' },
                    { name: '丢失的进程', value: game.gone, unit: '个' },
                ]}
            />
        </>
    );
}
