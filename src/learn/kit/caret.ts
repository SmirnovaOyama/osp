/* Where the text of a pressed key goes. A key such as `while (│)` leaves the
   caret inside its brackets; whoever types would step out of them, and whoever
   only presses keys can't. So what can't be meant for the inside goes behind. */

/** Words that begin a statement, and so never stand inside brackets. */
const BEGINS = new Set(['if', 'else', 'while', 'do', 'for', 'break', 'continue', 'return']);

/** The brackets that are open at the end of `line`, the innermost last: whether each holds an index or the arguments of a call. */
function open(line: string): boolean[] {
    const all: boolean[] = [];
    for (const m of line.matchAll(/([A-Za-z_]\w*)?\s*([([])|[)\]]/g)) {
        if (m[2]) all.push(m[2] === '[' || (!!m[1] && !BEGINS.has(m[1])));
        else all.pop();
    }
    return all;
}

/** Where the keys write before anybody has touched the code: on its first empty line. Where it ends with a
 *  brace nothing can be written behind it, so then it's before the first statement inside the first braces. */
export function home(value: string): number {
    const blank = /^[ \t]*$/m.exec(value);
    if (blank) return blank.index + blank[0].length;
    const inside = /\}\s*$/.test(value) ? /\{[ \t]*\n[ \t]*/.exec(value) : null;
    return inside ? inside.index + inside[0].length : value.length;
}

/** What the key `text` puts in, and where, with the caret at `p`. */
export function goes(value: string, p: number, text: string): { at: number; text: string } {
    const line = value.slice(value.lastIndexOf('\n', p - 1) + 1, p);
    const stop = value.indexOf('\n', p);
    const end = stop < 0 ? value.length : stop;
    const rest = value.slice(p, end);
    const key = text.trim();
    const word = /^[A-Za-z_]\w*/.exec(key)?.[0];
    const whole = key[0] === '{' || key.replace('│', '').endsWith(';') || (word !== undefined && BEGINS.has(word));
    /** Put in at `at`. A statement keeps a space from what stands behind it already. */
    const into = (at: number) => {
        const by = whole && value[at] === ' ' && /[;)]/.test(value[at - 1] ?? '') && value.slice(at, end).trim() ? at + 1 : at;
        if (!whole || !/[\w(*&!+-]/.test(value.slice(by, end)[0] ?? '')) return { at: by, text };
        const bare = text.trimEnd();
        return { at: by, text: `${bare}${/[;}]$/.test(bare) && !bare.includes('│') ? '│' : ''} ` };
    };
    const here = into(p);
    // A bracket that is there already is stepped over, as every editor does.
    if ((key === ')' || key === ']') && rest[0] === key) return { at: p + 1, text: '' };

    const shut = /^[)\]]*/.exec(rest)![0].length;
    const ended = rest[shut] === ';';
    /** Behind what closes here, and behind the `;` after it. */
    const past = p + shut + (ended ? 1 : 0);
    const last = !value.slice(past, end).trim();
    /** Behind the bracket that closes all that's open here. A new line, or a statement, is never meant for the inside. */
    const out = (() => {
        let deep = open(line).length;
        for (let i = 0; deep && i < rest.length; i++) {
            if ('(['.includes(rest[i])) deep++;
            else if (')]'.includes(rest[i]) && !--deep) {
                const at = p + i + (rest[i + 1] === ';' ? 2 : 1);
                return into(value.slice(at, end).trim() ? at : end);
            }
        }
        return undefined;
    })();
    if (text === '\n') return last ? { at: end, text } : out ?? here;

    // Comparing and assigning is done with what a call or an index gives, not inside it.
    if (/^(?:[<>=]=?|!=|&&|\|\|)$/.test(key)) {
        const around = open(line);
        let by = 0;
        while (by < shut && around.pop()) by++;
        return { at: p + by, text };
    }
    // Between the brackets of a `for` stand two `;`.
    const round = /\bfor\s*\((?:[^()]|\([^()]*\))*$/.exec(line)?.[0];
    const within = round !== undefined && (round.match(/;/g)?.length ?? 0) < 2;
    if (key === ';') {
        if (within) return rest[0] === ';' ? { at: p + 1, text: '' } : here;
        return { at: past, text: ended ? '' : text };
    }
    // A name can't follow a name, or what a call gave: it begins the next statement.
    const next = word !== undefined && shut > 0 && /[\w)\]]$/.test(line);
    if (whole && out) return out;
    return (whole || next) && !within ? into(last ? end : past) : here;
}
