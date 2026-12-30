/* A chapter's words with every formula back in plain characters
   ($2^{10} \\times 4$ is 2^{10} × 4), for a check.ts that looks for what it
   worked out in what was written. */

const BACK: [RegExp, string][] = [
    [/\\,\\text\{([^}]*)\}/g, ' $1'],
    [/\\(?:text|mathrm)\{([^}]*)\}/g, '$1'],
    [/\\times(?![a-z])/g, '×'],
    [/\\to(?![a-z])/g, '→'],
    [/\\div(?![a-z])/g, '÷'],
    [/\\cdot(?![a-z])/g, '·'],
    [/\\le(?![a-z])/g, '≤'],
    [/\\ge(?![a-z])/g, '≥'],
    [/\\ne(?![a-z])/g, '≠'],
    [/\\approx(?![a-z])/g, '≈'],
    [/\\bmod(?![a-z])/g, 'mod'],
    [/\\ldots ?/g, '…'],
    [/\\lceil ?/g, '⌈'],
    [/ ?\\rceil/g, '⌉'],
    [/\\lfloor ?/g, '⌊'],
    [/ ?\\rfloor/g, '⌋'],
    [/\\([%{}])/g, '$1'],
    [/\\([a-zA-Z]+)/g, '$1'],
    [/(^|[(= ])-(?=[\d( ])/g, '$1−'],
];
const back = (f: string) => BACK.reduce((s, [from, to]) => s.replace(from, to), f);

export function flat<T>(x: T): T {
    if (typeof x === 'string') return x.replace(/\$\$?([^$]+)\$\$?/g, (_, f: string) => back(f)) as T;
    if (Array.isArray(x)) return x.map(flat) as T;
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, flat(v)])) as T;
    return x;
}
