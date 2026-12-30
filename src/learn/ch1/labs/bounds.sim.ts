/* A strip of memory with one character at each address, and the two registers
   that fence in whoever is running. Both ends count: the lower bound is the
   first address it may use, the upper bound the last. */

export interface Owner {
    name: string;
    k?: number;
    from: number;
    text: string;
}
export type Bounds = readonly [low: number, high: number];

export const OWNERS: readonly Owner[] = [
    { name: '系统', k: 2, from: 0, text: '调度程序' },
    { name: '甲', k: 1, from: 4, text: '桃红复含宿雨' },
    { name: '乙', k: 3, from: 10, text: '柳绿更带朝烟' },
    { name: '空闲', from: 16, text: '   ' },
];
export const [SYSTEM, A, B, FREE] = OWNERS;
export const FRESH: readonly string[] = OWNERS.flatMap(o => [...o.text]);
export const SIZE = FRESH.length;

export const last = (o: Owner) => o.from + o.text.length - 1;
export const own = (o: Owner): Bounds => [o.from, last(o)];
export const ownerOf = (at: number) => OWNERS.find(o => at >= o.from && at <= last(o))!;
export const says = (cells: readonly string[], o: Owner) => cells.slice(o.from, last(o) + 1).join('');
export const inside = (at: number, [low, high]: Bounds) => low <= at && at <= high;

export type Outcome = 'trap' | 'own' | 'free' | 'same' | 'harm' | 'dead';

/** One write by `who`. Without `bounds` nobody looks at the address. */
export function write(cells: readonly string[], who: Owner, at: number, char: string, bounds?: Bounds): { cells: readonly string[]; outcome: Outcome } {
    if (bounds && !inside(at, bounds)) return { cells, outcome: 'trap' };
    const whose = ownerOf(at);
    const after = cells.map((c, i) => (i === at ? char : c));
    if (whose === who) return { cells: after, outcome: 'own' };
    if (cells[at] === char) return { cells, outcome: 'same' };
    return { cells: after, outcome: whose === SYSTEM ? 'dead' : whose === FREE ? 'free' : 'harm' };
}

/** `who` reads its own data from the first character to the last, or up to
 *  the address (`trap`) it's stopped at. */
export function readOut(who: Owner, bounds?: Bounds): { reads: number[]; trap?: number } {
    const reads: number[] = [];
    for (let at = who.from; at <= last(who); at++) {
        if (bounds && !inside(at, bounds)) return { reads, trap: at };
        reads.push(at);
    }
    return { reads };
}

/** Whoever else the fence takes in. */
export const alsoIn = (who: Owner, [low, high]: Bounds) => OWNERS.filter(o => o !== who && o.from <= high && last(o) >= low);
