import type { Must } from '../../../scripts/learn.ts';
import { goes } from './caret.ts';
import { lay, sag, type Box } from './route.ts';

/** Presses the keys one after another, `│` in the text being where the caret is. */
function typed(from: string, ...keys: string[]): string {
    let p = from.indexOf('│');
    let value = from.replace('│', '');
    for (const k of keys) {
        const to = goes(value, p, k);
        const inside = to.text.indexOf('│');
        const text = to.text.replace('│', '');
        value = value.slice(0, to.at) + text + value.slice(to.at);
        p = to.at + (inside < 0 ? text.length : inside);
    }
    return `${value.slice(0, p)}│${value.slice(p)}`;
}

export default function check(must: Must): void {
    const is = (got: string, want: string) => must(got === want, `按键写成了「${got}」，应当是「${want}」`);
    is(typed('│', 'while (│)', 'status()', ';', '\n', 'seek(│);', '1', '\n', 'go();'), 'while (status());\nseek(1);\ngo();│');
    is(typed('│', 'if (│) ', 'want[│]', 'cur', 'return │;', 'cur', '\n'), 'if (want[cur]) return cur;\n│');
    is(typed('│', 'if (│) ', '!', 'want[│]', 'cur', ' && ', 'n'), 'if (!want[cur] && n│) ');
    is(typed('│', 'if (│) ', 'free(│)', 'b', 'k', '+', '+', ';', '\n'), 'if (free(b)) k++;\n│');
    is(typed('│', 'if (│) ', 'k', ' < ', 'len', 'return │;', '-', '1', '\n', 'k'), 'if (k < len) return -1;\nk│');
    is(typed('│', 'if (│) ', 'want[│]', '(│)', 'cur', '+', '1', ')', ' % ', 'n', ' = ', '= '), 'if (want[(cur+1) % n] = = │) ');
    is(typed('│', 'text[│]', 'k', '+', '1', '=', 'x', ';'), 'text[k+1]=x;│');
    is(typed('│', 'x', '=', '1', '0', ';'), 'x=10;│');
    is(typed('│', 'return │;', '(│)', 'a', '+', '1', ')', ' % ', 'n', '\n'), 'return (a+1) % n;\n│');
    is(typed('│', 'write(b, │);', 'text[│]', 'k', '+', '+', '\n', 'return │;', '0'), 'write(b, text[k++]);\nreturn 0│;');
    is(typed('for (│)', 'int ', 'i', ' = ', '0', ';', 'i', ' < ', 'n', ';', 'i', '++', '{│}'), 'for (int i = 0;i < n;i++){│}');
    is(typed('for (int i = 0│; i < n; i++)', ';', ' '), 'for (int i = 0; │ i < n; i++)');
    is(typed('for (int i = 0; i < f(│); i++)', 'n', ')'), 'for (int i = 0; i < f(n)│; i++)');
    is(typed('seek(1│);', ';'), 'seek(1);│');
    is(typed('seek(1│);', '\n'), 'seek(1);\n│');
    is(typed('a[│] = 1;', 'k', ' + ', '1'), 'a[k + 1│] = 1;');
    is(typed('return │;', 'x', ';'), 'return x;│');
    is(typed('x│', '\n', 'break;'), 'x\nbreak;│');
    is(typed('x│ = 1;', '\n'), 'x\n│ = 1;');
    is(typed('while (busy(│));', 'n', 'go();'), 'while (busy(n));go();│');
    is(typed('if (a│) go();', '\n'), 'if (a)\n│ go();');
    is(typed('│', 'for (int i = 0; i < │; i++) ', '1', '0', '{', '\n', 'go();'), 'for (int i = 0; i < 10; i++) {\ngo();│');
    is(typed('│', 'for (int i = 0; i < │; i++) ', 'n', '\n', 'if (│) ', 'x'), 'for (int i = 0; i < n; i++) \nif (x│) ');
    is(typed('│', 'for (int i = 0; i < │; i++) ', 'f(│)', 'n', 'go();'), 'for (int i = 0; i < f(n); i++) go();│');
    is(typed('P(│);', 's', 'if (│) '), 'P(s);if (│) ');

    // Wires: straight across where nothing is in the way, round it where something is.
    const plugs = new Map([
        ['a.out', { x: 80, y: 100, dx: 1, dy: 0 }],
        ['c.in', { x: 260, y: 100, dx: -1, dy: 0 }],
        ['b.out', { x: 210, y: 90, dx: 1, dy: 0 }],
    ]);
    const box = (l: number, t: number, r: number, b: number): Box => ({ l, t, r, b });
    const [first, middle, last] = [box(10, 70, 80, 130), box(130, 60, 210, 140), box(260, 70, 330, 130)];
    const inside = (p: { x: number; y: number }, o: Box) => p.x > o.l + 1 && p.x < o.r - 1 && p.y > o.t + 1 && p.y < o.b - 1;
    const run = (from: string, boxes: Box[]) => lay([{ from, to: 'c.in' }], plugs, boxes, 340, 240).get(`${from}>c.in`)!;
    const crosses = (from: string, boxes: Box[]) => run(from, boxes).dots.some(p => boxes.some(o => inside(p, o)));
    must(run('a.out', [first, last]).d === sag(plugs.get('a.out')!, plugs.get('c.in')!), '中间没有部件，线却绕了路');
    must(!crosses('a.out', [first, middle, last]), '线从中间的部件上穿过');
    must(!inside(run('a.out', [first, middle, last]).word, middle), '线上的字压在部件上');
    must(!crosses('b.out', [first, middle, last]), '相邻部件之间的线穿过了部件');
    const shut = run('a.out', [first, box(130, -20, 210, 260), last]).d;
    must(shut.startsWith('M80.0 100.0') && shut.endsWith('260.0 100.0'), '没有去路时，线应当仍然接到两端');
}
