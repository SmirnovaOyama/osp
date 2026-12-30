/* One CPU goes round everyone at a terminal, a slice each. How long a key
   waits is how many are served before it comes round again. Times in ms. */

export interface Setup {
    /** How many are at a terminal. */
    n: number;
    /** A slice. */
    q: number;
    /** What changing from one to the next takes. */
    s: number;
}

/** From leaving someone to coming back: nobody waits longer. */
export const lap = ({ n, q, s }: Setup) => n * (q + s);
/** How much of the time goes to work, from 0 to 1. */
export const useful = ({ q, s }: Setup) => q / (q + s);

/** How many are served before `me`, the one the CPU is at included. If that's
 *  `me`, their turn began before the key was pressed: it's the whole round. */
export const ahead = (n: number, cpu: number, me: number) => (me - cpu + n) % n || n;
export const wait = (x: Setup, cpu: number, me: number) => ahead(x.n, cpu, me) * (x.q + x.s);

/** How many it has been through, `t` after the key was pressed. */
export const passed = (x: Setup, cpu: number, me: number, t: number) => Math.min(ahead(x.n, cpu, me), Math.floor(t / (x.q + x.s) + 1e-9));

/** As even a square as holds them all. */
export const columns = (n: number) => Math.ceil(Math.sqrt(n));
