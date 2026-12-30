import { createContext, useCallback, useContext, useLayoutEffect, useRef } from 'react';
import { reducedMotion } from '../lib/spring';

/* The figures in an explanation run as what they show runs: a schedule by its
   clock, a disk's head by how far it has to seek, page frames a reference at
   a time, an address cut into its fields. Each is still at rest, whole, and
   what moves is only laid over it while it runs, so a figure that never runs
   (reduced motion, a question come back to) is simply the figure. */

/** Where a figure stands: in a question's words (none), which never run; in an
 *  explanation just opened by an answer, which runs once it's seen; or in one
 *  that was there already, which runs only when it's asked to. */
export const FigureRuns = createContext<'no' | 'once' | 'asked'>('no');

/** Builds a figure's animations, all beginning `lead` ms from now. */
export type Run = (el: HTMLElement, lead: number) => Animation[];

const EASE = { spring: 'cubic-bezier(0.22, 0.8, 0.24, 1)', settle: 'cubic-bezier(0.2, 0, 0, 1)' };

/** The figure's ref, and what runs it again (none where figures don't run). */
export function useFigure(build: Run) {
    const ref = useRef<HTMLElement>(null);
    const runs = useContext(FigureRuns);
    const now = useRef<Animation[]>([]);
    const make = useCallback(
        (lead: number) => {
            now.current.forEach(a => a.cancel());
            now.current = ref.current ? build(ref.current, lead) : [];
            return now.current;
        },
        [build],
    );
    useLayoutEffect(() => {
        const el = ref.current;
        if (runs !== 'once' || !el || reducedMotion()) return;
        // Held on its first frame until at least half of it can be seen.
        make(320).forEach(a => a.pause());
        const io = new IntersectionObserver(
            seen => {
                if (!seen.some(e => e.isIntersecting)) return;
                io.disconnect();
                now.current.forEach(a => a.play());
            },
            { threshold: 0.5 },
        );
        io.observe(el);
        return () => {
            io.disconnect();
            now.current.forEach(a => a.cancel());
        };
        // Once, as the explanation opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return { ref, again: runs === 'no' ? undefined : () => void make(0) };
}

const all = (el: HTMLElement, what: string) => [...el.querySelectorAll<HTMLElement>(what)];
const num = (el: HTMLElement, key: string) => Number(el.dataset[key]);
const clamp = (low: number, x: number, high: number) => Math.min(high, Math.max(low, x));
const appear = (el: Element, delay: number, duration = 150) => el.animate([{ opacity: 0 }, { opacity: 1 }], { delay, duration, fill: 'backwards' });

/** A schedule: a line goes across at the clock's steady pace, and each turn
 *  is filled in behind it from when it began to when it ended. */
export const runGantt: Run = (el, lead) => {
    const end = num(el, 'end');
    const bars = all(el, '.q-bar');
    const T = clamp(1400, 700 + bars.length * 200, 2800);
    const at = (t: number) => lead + (t / end) * T;
    return [
        ...bars.map(b =>
            b.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], {
                delay: at(num(b, 'from')),
                duration: ((num(b, 'to') - num(b, 'from')) / end) * T,
                fill: 'backwards',
            }),
        ),
        ...all(el, '.q-ticks .q-track > span').map(s => appear(s, at(num(s, 'at')))),
        ...all(el, '.q-clock').map(c =>
            c.animate(
                [
                    { left: '0%', opacity: 1 },
                    { left: '100%', opacity: 1, offset: T / (T + 220) },
                    { left: '100%', opacity: 0 },
                ],
                { delay: lead, duration: T + 220, fill: 'backwards' },
            ),
        ),
    ];
};

/** A disk: its head goes from track to track, as long on the way as the seek
 *  is wide, and leaves its path behind it. */
