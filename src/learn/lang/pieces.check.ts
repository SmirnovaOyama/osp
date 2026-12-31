import type { Must } from '../../../scripts/learn.ts';
import { HOLE, parse, type Expr } from './parse.ts';
import { inShort, nextHole, reads, sentence, type Speech, type Word } from './phrases.ts';
import { apart, change, copyOf, find, givenBy, inSight, insert, move, numbered, numberedLines, part, put, rows, say, stock, together, values, type Piece } from './pieces.ts';

/* Programs taken apart and put together again, checked: node scripts/learn.ts kit */

export default function check(must: Must): void {
    const is = (what: string, got: unknown, want: unknown) => {
        const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
        must(g === w, `积木 ${what}：得到 ${g}，应当是 ${w}`);
    };
    /** What a program does, whatever it's laid out like. */
    const plain = (x: unknown): unknown =>
        Array.isArray(x) ? x.map(plain) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).flatMap(([k, v]) => (k === 'line' || k === 'id' || v === undefined ? [] : [[k, plain(v)]]))) : x;
    const again = (text: string, tail = false) => together(apart(text, tail), tail).text;

    /* the text is the same whichever way it's looked at, and so is what it does: one piece to a line */
    const PROGRAMS: Record<string, string> = {
        steps: 'out = creat("备份");\nn = read(in);\nwhile (n > 0) {\n  write(out, n);\n  n = read(in);\n}',
        counting: 'for (int i = 0; i < n; i++)\n  if (key[i])\n    return i;\nreturn -1;',
        nested: 'for (int k = 0; k < n; k++)\n  for (int i = 0; i < n; i++)\n    if (!done[i]) {\n      int x = 1;\n      for (int j = 0; j < m; j++)\n        if (need[i][j] > free[j])\n          x = 0;\n      if (x == 1)\n        done[i] = true;\n    }',
        choices: 'if (a == 0)\n  b = 1;\nelse if (a == 1)\n  b = 2;\nelse {\n  b = 3;\n  c = 4;\n}',
        waiting: 'flag[0] = 1;\nturn = 1;\nwhile (flag[1] && turn == 1);\nenter();',
        after: 'do {\n  i++;\n  j -= 2;\n} while (i < 5);',
        given: '/* 说明 */\nint head = 0;\n// 一行\nwhile (1) {\n  if (head == 3)\n    break;\n  continue;\n}',
        functions: 'int one(int a, int b) {\n  return (a + b) * 2 - (a - (b - 1));\n}\nvoid two() {\n  one(1, 2);\n}',
        bits: 'return (p & 4095) + (p >> 12 << 4) | ~a;',
        pick: 'x = a > b ? a : b;\ny = -(-a);',
        lists: 'int a[3] = {1, 2, 3};\nint w[5];\nint *p = &a;',
    };
    for (const [name, text] of Object.entries(PROGRAMS)) {
        is(name, again(text), text);
        is(`${name}的意义`, plain(parse(again(text))), plain(parse(text)));
    }
    // Written anyhow, it comes out in order, and means what it did.
    const LOOSE = ['if(a){if(b)c=1;}else d=2;', 'while(a)if(b)c=1;else d=2;', 'for(;;){a++;}', 'if (a) { for (;;) if (b) c = 1; } else d = 2;', 'int a=1,b=2;a=b=3;', 'a=1;;{b=2;{c=3;}}', 'do a++; while(a<3);', 'if(a){}else{}', 'while(a){}'];
    for (const text of LOOSE) {
        const once = again(text);
        is(`「${text}」第二次`, again(once), once);
    }
    is('else 归属', plain(apart(again(LOOSE[0]))), plain(apart(LOOSE[0])));
    is('循环中的 else', plain(apart(again(LOOSE[3]))), plain(apart(LOOSE[3])));
    is('未写完的函数', again('int f(int a) {\n  return a;', true), 'int f(int a) {\n  return a;');
    is('行号', [...together(apart(PROGRAMS.steps)).lines.values()], [1, 2, 3, 4, 5]);

    /* one taken hold of */
    const text = (all: readonly Piece[]) => together(all).text.replace(/\n\s*/g, ' ');
    const all = apart('a = 1;\nwhile (b) {\n  c = 2;\n  d = 3;\n}\ne = 4;');
    const [a, loop, e] = all;
    const [c, d] = (loop as { a: Piece[] }).a;
    is('移入循环', text(move(all, a.id, { of: loop.id, part: 'a', i: 1 })), 'while (b) { c = 2; a = 1; d = 3; } e = 4;');
    is('移出循环', text(move(all, d.id, { of: 0, part: 'a', i: 0 })), 'd = 3; a = 1; while (b) c = 2; e = 4;');
    is('同处移动', text(move(all, a.id, { of: 0, part: 'a', i: 3 })), 'while (b) { c = 2; d = 3; } e = 4; a = 1;');
    is('不能放入自身', text(move(all, loop.id, { of: loop.id, part: 'a', i: 0 })), text(all));
    is('删除', text(change(all, loop.id, () => [])), 'a = 1; e = 4;');
    is('空的循环', text(change(change(all, c.id, () => []), d.id, () => [])), 'a = 1; while (b) { } e = 4;');
    const wait = apart('while (b);');
    is('等待成为循环', text(insert(wait, { of: wait[0].id, part: 'a', i: 0 }, apart('c = 1;'))), 'while (b) c = 1;');
    is('寻找', [find(all, d.id)?.k, find(all, e.id)?.line, find(all, 1e9)], ['do', 6, null]);
    is('改一处', text([put(a, ['e', 'v'], { k: 'num', v: 9, line: 1 })]), 'a = 9;');
    is('取一处', (part(a, ['e', 'to']) as { name: string }).name, 'a');

    /* how they stand under one another */
    const look = (code: string) => rows(apart(code)).map(r => `${r.part}${r.arms.length}${r.arms.map(x => (x.loop ? 'o' : 'i')).join('')}`);
    is('行', look('while (a) {\n  if (b) c = 1;\n  else d = 2;\n}'), ['head0', 'head1o', 'whole2oi', 'else1o', 'whole2oi', 'foot1o', 'foot0']);
    is('空处', look('if (a) {}\nelse {}'), ['head0', 'mouth1i', 'else0', 'mouth1i', 'foot0']);
    is('等待占一行', look('while (a);'), ['whole0']);
    const LONG = 'int f(int a) {\n  if (a) return 1;\n  while (a) {\n    a--;\n  }\n  return 0;\n}';
    is('积木的编号', [...numbered(apart(LONG)).values()], [1, 2, 3, 4, 5]);
    is('各行所属的积木', numberedLines(LONG), [0, 1, 3, 4, 4, 5, 5]);

    /* names */
    const names = apart('int a = 1;\nfor (int i = 0; i < 3; i++) {\n  int b = i;\n  c = b;\n}\nint d = 2;');
    const inner = (names[1] as { a: Piece[] }).a;
    is('可见的名称', [inSight(names, inner[1].id), inSight(names, inner[0].id), inSight(names, { of: 0, part: 'a', i: 2 }), inSight(names, { of: 0, part: 'a', i: 3 })], [['a', 'i', 'b'], ['a', 'i'], ['a'], ['a', 'd']]);
    is('给出的名称', givenBy(['int n = 5;', 'int next(int cur) {']), ['n', 'cur']);
    const [step] = stock(['int']).pieces;
    is('不重名', [text([copyOf(step, [], { of: 0, part: 'a', i: 0 })]), text([copyOf(step, [], { of: 0, part: 'a', i: 0 }, ['k', 'i'])])], [`int k = ${HOLE};`, `int j = ${HOLE};`]);

    /* what the keys come to */
    const { pieces, values: given } = stock(['while (│)', 'if', 'else', 'for', 'return', 'read(│)', 'read(│);', '=', '++', '+=', 'mark', '(', ';', '"备份"', 'break;', 'return -1;', 'done[│]', 'bool']);
    is('选取区的积木', pieces.map(p => text([p])), [`while (${HOLE}) { }`, `if (${HOLE}) { }`, `if (${HOLE}) { } else { }`, `for (int i = 0; i < ${HOLE}; i++) { }`, `return ${HOLE};`, `read(${HOLE});`, `${HOLE} = ${HOLE};`, `${HOLE}++;`, `${HOLE} += ${HOLE};`, 'break;', 'return -1;', `bool k = ${HOLE};`]);
    is('选取区的值', given.map(v => v.k), ['call', 'var', 'str', 'at']);

    /* how they read */
    const spoken = (words: readonly Word[]) => words.map(w => (typeof w === 'string' ? w : `〔${w.path.join('.')}〕`)).join('');
    const says: Speech['says'] = { 'read;': '读取 ① 一次', '=read': '从 ② 读出 ① KB', 'exit(1);': '以失败结束', left: '进程 ① 的剩余时间', n: '个数', return: '选择 ①', 'return -1;': '不选择', 'next{': '进程 ① 之后' };
    const read = (code: string) => apart(code).map(p => spoken(reads(p, says).head));
    is('读法', read('read(in);\nn = read(in);\nexit(1);\nreturn n;\nreturn -1;\nwhile (n);\nbreak;'), ['读取〔e.args.0〕一次', '从〔e.v.args.0〕读出〔e.to〕KB', '以失败结束', '选择〔v〕', '不选择', '当〔if〕时一直等待', '跳出重复']);
    is('计数的读法', read('for (int i = 0; i < n; i++) {}\nfor (int i = 9; i > 0; i -= 2) {}\nfor (;;) {}'), ['〔init.all.0.name〕从〔init.all.0.init〕起，当〔if〕时重复，每次加〔next.v〕', '〔init.all.0.name〕从〔init.all.0.init〕起，当〔if〕时重复，每次减〔next.v〕', '一直重复']);
    // A sum may go by a name of its own, whatever stands in its gap; and it's among the values to be had.
    const parts = (code: string) => part(apart(`${code};`)[0], ['e']) as Expr;
    const round = { cur: '当前', '(cur + │) % n': '当前之后第 ① 个', '(cur + 1) % n': '下一个' };
    is('有名称的算式', ['(cur + i) % n', '(cur + 2 * i) % n', '(cur + 1) % n', '(cur - i) % n'].map(c => spoken(sentence(parts(c), ['v'], round))), ['当前之后第〔v.a.b〕个', '当前之后第〔v.a.b〕个', '下一个', '〔v.a〕〔v.op〕〔v.b〕的余数']);
    is('算式可以选取', stock(['(cur + │) % n', '(│)', '(cur + 1) % n']).values.map(e => say(e)), [`(cur + ${HOLE}) % n`, '(cur + 1) % n']);
    is('计数的短写', apart('for (int i = 0; i < n; i++) {}\nfor (int i = 9; i > 0; i -= 2) {}').map(p => spoken(inShort(p, says))), ['i 逐次加 1，重复', 'i 逐次减 2，重复']);
    is('函数的读法', spoken(reads(apart('int next(int cur) {\n  return cur;\n}')[0], says).head), '进程 cur 之后');

    /* what's still open in it */
    const [empty] = apart(`if (${HOLE} > ${HOLE}) read(${HOLE});`);
    is('空处的次序', [nextHole(empty), nextHole(empty, ['if', 'a']), nextHole(empty, ['if', 'b'])], [['if', 'a'], ['if', 'b'], ['if', 'a']]);
    is('没有空处', nextHole(apart('a = 1;')[0]) ?? null, null);
    is('一块中的值', values(apart('a[i] = b + f(c, 2);')[0]).map(v => v.path.join('.')), ['e', 'e.to', 'e.to.i', 'e.v', 'e.v.a', 'e.v.b', 'e.v.b.args.0', 'e.v.b.args.1']);
}
