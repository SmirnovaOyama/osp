import { cleanRecords, nothing, second, type Parcel, type Records } from './records.ts';

/* The records, small enough to be shown as QR codes.

   They're written out column by column, each number as its step from the one
   before (one question after another, seconds apart, comes to almost
   nothing), then deflated, then spelt in digits: a QR code packs digits
   tighter than anything else an address can hold. What doesn't fit in one
   code goes in several, each saying which it is of how many.

   A code is an address of this site with the digits after its #, so a phone's
   own camera can open it, and none of it is ever sent to a server. */

/* ── squeezed ── */

const steps = (xs: number[]) => xs.map((x, i) => x - (i ? xs[i - 1] : 0));
const sums = (ds: number[]) => {
    let x = 0;
    return ds.map(d => (x += d));
};
const times = (all: number[]) => steps(all.map(second));
const timesOf = (all: number[]) => sums(all).map(s => s * 1000);

const NONE = '-';
const lettersOf = (x: { ids: number[]; picks: Record<number, string> }) => x.ids.map(n => x.picks[n] ?? NONE).join('');
const picksOf = (ids: number[], letters: string) => Object.fromEntries(ids.map((n, i) => [n, letters[i]]).filter(([, p]) => p !== NONE));
/** The entries of a record, the oldest first. */
const byTime = <T>(all: Record<string, T>, at: (v: T) => number) => Object.entries(all).sort((a, b) => at(a[1]) - at(b[1]));
/** '3.12' as 3012, so that these too can be told by their steps. */
const oneNumber = (key: string) => key.split('.').reduce((n, part) => n * 1000 + Number(part), 0);
const twoNumbers = (n: number) => `${Math.floor(n / 1000)}.${n % 1000}`;

export function squeeze({ answers, saved, exams, run, learn }: Records, at: number): string {
    // '3.2.part.0' and '3.2.part.1' are under one name, '3.2.part'.
    const checks: Record<string, number[][]> = {};
    for (const [key, { ok, v }] of Object.entries(learn.checks)) {
        const dot = key.lastIndexOf('.');
        (checks[key.slice(0, dot)] ??= []).push([Number(key.slice(dot + 1)), (ok ? 1 : 0) + (v ? 2 : 0), ...(v ?? [])]);
    }
    const lessons = byTime(learn.done, t => t);
    const exercises = byTime(learn.exercises, x => x.at);
    const terms = byTime(learn.terms, t => t);
    return JSON.stringify([
        second(at),
        [steps(answers.map(a => a.n)), answers.map(a => a.pick).join(''), times(answers.map(a => a.at))],
        steps([...saved].sort((a, b) => a - b)),
        // An exam is known by the moment it began, so that one is whole.
        exams.map(e => [e.at, e.end ? e.end - e.at : -1, steps(e.ids), lettersOf(e)]),
        run ? [run.kind, run.title, steps(run.ids), lettersOf(run)] : 0,
        learn.parts,
        [steps(lessons.map(([k]) => oneNumber(k))), times(lessons.map(([, t]) => t))],
        checks,
        0, // where the labs were before they were puzzles
        [steps(exercises.map(([k]) => oneNumber(k))), exercises.map(([, x]) => Math.round(x.score * 1000)), times(exercises.map(([, x]) => x.at))],
        [terms.map(([k]) => k), times(terms.map(([, t]) => t))],
        learn.rush,
        learn.last ?? 0,
        Object.fromEntries(Object.entries(learn.solved).map(([k, l]) => [k, [l.goals, l.best ?? null, l.low ? 1 : 0, ...(l.shown ? [l.shown] : [])]])),
    ]);
}

