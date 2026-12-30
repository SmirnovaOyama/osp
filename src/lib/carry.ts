import { useEffect, useMemo, useState } from 'react';
import { getProgress, setProgress, useProgress } from '../learn/progress';
import { kept } from './kept';
import { fromCodes, pieceOf } from './pack';
import { readQr } from './qr';
import { fromFile, toFile, type Parcel, type Records } from './records';
import { getPractice, setPractice, usePractice } from './store';

/* Carrying a reader's records from one browser to another: all of them out as
   a file, and in again from a file or from codes (lib/pack.ts). What comes in
   waits on its own page (pages/Carry.tsx) until the reader says to put it in. */

export const getRecords = (): Records => ({ ...getPractice(), learn: getProgress() });
export function setRecords(r: Records) {
    setPractice(r);
    setProgress(r.learn);
}
export function useRecords(): Records {
    const practice = usePractice();
    const learn = useProgress();
    return useMemo(() => ({ ...practice, learn }), [practice, learn]);
}

/* ── out ── */

/** Hands the file over: the share sheet on a phone, else it's saved. */
export async function sendFile() {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const file = new File([toFile(getRecords(), now.getTime())], `oyama-osp-${day}.json`, { type: 'application/json' });
    if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file] });
            return;
        } catch (e) {
            if ((e as Error).name === 'AbortError') return;
        }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** What a code says before its digits: this very page, so a phone's camera can open it. A page opened as a file has no address to give. */
export const linkHere = () => `${location.protocol.startsWith('http') ? location.origin + location.pathname : ''}#/import/`;

/* ── in ── */

/** The codes read so far. Each may have been opened by a phone's camera in a
 *  tab of its own, so they're kept where every tab finds them. */
interface Coming {
    name: string;
    of: number;
    got: Record<number, string>;
}
const coming = kept<Coming | null>('os-quiz.coming.v1', null, raw => {
    const c = raw as Coming | null;
    return c && typeof c.name === 'string' && Number.isInteger(c.of) && c.got && typeof c.got === 'object' ? c : null;
});

/** A file's records, on their way to the page that shows them. */
let handed: Parcel | null = null;
export async function takeFile(file: File): Promise<boolean> {
    const parcel = fromFile(await file.text());
    if (!parcel) return false;
    coming.set(null);
    handed = parcel;
    return true;
}

/** Whether the page is being opened to scan, so the camera needn't be asked for again there. */
export const camera = { wanted: false };

/** Nothing is on its way any more. */
export function startOver() {
    handed = null;
    coming.set(null);
}

/** Takes in one code and says how many are still to come; null if it isn't one
 *  of these. One of another set begins that set. */
export function takeCode(text: string): number | null {
    const p = pieceOf(text);
    if (!p) return null;
    handed = null;
    const now = coming.get();
    if (now?.name !== p.name || now.of !== p.of) coming.set({ name: p.name, of: p.of, got: { [p.i]: p.digits } });
    else if (!now.got[p.i]) coming.set({ ...now, got: { ...now.got, [p.i]: p.digits } });
    return p.of - Object.keys(coming.get()!.got).length;
}

/** What has come in: which codes of how many, and once they're all here, the records themselves. */
export function useIncoming(): { of: number; got: number[]; parcel: Parcel | null; broken: boolean } {
    const now = coming.use();
    const [read, setRead] = useState<{ name: string; parcel: Parcel | null } | null>(null);
    const got = useMemo(() => Object.keys(now?.got ?? {}).map(Number), [now]);
    const whole = now && got.length === now.of ? now : null;
    useEffect(() => {
        if (!whole) return;
        let on = true;
        const digits = Array.from({ length: whole.of }, (_, i) => whole.got[i]);
        void fromCodes(whole.name, digits).then(parcel => {
            if (!on) return;
            setRead({ name: whole.name, parcel });
            // One of them is wrong, and there's no telling which: they're all to be read again.
            if (!parcel) coming.set(null);
        });
        return () => {
            on = false;
        };
    }, [whole]);
    const mine = whole && read?.name === whole.name ? read : null;
    return { of: now?.of ?? 0, got, parcel: handed ?? mine?.parcel ?? null, broken: !now && !!read && !read.parcel };
}

/** The code in a picture. A small one is tried first, for speed, then one as large as is any use. */
export async function takePicture(file: File): Promise<boolean> {
    const image = await createImageBitmap(file).catch(() => null);
    if (!image) return false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const long = Math.max(image.width, image.height);
    for (const most of [1400, 3200]) {
        const scale = Math.min(1, most / long);
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const text = readQr(ctx.getImageData(0, 0, canvas.width, canvas.height));
        if (text) return takeCode(text) !== null;
        if (scale === 1) break;
    }
    return false;
}