export const runDisk: Run = (el, lead) => {
    const stops = all(el, '.q-disk-stop');
    const track = stops.map(s => num(s, 'track'));
    const gone = track.map((_, i) => track.slice(1, i + 1).reduce((sum, t, k) => sum + Math.abs(t - track[k]), 0));
    const total = gone[gone.length - 1] || 1;
    const T = clamp(1600, stops.length * 280, 3000);
    const rest = 260;
    const when = gone.map(g => ((g / total) * T) / (T + rest));
    const time = { delay: lead, duration: T + rest, fill: 'backwards' as const };
    // The path only ever goes down, so what's above the head is what it has done.
    const cut = stops.map((_, i) => ({ clipPath: `inset(-6px -6px ${(1 - i / (stops.length - 1)) * 100}% -6px)`, offset: when[i] }));
    const go = stops.map((s, i) => ({ left: s.style.left, top: s.style.top, opacity: 1, offset: when[i] }));
    return [
        ...all(el, '.q-disk-plot > svg').map(s => s.animate([...cut, { ...cut[cut.length - 1], offset: 1 }], time)),
        ...all(el, '.q-disk-head').map(h => h.animate([...go, { ...go[go.length - 1], opacity: 0, offset: 1 }], time)),
        ...stops.map((s, i) => appear(s, lead + (gone[i] / total) * T)),
    ];
};

/** Page frames: a reference at a time, and a page that wasn't there comes
 *  down out of the reference that asked for it into its frame. */
export const runFrames: Run = (el, lead) => {
    const heads = all(el, 'thead th[data-ref]');
    const beat = clamp(110, 3000 / heads.length, 280);
    return all(el, 'td[data-ref]').map(td => {
        const i = num(td, 'ref');
        const delay = lead + i * beat;
        if (td.dataset.new === undefined) return appear(td, delay + beat * 0.5);
        const from = heads[i].getBoundingClientRect().top - td.getBoundingClientRect().top;
        return td.animate(
            [
                { transform: `translateY(${from}px)`, opacity: 0 },
                { opacity: 1, offset: 0.25 },
                { transform: 'none', opacity: 1 },
            ],
            { delay, duration: 420, easing: EASE.spring, fill: 'backwards' },
        );
    });
};

/** An address: one run of bits, cut into its fields as wide as they are. */
export const runBits: Run = (el, lead) => {
    const fields = all(el, '.q-bits > div');
    const whole = fields.reduce((sum, f) => sum + Number(getComputedStyle(f).flexGrow), 0);
    const time = { delay: lead, duration: 720, easing: EASE.spring, fill: 'backwards' as const };
    const tall = `${all(el, '.q-bits')[0].offsetHeight}px`;
    return [
        // Its height holds while the words in it are squeezed.
        ...all(el, '.q-bits').map(b => b.animate([{ height: tall }, { height: tall }], { ...time, delay: 0, duration: lead + 720 })),
        ...fields.map((f, i) => {
            const cs = getComputedStyle(f);
            return f.animate(
                [i ? { flexGrow: 0, paddingInline: '0px', opacity: 0 } : { flexGrow: whole, paddingInline: cs.paddingInlineStart, opacity: 1 }, { flexGrow: Number(cs.flexGrow), paddingInline: cs.paddingInlineStart, opacity: 1 }],
                time,
            );
        }),
    ];
};

/** A drawing written on by its pen, a stroke after another, each as long as
 *  it takes at the one pace, with its wash coming up under the first. */
export function writeDoodle(svg: SVGSVGElement, T = 1300): Animation[] {
    const paths = [...svg.querySelectorAll<SVGPathElement>('path')];
    const inked = paths.filter(p => getComputedStyle(p).stroke !== 'none');
    const long = inked.map(p => p.getTotalLength());
    const total = long.reduce((a, b) => a + b, 0) || 1;
    let at = 80;
    const out = paths.filter(p => !inked.includes(p)).map(p => p.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 80, duration: T * 0.7, easing: EASE.settle, fill: 'backwards' }));
    inked.forEach((p, i) => {
        const duration = Math.max(110, (long[i] / total) * T);
        const dash = `${long[i]} ${long[i] * 2}`;
        out.push(
            p.animate(
                [
                    // A hair past its end, or the round cap leaves a dot there.
                    { strokeDasharray: dash, strokeDashoffset: long[i] * 1.05, fillOpacity: 0 },
                    { strokeDasharray: dash, strokeDashoffset: 0, fillOpacity: 1 },
                ],
                { delay: at, duration, easing: 'cubic-bezier(0.4, 0.1, 0.5, 1)', fill: 'backwards' },
            ),
        );
        at += duration + 50;
    });
    return out;
}