/** Back as it was, to the second. Throws on what wasn't written by squeeze. */
export function expand(text: string): Parcel {
    const [at, [ns, picks, ats], saved, exams, run, parts, [lessons, lessonAts], checks, , [xs, scores, xAts], [terms, termAts], rush, last, solved = {}] = JSON.parse(text);
    const zip = (keys: string[], all: number[]) => Object.fromEntries(keys.map((k, i) => [k, all[i]]));
    const [n, answered, tried] = [sums(ns), timesOf(ats), timesOf(xAts)];
    const examOf = ([began, took, ids, letters]: [number, number, number[], string]) => ({ at: began, end: took < 0 ? undefined : began + took, ids: sums(ids), picks: picksOf(sums(ids), letters) });
    const marks = Object.entries(checks as Record<string, number[][]>).flatMap(([key, all]) => all.map(([i, how, ...v]) => [`${key}.${i}`, { ok: how % 2 === 1, v: how > 1 ? v : undefined }]));
    return {
        at: at * 1000,
        records: cleanRecords({
            answers: n.map((x, i) => ({ n: x, pick: picks[i], at: answered[i] })),
            saved: sums(saved),
            exams: exams.map(examOf),
            run: run && { kind: run[0], title: run[1], ids: sums(run[2]), picks: picksOf(sums(run[2]), run[3]) },
            learn: {
                parts,
                done: zip(sums(lessons).map(twoNumbers), timesOf(lessonAts)),
                checks: Object.fromEntries(marks),
                solved: Object.fromEntries(Object.entries(solved as Record<string, [number[], number | null, number, number[]?]>).map(([k, [goals, best, low, shown]]) => [k, { goals, shown, best, low: low === 1 }])),
                exercises: Object.fromEntries(sums(xs).map((k, i) => [twoNumbers(k), { score: scores[i] / 1000, at: tried[i] }])),
                terms: zip(terms, timesOf(termAts)),
                rush,
                last,
            },
        }),
    };
}

/* ── in digits ── */

const through = async (bytes: BlobPart, how: ReadableWritablePair<Uint8Array, BufferSource>) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer());

/** Two bytes to five digits, and an odd one at the end to three. */
function toDigits(bytes: Uint8Array): string {
    let out = '';
    for (let i = 0; i < bytes.length; i += 2) out += i + 1 < bytes.length ? String(bytes[i] * 256 + bytes[i + 1]).padStart(5, '0') : String(bytes[i]).padStart(3, '0');
    return out;
}
function toBytes(digits: string): Uint8Array {
    const out: number[] = [];
    for (let i = 0; i < digits.length; i += 5) {
        const five = digits.slice(i, i + 5);
        if (five.length === 5) out.push(Number(five) >> 8, Number(five) & 255);
        else out.push(Number(five));
    }
    return Uint8Array.from(out);
}

/** CRC-32: the name of what's carried, and the proof that it arrived whole. */
function sumOf(bytes: Uint8Array): string {
    let c = ~0;
    for (const b of bytes) {
        c ^= b;
        for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    return String(~c >>> 0).padStart(10, '0');
}

/* ── in codes ── */

/** The most digits for one code by itself, about as fine as a phone reads
 *  easily off a screen (117 squares across), and for each of several, shown
 *  in turn and read on the move (85). */
const ALONE = 2900;
const EACH = 1450;

/** One code: '1' for this way of writing it, how many there are, which this
 *  is, the name of the whole, then its share of the digits. */
export interface Piece {
    of: number;
    i: number;
    name: string;
    digits: string;
}
const three = (n: number) => String(n).padStart(3, '0');

export async function toCodes(r: Records, at: number): Promise<string[]> {
    const bytes = await through(squeeze(r, at), new CompressionStream('deflate-raw'));
    const [digits, name] = [toDigits(bytes), sumOf(bytes)];
    const of = digits.length <= ALONE ? 1 : Math.ceil(digits.length / EACH);
    const share = Math.ceil(digits.length / of);
    return Array.from({ length: of }, (_, i) => `1${three(of)}${three(i)}${name}${digits.slice(i * share, (i + 1) * share)}`);
}

/** What a code says, as an address of this site or on its own; nothing if it isn't one of these. */
export function pieceOf(text: string): Piece | null {
    const m = /(?:^|#\/import\/)1(\d{3})(\d{3})(\d{10})(\d+)$/.exec(text.trim());
    if (!m) return null;
    const [of, i] = [Number(m[1]), Number(m[2])];
    return i < of ? { of, i, name: m[3], digits: m[4] } : null;
}

/** The whole of it from all its pieces, in order; nothing if they don't come to what was sent. */
export async function fromCodes(name: string, digits: string[]): Promise<Parcel | null> {
    try {
        const bytes = toBytes(digits.join(''));
        if (sumOf(bytes) !== name) return null;
        const parcel = expand(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw'))));
        return nothing(parcel.records) ? null : parcel;
    } catch {
        return null;
    }
}
