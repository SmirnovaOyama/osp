import type { Block, Question } from '../data/types';
import { readTex, said } from './tex';

const formula = (src: string) => {
    try {
        return said(readTex(src)).replace(/ +/g, ' ').trim();
    } catch {
        return src;
    }
};

/** A question's words with their marks taken off, for a row or a search. */
export const plain = (text: string) =>
    text
        .replace(/\[\[([^|\]]+)\|(?:[^\]]|\](?!\]))+\]\]/g, '$1')
        .replace(/\$\$?([^$]+)\$\$?/g, (_, f: string) => formula(f))
        .replace(/\*\*|`/g, '');

export const blockWords = (b: Block): string => {
    if (typeof b === 'string') return plain(b);
    if ('list' in b) return b.list.map(([m, t]) => `${m} ${plain(t)}`).join(' ');
    if ('code' in b) return b.code;
    if ('codes' in b) return b.codes.map(c => c.code).join(' ');
    if ('table' in b) return [b.table.head, ...b.table.rows].flat().map(v => plain(String(v))).join(' ');
    return '';
};

/** A question in one line: its first words. */
export const line = (q: Question) => plain(q.stem.find((b): b is string => typeof b === 'string') ?? '');

const cache = new Map<number, { stem: string; rest: string }>();
export function wordsOf(q: Question) {
    let w = cache.get(q.n);
    if (!w) {
        const stem = `${q.n} ${q.topic} ${q.stem.map(blockWords).join(' ')} ${q.options.map(plain).join(' ')}`;
        const rest = [...q.why.map(blockWords), ...(q.parts ?? []).map(p => plain(p[2])), ...(q.each ?? []).map(plain), plain(q.tip)].join(' ');
        cache.set(q.n, (w = { stem: stem.toLowerCase(), rest: rest.toLowerCase() }));
    }
    return w;
}

export const DAY = 86_400_000;

/** A day starts at midnight, by the device's clock. */
export const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0);

export const dayText = (t: number) => {
    const d = new Date(t);
    const now = new Date();
    const time = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    const days = Math.round((dayStart(now.getTime()) - dayStart(t)) / DAY);
    if (days === 0) return `今天 ${time}`;
    if (days === 1) return `昨天 ${time}`;
    return `${d.getFullYear() === now.getFullYear() ? '' : `${d.getFullYear()} 年 `}${d.getMonth() + 1} 月 ${d.getDate()} 日`;
};

export const spanText = (ms: number) => {
    const min = Math.max(1, Math.round(ms / 60_000));
    return min < 60 ? `${min} 分钟` : `${Math.floor(min / 60)} 小时${min % 60 ? ` ${min % 60} 分钟` : ''}`;
};
