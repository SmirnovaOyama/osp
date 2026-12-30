/* LaTeX, as much of it as the site's formulas use: read into a tree here, and
   drawn by components/Tex.tsx. What isn't known is an error, which
   scripts/check.ts and scripts/learn.ts report before a page ever shows it. */

export type Tex =
    /** A letter, a figure, a sign: letters lean unless told otherwise. */
    | { is: 'sym'; text: string; font: 'it' | 'rm' | 'bf' | 'text' }
    /** With the room its kind has round it. */
    | { is: 'op'; text: string; as: 'bin' | 'rel' | 'punct' | 'fn' }
    | { is: 'row'; of: Tex[] }
    | { is: 'frac'; up: Tex; down: Tex }
    | { is: 'script'; base: Tex; up?: Tex; down?: Tex }
    /** A sum and the like, its limits over and under it where there's room. */
    | { is: 'big'; text: string; up?: Tex; down?: Tex }
    | { is: 'fence'; open: string; close: string; of: Tex }
    | { is: 'root'; of: Tex }
    | { is: 'bar'; of: Tex }
    | { is: 'lines'; rows: Tex[][]; cases?: true }
    | { is: 'gap'; em: number };

const SIGNS: Record<string, string> = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', varphi: 'φ', phi: 'φ', omega: 'ω',
};
const UPRIGHT: Record<string, string> = {
    Delta: 'Δ', Gamma: 'Γ', Sigma: 'Σ', Omega: 'Ω', Phi: 'Φ', infty: '∞', emptyset: '∅', varnothing: '∅', ldots: '…', dots: '…', cdots: '⋯', vdots: '⋮', forall: '∀', exists: '∃', neg: '¬', lnot: '¬', prime: '′', top: '⊤', bot: '⊥',
    '%': '%', $: '$', '&': '&', '#': '#', _: '_', '{': '{', '}': '}',
};
const RELATIONS: Record<string, string> = {
    le: '≤', leq: '≤', leqslant: '≤', ge: '≥', geq: '≥', geqslant: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝', ll: '≪', gg: '≫', lt: '<', gt: '>', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supseteq: '⊇', mid: '∣',
    to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', longrightarrow: '⟶', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⇒', iff: '⇔', mapsto: '↦', prec: '≺', succ: '≻',
};
const BINARY: Record<string, string> = { times: '×', div: '÷', cdot: '·', pm: '±', mp: '∓', cup: '∪', cap: '∩', oplus: '⊕', otimes: '⊗', land: '∧', wedge: '∧', lor: '∨', vee: '∨', setminus: '∖', ast: '∗', bmod: 'mod' };
const FUNCTIONS = ['log', 'ln', 'lg', 'max', 'min', 'exp', 'gcd', 'lim', 'sin', 'cos', 'tan', 'Pr'];
const BIG: Record<string, string> = { sum: '∑', prod: '∏', int: '∫', bigcup: '⋃', bigcap: '⋂' };
const GAPS: Record<string, number> = { ',': 0.17, ':': 0.22, ';': 0.28, ' ': 0.25, '!': -0.17, quad: 1, qquad: 2 };
const OPENS: Record<string, string> = { '(': '(', '[': '[', lfloor: '⌊', lceil: '⌈', langle: '⟨', '{': '{', lbrace: '{' };
const CLOSES: Record<string, string> = { ')': ')', ']': ']', rfloor: '⌋', rceil: '⌉', rangle: '⟩', '}': '}', rbrace: '}' };
const HAN = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;

/** A command (without its backslash), one character, a number, or a run of Chinese. */
interface Token {
    cmd?: string;
    text: string;
}

function split(src: string): Token[] {
    const out: Token[] = [];
    const parts = /\\([a-zA-Z]+)\s*|\\([\s\S])|(\d(?:[\d.,]*\d)?)|([\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]+)|\s+|([\s\S])/g;
    for (const m of src.matchAll(parts)) {
        if (m[1] !== undefined || m[2] !== undefined) out.push({ cmd: m[1] ?? m[2], text: m[0] });
        else if (m[0].trim()) out.push({ text: m[0] });
    }
    return out;
}

const row = (of: Tex[]): Tex => (of.length === 1 ? of[0] : { is: 'row', of });

class Reader {
    private i = 0;
    private src: string;
    private tokens: Token[];
    constructor(src: string) {
        this.src = src;
        this.tokens = split(src);
    }
    private fail(why: string): never {
        throw new Error(`${why}：${this.src}`);
    }
    private get now(): Token | undefined {
        return this.tokens[this.i];
    }
    private is = (text: string) => !!this.now && this.now.cmd === undefined && this.now.text === text;
    private isCmd = (...names: string[]) => this.now?.cmd !== undefined && names.includes(this.now.cmd);

    whole(): Tex {
        const all = this.items(() => false);
        if (this.now) this.fail(`多了一个 ${this.now.text}`);
        return row(all);
    }

    /** One after another, up to what `end` says (left there) or the end of the group. */
    private items(end: () => boolean): Tex[] {
        const out: Tex[] = [];
        while (this.now && !end() && !this.is('}') && !this.is('&') && !this.isCmd('\\', 'end', 'right')) out.push(...this.scripts());
        return out;
    }

