/* Nine things to do, who waits for whom, and a few processors. The reader says
   who goes next; time only goes on when nobody can be sent. */

export const MOST = 4;
export const NEED = [2, 5, 3, 4, 1, 3, 3, 3, 1];
/** Who waits for whom, counted from 0. */
export const BEFORE: readonly (readonly number[])[] = [[], [0], [0], [0], [1, 2], [3], [3], [4, 5], [6, 7]];
export const ALL = NEED.map((_, i) => i);
const AFTER = ALL.map(i => ALL.filter(j => BEFORE[j].includes(i)));

/** The longest way from each to the end, itself included. */
export const TAIL = ALL.reduceRight<number[]>((t, i) => ((t[i] = NEED[i] + Math.max(0, ...AFTER[i].map(j => t[j]))), t), []);
export const LEAST = TAIL[0];
export const WORK = NEED.reduce((a, b) => a + b, 0);
/** That way itself, from the first to the last. */
export const LONGEST = (() => {
    const way = [0];
    for (let i = 0; AFTER[i].length; way.push(i)) i = AFTER[i].reduce((a, b) => (TAIL[b] > TAIL[a] ? b : a));
    return way;
})();

export interface Turn {
    task: number;
    cpu: number;
    from: number;
    to: number;
}
export interface Shop {
    cpus: number;
    now: number;
    turns: readonly Turn[];
}
export const open = (cpus: number): Shop => ({ cpus, now: 0, turns: [] });

const has = (s: Shop, i: number) => s.turns.some(t => t.task === i);
export const done = (s: Shop, i: number) => s.turns.some(t => t.task === i && t.to <= s.now);
/** Who can go now: everything before them is done. */
export const ready = (s: Shop) => ALL.filter(i => !has(s, i) && BEFORE[i].every(b => done(s, b)));
export const free = (s: Shop) => Array.from({ length: s.cpus }, (_, c) => c).filter(c => !s.turns.some(t => t.cpu === c && t.to > s.now));
export const over = (s: Shop) => ALL.every(i => done(s, i));
/** Nobody to send, or nowhere to send them: time goes on. */
export const waits = (s: Shop) => !over(s) && (!free(s).length || !ready(s).length);

export const send = (s: Shop, i: number): Shop => ({ ...s, turns: [...s.turns, { task: i, cpu: free(s)[0], from: s.now, to: s.now + NEED[i] }] });

/** All the way through, by some way of choosing among those who can go. */
export function play(cpus: number, pick: (list: number[]) => number): Shop {
    let s = open(cpus);
    while (!over(s)) s = waits(s) ? { ...s, now: s.now + 1 } : send(s, pick(ready(s)));
    return s;
}

/** How late somebody on the longest way set out: what was lost there, and by whom first. */
export function late(s: Shop): { task: number; by: number } | undefined {
    for (const i of ALL) {
        const t = s.turns.find(x => x.task === i)!;
        const could = Math.max(0, ...BEFORE[i].map(b => s.turns.find(x => x.task === b)!.to));
        if (t.from > could && t.from + TAIL[i] === s.now) return { task: i, by: t.from - could };
    }
    return undefined;
}
