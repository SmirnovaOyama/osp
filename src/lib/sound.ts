import { kept } from './kept';

/* What a lab sounds like: a plug going home, a switch, a sheet of paper, a
   knuckle on wood. All of it is made here, from a breath of noise and a low
   note that's gone before it could ring, so the site stays one file and
   nothing in it ever chimes. */

const on = kept<boolean>('os-quiz.sound.v1', true, raw => raw !== false);
export const useSound = () => [on.use(), on.set] as const;

/** Noise through a band, sliding from one middle to another. */
interface Breath {
    at?: number;
    noise: number;
    to?: number;
    q?: number;
    /** How long it takes to swell, in ms: at once, unless it says so. */
    in?: number;
    ms: number;
    loud: number;
}
/** A low note, falling as it dies. */
interface Knock {
    at?: number;
    low: number;
    to: number;
    ms: number;
    loud: number;
}
const wood = (at: number, low: number, loud: number): (Breath | Knock)[] => [
    { at, noise: low * 5, q: 0.7, ms: 16, loud: loud * 1.6 },
    { at, low, to: low * 0.72, ms: 74, loud },
];
export const SOUNDS = {
    /** One step of something running: a relay, far off. */
    tick: [{ noise: 2000, q: 0.9, ms: 11, loud: 0.26 }],
    /** A ruler's next mark under the finger. */
    notch: [{ noise: 1400, q: 1.1, ms: 8, loud: 0.16 }],
    key: [
        { noise: 1700, q: 0.8, ms: 16, loud: 0.3 },
        { low: 170, to: 115, ms: 30, loud: 0.1 },
    ],
    switch: [
        { noise: 2100, q: 1, ms: 10, loud: 0.3 },
        { at: 34, noise: 1300, q: 0.9, ms: 14, loud: 0.36 },
        { at: 34, low: 175, to: 115, ms: 34, loud: 0.12 },
    ],
    lift: [{ noise: 1100, q: 0.8, in: 5, ms: 26, loud: 0.2 }],
    place: wood(0, 205, 0.2),
    plug: [
        { noise: 2500, q: 1.2, ms: 9, loud: 0.3 },
        { at: 46, noise: 1200, q: 0.8, ms: 20, loud: 0.5 },
        { at: 46, low: 150, to: 88, ms: 66, loud: 0.26 },
    ],
    unplug: [
        { noise: 1500, q: 0.9, ms: 13, loud: 0.36 },
        { at: 16, noise: 700, to: 1900, q: 0.7, in: 18, ms: 66, loud: 0.16 },
    ],
    /** Paper turned over. */
    page: [{ noise: 800, to: 2600, q: 0.6, in: 60, ms: 130, loud: 0.13 }],
    /** Something going along a wire. */
    flow: [{ noise: 420, to: 950, q: 0.7, in: 90, ms: 170, loud: 0.13 }],
    /** It doesn't hold: two dull thuds. */
    wrong: [
        { noise: 330, q: 0.6, ms: 80, loud: 0.42 },
        { low: 118, to: 62, ms: 170, loud: 0.34 },
        { at: 120, noise: 260, q: 0.6, ms: 90, loud: 0.34 },
        { at: 120, low: 92, to: 50, ms: 180, loud: 0.3 },
    ],
    /** It holds: a knock, another, and the stamp comes down. */
    done: [
        ...wood(0, 185, 0.2),
        ...wood(105, 240, 0.2),
        { at: 235, noise: 620, q: 0.6, ms: 70, loud: 0.4 },
        { at: 235, low: 125, to: 70, ms: 150, loud: 0.34 },
    ],
} satisfies Record<string, (Breath | Knock)[]>;
export type Sound = keyof typeof SOUNDS;

let hiss: AudioBuffer | undefined;
/** The sound `name`, set going on `ear` at `t`. Never twice quite alike. */
export function strike(ear: BaseAudioContext, name: Sound, t = ear.currentTime) {
    if (hiss?.sampleRate !== ear.sampleRate) {
        hiss = ear.createBuffer(1, ear.sampleRate, ear.sampleRate);
        const all = hiss.getChannelData(0);
        for (let i = 0; i < all.length; i++) all[i] = Math.random() * 2 - 1;
    }
    const off = 1 + (Math.random() - 0.5) * 0.09;
    for (const p of SOUNDS[name] as (Breath | Knock)[]) {
        const from = t + (p.at ?? 0) / 1000;
        const swell = 'in' in p && p.in ? p.in / 1000 : 0.0012;
        const end = from + swell + p.ms / 1000;
        const g = ear.createGain();
        g.gain.setValueAtTime(0.0001, from);
        g.gain.exponentialRampToValueAtTime(p.loud, from + swell);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        g.connect(ear.destination);
        if ('low' in p) {
            const o = ear.createOscillator();
            o.type = 'triangle';
            o.frequency.setValueAtTime(p.low * off, from);
            o.frequency.exponentialRampToValueAtTime(p.to * off, end);
            o.connect(g);
            o.start(from);
            o.stop(end);
        } else {
            const band = ear.createBiquadFilter();
            band.type = 'bandpass';
            band.Q.value = p.q ?? 1;
            band.frequency.setValueAtTime(p.noise * off, from);
            if (p.to) band.frequency.exponentialRampToValueAtTime(p.to * off, end);
            const n = ear.createBufferSource();
            n.buffer = hiss;
            n.loop = true;
            n.connect(band).connect(g);
            n.start(from, Math.random() * 0.9);
            n.stop(end);
        }
    }
}

let ear: AudioContext | undefined;
let rest: ReturnType<typeof setTimeout> | undefined;
const last = new Map<Sound, number>();

function listen(): AudioContext | undefined {
    if (ear) return ear;
    try {
        // Beside the reader's own music, not in place of it.
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session) session.type = 'ambient';
        const Ear = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        ear = new Ear({ latencyHint: 'interactive' });
    } catch {
        /* no ears here */
    }
    return ear;
}

/** Heard at once or not at all: a browser that isn't letting sound out yet keeps it to itself. */
export function play(name: Sound) {
    if (!on.get() || document.hidden) return;
    const now = performance.now();
    if (now - (last.get(name) ?? -1e9) < (name === 'done' || name === 'wrong' ? 500 : 45)) return;
    last.set(name, now);
    const e = listen();
    if (!e) return;
    clearTimeout(rest);
    rest = setTimeout(() => void e.suspend().catch(() => undefined), 15_000);
    if (e.state === 'running') strike(e, name);
    else
        e.resume()
            .then(() => performance.now() - now < 300 && strike(e, name))
            .catch(() => undefined);
}