    /** `{…}`, or the one thing that stands there. */
    private group(): Tex {
        if (!this.now) this.fail('后面少了内容');
        if (!this.is('{')) return row(this.atom());
        this.i++;
        const all = this.items(() => false);
        if (!this.is('}')) this.fail('花括号没配对');
        this.i++;
        return row(all);
    }

    private scripts(): Tex[] {
        const first = this.is('^') || this.is('_') ? [row([])] : this.atom();
        let up: Tex | undefined;
        let down: Tex | undefined;
        for (;;) {
            if (this.isCmd('limits', 'nolimits')) this.i++;
            else if (this.is('^') && !up) (this.i++, (up = this.group()));
            else if (this.is('_') && !down) (this.i++, (down = this.group()));
            else if (this.is("'") && !up) (this.i++, (up = { is: 'sym', text: '′', font: 'rm' }));
            else break;
        }
        if (this.is('^') || this.is('_')) this.fail('同一个地方有两个上标或下标');
        if (!up && !down) return first;
        const base = first[first.length - 1];
        return [...first.slice(0, -1), base.is === 'big' ? { ...base, up, down } : { is: 'script', base, up, down }];
    }

    /** The words inside \text{…}, as they were typed. */
    private words(): string {
        // The tokens have lost their spaces, so it's read again from the source.
        if (!this.is('{')) this.fail('\\text 后面要有花括号');
        const nth = this.tokens.slice(0, this.i).filter(t => t.cmd === undefined && t.text === '{').length;
        let at = -1;
        for (let n = 0, k = 0; k < this.src.length; k++) {
            if (this.src[k] === '\\') k++;
            else if (this.src[k] === '{' && n++ === nth) {
                at = k;
                break;
            }
        }
        const end = this.src.indexOf('}', at);
        if (at < 0 || end < 0) this.fail('花括号没配对');
        while (!this.is('}')) {
            if (!this.now) this.fail('花括号没配对');
            this.i++;
        }
        this.i++;
        return this.src.slice(at + 1, end).replace(/\\([%$&#_{} ])/g, '$1');
    }

    private atom(): Tex[] {
        const t = this.now!;
        const sym = (text: string, font: 'it' | 'rm' | 'bf' | 'text'): Tex[] => [{ is: 'sym', text, font }];
        if (this.is('{')) return [this.group()];
        const open = t.cmd === undefined ? (t.text === '{' ? undefined : OPENS[t.text]) : OPENS[t.cmd];
        if (open) return this.paired(open);
        this.i++;
        if (t.cmd === undefined) {
            if (CLOSES[t.text]) return sym(t.text, 'rm');
            if (/^[a-zA-Z]$/.test(t.text)) return sym(t.text, 'it');
            if (HAN.test(t.text)) return sym(t.text, 'text');
            if (/^[α-ω]$/.test(t.text)) return sym(t.text, 'it');
            if (/^[Α-Ω]$/.test(t.text)) return sym(t.text, 'rm');
            if (/^[=<>:]$/.test(t.text)) return [{ is: 'op', text: t.text, as: 'rel' }];
            if (/^[≤≥≠≈→⇒∈]$/.test(t.text)) return [{ is: 'op', text: t.text, as: 'rel' }];
            if (/^[+\-*×÷·−]$/.test(t.text)) return [{ is: 'op', text: t.text === '-' ? '−' : t.text === '*' ? '∗' : t.text, as: 'bin' }];
            if (/^[,;]$/.test(t.text)) return [{ is: 'op', text: t.text, as: 'punct' }];
            if (/^[\d.,]+$|^[/|!?…∞%]$/.test(t.text)) return sym(t.text, 'rm');
            this.fail(`不认识 ${t.text}`);
        }
        const c = t.cmd;
        if (c in SIGNS) return sym(SIGNS[c], 'it');
        if (c in UPRIGHT) return sym(UPRIGHT[c], 'rm');
        if (c in RELATIONS) return [{ is: 'op', text: RELATIONS[c], as: 'rel' }];
        if (c in BINARY) return [{ is: 'op', text: BINARY[c], as: 'bin' }];
        if (c in BIG) return [{ is: 'big', text: BIG[c] }];
        if (c in GAPS) return [{ is: 'gap', em: GAPS[c] }];
        if (c in CLOSES) return sym(CLOSES[c], 'rm');
        if (FUNCTIONS.includes(c)) return [{ is: 'op', text: c, as: 'fn' }];
        switch (c) {
            case 'frac':
            case 'dfrac':
            case 'tfrac':
                return [{ is: 'frac', up: this.group(), down: this.group() }];
            case 'sqrt':
                return [{ is: 'root', of: this.group() }];
            case 'overline':
            case 'bar':
                return [{ is: 'bar', of: this.group() }];
            case 'text':
            case 'mathrm':
            case 'operatorname':
            case 'texttt':
            case 'mathit':
                return sym(this.words(), 'text');
            // A word that works like a sign: \mathbin{\text{DIV}}.
            case 'mathbin':
                return [{ is: 'op', text: said(this.group()), as: 'bin' }];
            case 'mathbf':
            case 'textbf':
                return sym(this.words(), 'bf');
            case 'left':
                return [this.stretched()];
            case 'begin':
                return [this.lines()];
            case 'displaystyle':
                return [];
        }
        return this.fail(`不认识 \\${c}`);
    }

    /** ( … ) and its like: what's between belongs to it. One that never closes is a sign by itself. */
    private paired(open: string): Tex[] {
        this.i++;
        const back = this.i;
        const of = this.items(() => (this.now!.cmd === undefined ? this.now!.text !== '}' && this.now!.text in CLOSES : this.now!.cmd in CLOSES));
        const end = this.now;
        const close = end && (end.cmd === undefined ? (end.text === '}' ? undefined : CLOSES[end.text]) : CLOSES[end.cmd]);
        if (close) {
            this.i++;
            return [{ is: 'fence', open, close, of: row(of) }];
        }
        this.i = back;
        return [{ is: 'sym', text: open, font: 'rm' }];
    }

    private side(): string {
        const t = this.now;
        if (!t) this.fail('\\left 后面少了括号');
        this.i++;
        const all: Record<string, string> = { ...OPENS, ...CLOSES, '.': '', '|': '|', vert: '|', lvert: '|', rvert: '|' };
        const said = all[t.cmd ?? t.text];
        if (said === undefined) this.fail(`\\left 不认识 ${t.text}`);
        return said;
    }
    private stretched(): Tex {
        const open = this.side();
        const of = this.items(() => false);
        if (!this.isCmd('right')) this.fail('\\left 没有配对的 \\right');
        this.i++;
        return { is: 'fence', open, close: this.side(), of: row(of) };
    }

    private lines(): Tex {
        const name = this.words();
        if (!['aligned', 'cases', 'gathered'].includes(name)) this.fail(`不认识 \\begin{${name}}`);
        const rows: Tex[][] = [[]];
        while (!this.isCmd('end')) {
            if (!this.now) this.fail(`\\begin{${name}} 没有结束`);
            rows[rows.length - 1].push(row(this.items(() => false)));
            if (this.is('&')) this.i++;
            else if (this.isCmd('\\')) (this.i++, rows.push([]));
            else if (!this.isCmd('end')) this.fail('花括号没配对');
        }
        this.i++;
        if (this.words() !== name) this.fail(`\\begin{${name}} 和 \\end 对不上`);
        const own = rows.filter(r => r.some(c => c.is !== 'row' || c.of.length));
        return name === 'cases' ? { is: 'lines', rows: own, cases: true } : { is: 'lines', rows: own };
    }
}

const done = new Map<string, Tex>();
/** The tree of a formula. Throws on what isn't known. */
export function readTex(src: string): Tex {
    let t = done.get(src);
    if (!t) done.set(src, (t = new Reader(src).whole()));
    return t;
}

/** The formula in one line of plain characters, for a search or a voice. */
export function said(t: Tex): string {
    const inner = (x: Tex) => said(x);
    const held = (x: Tex) => (x.is === 'row' && x.of.length > 1 ? `(${said(x)})` : said(x));
    switch (t.is) {
        case 'sym':
            return t.text;
        case 'op':
            return t.as === 'punct' ? `${t.text} ` : t.as === 'fn' ? `${t.text} ` : ` ${t.text} `;
        case 'row':
            return t.of.map(inner).join('');
        case 'frac':
            return `${held(t.up)} / ${held(t.down)}`;
        case 'script':
            return `${inner(t.base)}${t.down ? `_${held(t.down)}` : ''}${t.up ? `^${held(t.up)}` : ''}`;
        case 'big':
            return `${t.text}${t.down ? `_${held(t.down)}` : ''}${t.up ? `^${held(t.up)}` : ''} `;
        case 'fence':
            return `${t.open}${inner(t.of)}${t.close}`;
        case 'root':
            return `√${held(t.of)}`;
        case 'bar':
            return inner(t.of);
        case 'lines':
            return t.rows.map(r => r.map(inner).join(' ')).join('；');
        case 'gap':
            return t.em > 0 ? ' ' : '';
    }
}

/** What's wrong with a formula, if anything is. */
export function texFault(src: string): string | undefined {
    try {
        readTex(src);
        // A name of several letters leans letter by letter unless it's said to be one.
        const loose = src.replace(/\\(text|mathrm|operatorname|mathbf|textbf|texttt|mathit|begin|end)\s*\{[^}]*\}/g, ' ').replace(/\\[a-zA-Z]+/g, ' ');
        const word = loose.match(/[a-zA-Z]{3,}/);
        return word ? `多个字母的名字写成 \\text{${word[0]}}：${src}` : undefined;
    } catch (e) {
        return (e as Error).message;
    }
}

/** A paragraph that is one formula, on a line of its own: $$ … $$. */
export const texLine = (text: string) => text.match(/^\$\$([\s\S]+)\$\$$/)?.[1];
