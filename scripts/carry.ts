/* Checks that a reader's records get to another device whole. Run by npm run
   check, before every build:
   - whatever the site can write down, it can read again: nothing is left out
     as not being any good;
   - out into a file and back, and out into QR codes and back, they're as they
     were (a code keeps time to the second);
   - each code, drawn as the site draws it and then photographed badly (turned,
     tilted, blurred, half in shadow), is read for what it says;
   - two records put together lose nothing of either, and putting the same in
     twice changes nothing. */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { QUESTIONS } from '../src/data/index.ts';
import { termsOf } from '../src/learn/terms.ts';
import type { Block, ChapterData } from '../src/learn/types.ts';
import { fromCodes, pieceOf, toCodes } from '../src/lib/pack.ts';
import { readQr, type Picture } from '../src/lib/qr.ts';
import { cleanRecords, fromFile, merge, same, second, toFile, type Letter, type Records } from '../src/lib/records.ts';

const problems: string[] = [];
const must = (ok: boolean, says: string) => void (ok || problems.push(says));

/** The same numbers every time, so a failure can be looked into. */
function seeded(seed: number) {
    let a = seed;
    const next = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return { next, between: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)) };
}

const chapters = new Map<number, ChapterData>();
for (let id = 1; id <= 12; id++) chapters.set(id, (await import(`../src/learn/ch${id}/index.ts`)).default);

/** What's marked in a lesson once it's done. */
const isMarked = (b: Block) => typeof b === 'object' && ['pick', 'judge', 'count', 'sort', 'order', 'match', 'cloze', 'think'].some(k => k in b);

/** Someone who has answered `answers` questions and gone through `share` of the lessons: with 1, all there is in them. */
export function someone(seed: number, answers: number, share: number): Records {
    const { next, between } = seeded(seed);
    const mostly = (p: number) => share === 1 || next() < p;
    const letter = () => 'ABCD'[between(0, 3)] as Letter;
    let at = 1_796_000_000_000 + between(0, 9e8);
    const wait = (lo: number, hi: number) => (at += between(lo * 1000, hi * 1000));
    const r: Records = { answers: [], saved: [], exams: [], run: null, learn: { parts: {}, done: {}, checks: {}, solved: {}, exercises: {}, terms: {}, rush: {} } };
    const answer = (n: number, pick: Letter) => r.answers.push({ n, pick, ok: QUESTIONS[n - 1].answer === pick, at });
    for (let i = 0; i < answers; i++) {
        // In order, a sitting of thirty or so at a time, some of them again later.
        wait(4, 90);
        if (next() < 0.03) wait(40_000, 200_000);
        const n = i < QUESTIONS.length ? i + 1 : between(1, QUESTIONS.length);
        answer(n, next() < 0.75 ? QUESTIONS[n - 1].answer : letter());
        if (next() < 0.05 && !r.saved.includes(n)) r.saved.push(n);
    }
    for (let i = 0; i < Math.floor(answers / 100); i++) {
        wait(80_000, 200_000);
        const ids = QUESTIONS.map(q => q.n).filter(() => next() < 0.25);
        const picks = Object.fromEntries(ids.filter(() => next() < 0.95).map(n => [n, letter()]));
        const end = at + between(600_000, 2_400_000);
        r.exams.push({ at, end, ids, picks });
        at = end;
        for (const n of ids) if (picks[n]) answer(n, picks[n]);
    }
    if (answers) r.run = { kind: 'wrong', title: '错题', ids: [3, 9, 77], picks: { 3: 'B' } };
    for (const [id, c] of chapters) {
        c.lessons.forEach((l, i) => {
            if (next() > share) return;
            const key = `${id}.${i + 1}`;
            r.learn.parts[key] = l.parts.length;
            for (const p of l.parts)
                p.body.forEach((b, k) => {
                    if (isMarked(b) && mostly(0.95)) r.learn.checks[`${key}.${p.id}.${k}`] = { ok: next() < 0.7, v: Array.from({ length: between(1, 4) }, () => between(0, 5)) };
                    wait(20, 120);
                });
            r.learn.done[key] = at;
            r.learn.last = key;
        });
        for (const t of termsOf(c)) if (r.learn.done[`${id}.${t.lesson}`] && mostly(0.7)) r.learn.terms[`${id}.${t.name}`] = wait(2, 9);
        c.labs.forEach(l => {
            if (next() >= share) return;
            const each = (l.goals ?? []).map((_, i) => i);
            const shown = each.filter(() => next() < 0.2);
            r.learn.solved[`${id}.${l.id}`] = { goals: each.filter(i => !i || mostly(0.8)), ...(shown.length ? { shown } : {}), ...(next() < 0.3 ? { best: between(1, 200) } : {}) };
        });
        c.exercises.forEach((_, i) => next() < share && (r.learn.exercises[`${id}.${i + 1}`] = { at: wait(60, 400), score: between(0, 3) / 3 }));
        if (next() < share) r.learn.rush[id] = between(20_000, 90_000);
    }
    return r;
}

/** As a code tells it: to the second, and a score to the thousandth. */
const asCoded = (r: Records): Records => {
    const s = (ms: number) => second(ms) * 1000;
    const all = <T>(x: Record<string, T>, f: (v: T) => T) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, f(v)]));
    return {
        ...r,
        answers: r.answers.map(a => ({ ...a, at: s(a.at) })),
        learn: { ...r.learn, done: all(r.learn.done, s), terms: all(r.learn.terms, s), exercises: all(r.learn.exercises, x => ({ at: s(x.at), score: Math.round(x.score * 1000) / 1000 })) },
    };
};
/** Everything in one order throughout, to tell whether two hold the same. */
const inOrder = (x: unknown): unknown =>
    Array.isArray(x)
        ? x.map(inOrder)
        : x && typeof x === 'object'
          ? Object.fromEntries(
                Object.entries(x)
                    .filter(([, v]) => v !== undefined)
                    .sort(([a], [b]) => (a < b ? -1 : 1))
                    .map(([k, v]) => [k, inOrder(v)]),
            )
          : x;
const alike = (a: Records, b: Records) => {
    const [x, y] = [a, b].map(r => JSON.stringify(inOrder({ ...r, saved: [...r.saved].sort() })));
    return x === y;
};

/** The squares of a code, true where dark, from the picture the site draws. */
function squaresOf(value: string | string[]): boolean[][] {
    const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value, level: 'L', marginSize: 0 }));
    const n = Number(/viewBox="0 0 (\d+) /.exec(svg)![1]);
    const out = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
    const path = [...svg.matchAll(/ d="([^"]+)"/g)].pop()![1];
    for (const [, x, y, w] of path.matchAll(/M(\d+)[ ,](\d+) ?h(\d+)v1H\d+z/g)) for (let i = 0; i < Number(w); i++) out[Number(y)][Number(x) + i] = true;
    return out;
}

interface Shot {
    /** How many pixels a square is across. */
    unit: number;
    /** In degrees: about its middle, then away from the camera. */
    turn?: number;
    tilt?: number;
    /** In squares. */
    blur?: number;
    /** How much darker the darkest corner is, and how much each pixel strays. */
    shadow?: number;
    noise?: number;
    /** A lamp's reflection, this many squares across. */
    glare?: number;
}
/** A code lying on a busy desk, as a camera two and a half code widths above it might see it. */
function photo(dark: boolean[][], { unit, turn = 0, tilt = 0, blur = 0, shadow = 0, noise = 0, glare = 0 }: Shot): Picture {
    const n = dark.length;
    const size = Math.ceil(n * unit * 1.5);
    const away = n * 2.5;
    const { next } = seeded(n);
    const [ct, st, cl, sl] = [turn, tilt].flatMap(d => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]);
    /** What's under a point of the picture. */
    const under = (px: number, py: number) => {
        const [ix, iy] = [(px - size / 2) / unit, (py - size / 2) / unit];
        // Where the line of sight meets the code, tilted about its level middle line.
        const y = (iy * away) / (away * cl - iy * sl);
        const x = (ix * (away + y * sl)) / away;
        const [u, v] = [Math.floor(x * ct + y * st + n / 2), Math.floor(-x * st + y * ct + n / 2)];
        if (Math.hypot(u - n * 0.6, v - n * 0.4) < glare / 2) return 255;
        if (dark[v]?.[u]) return 25;
        return Math.min(u, v) >= -4 && Math.max(u, v) < n + 4 ? 235 : (Math.floor(u / 3) * 7 + Math.floor(v / 5) * 13) % 5 ? 150 : 60;
    };
    let grey = new Float32Array(size * size);
    for (let i = 0; i < grey.length; i++) {
        const [x, y] = [i % size, Math.floor(i / size)];
        grey[i] = (under(x + 0.25, y + 0.25) + under(x + 0.75, y + 0.25) + under(x + 0.25, y + 0.75) + under(x + 0.75, y + 0.75)) / 4;
    }
    // Three plain averages, one after another, come very near to a lens out of focus.
    const r = Math.round(blur * unit);
    for (let pass = 0; r && pass < 3; pass++)
        for (const step of [1, size]) {
            const out = new Float32Array(grey.length);
            for (let i = 0; i < out.length; i++) {
                let sum = 0;
                for (let k = -r; k <= r; k++) sum += grey[i + k * step] ?? 150;
                out[i] = sum / (2 * r + 1);
            }
            grey = out;
        }
    const data = new Uint8ClampedArray(grey.length * 4);
    grey.forEach((g, i) => {
        const lit = 1 - shadow * Math.min(1, Math.max(0, (((i % size) + i / size) / size - 0.5)));
        data.fill(g * lit + (next() - 0.5) * 2 * noise, i * 4, i * 4 + 4);
    });
    return { data, width: size, height: size };
}

/* ── run ── */

const link = 'https://example.com/#/import/';
const NOBODY = cleanRecords({});

async function there(who: string, r: Records): Promise<string[]> {
    const at = 1_797_000_000_000;
    must(alike(cleanRecords(JSON.parse(JSON.stringify(r))), r), `${who}：有的记录存下后读不回来`);
    const file = fromFile(toFile(r, at));
    must(!!file && file.at === at && alike(file.records, r), `${who}：文件读回来不一样`);

    const codes = await toCodes(r, at);
    const pieces = codes.map((c, i) => pieceOf(i % 2 ? c : link + c)!);
    must(pieces.every((p, i) => p && p.i === i && p.of === codes.length && p.name === pieces[0].name), `${who}：二维码的编号不对`);
    const back = await fromCodes(pieces[0].name, pieces.map(p => p.digits));
    must(!!back && back.at === at && alike(back.records, asCoded(r)), `${who}：二维码读回来不一样`);

    // Brought back to where it came from, there's nothing new in it, whichever way it went.
    const jumbled = { ...r, learn: { ...r.learn, solved: Object.fromEntries(Object.entries(r.learn.solved).map(([k, l]) => [k, { ...l, goals: [...l.goals].reverse() }])) } };
    for (const own of [r, jumbled]) must([file, back].every(p => p && same(merge(own, p.records), own)), `${who}：导回原处，却多出了东西`);
    must(alike(merge(NOBODY, r), r), `${who}：导进空的浏览器，和原来不一样`);
    return codes;
}

/** Nothing of either is missing from the two put together. */
function kept(who: string, mine: Records, theirs: Records) {
    const all = merge(mine, theirs);
    must(same(merge(all, theirs), all), `${who}：再导一次又变了`);
    const answers = new Set(all.answers.map(a => `${a.n}@${second(a.at)}`));
    for (const r of [mine, theirs]) {
        must(r.answers.every(a => answers.has(`${a.n}@${second(a.at)}`)), `${who}：丢了作答`);
        must(r.saved.every(n => all.saved.includes(n)), `${who}：丢了收藏`);
        must(r.exams.every(e => !e.end || all.exams.some(x => x.at === e.at && x.end === e.end)), `${who}：丢了模拟考`);
        const [a, b] = [r.learn, all.learn];
        must(Object.entries(a.parts).every(([k, n]) => b.parts[k] >= n), `${who}：课文退回去了`);
        must(Object.entries(a.done).every(([k, t]) => second(b.done[k]) <= second(t)), `${who}：丢了学完的课文`);
        must(Object.keys(a.checks).every(k => k in b.checks), `${who}：丢了课文里的题`);
        must(Object.entries(a.solved).every(([k, l]) => l.goals.every(g => b.solved[k].goals.includes(g)) && (l.shown ?? []).every(g => b.solved[k].shown?.includes(g)) && (l.best === undefined || b.solved[k].best! >= l.best)), `${who}：丢了实验任务`);
        must(Object.entries(a.exercises).every(([k, x]) => second(b.exercises[k].at) >= second(x.at)), `${who}：丢了课后习题`);
        must(Object.entries(a.terms).every(([k, t]) => b.terms[k] >= t), `${who}：丢了术语卡`);
        must(Object.entries(a.rush).every(([k, t]) => b.rush[k] <= t), `${who}：快速分类变慢了`);
    }
    must(all.answers.every((a, i) => !i || a.at >= all.answers[i - 1].at), `${who}：作答没有按时间排`);
    must(all.exams.filter(e => !e.end).length <= 1, `${who}：同时在考两场`);
}

const SHOTS: Record<string, Shot> = {
    正对着: { unit: 5 },
    远: { unit: 3 },
    '转 28 度': { unit: 4, turn: 28 },
    倒着: { unit: 4, turn: 183 },
    '斜 25 度': { unit: 4, tilt: 25, turn: 8 },
    有点糊: { unit: 6, blur: 0.17, turn: -6 },
    '半边阴影、噪点': { unit: 4, shadow: 0.7, noise: 25, turn: 4 },
    有反光: { unit: 4, glare: 13, turn: -3 },
};

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
    const people: [string, Records][] = [
        ['刚开始', someone(1, 12, 0.02)],
        ['只学没做', someone(2, 0, 0.3)],
        ['一般', someone(3, 200, 0.12)],
        ['很多', someone(4, 700, 0.5)],
        ['全做完', someone(5, 3000, 1)],
    ];
    const codes = new Map<string, string[]>();
    for (const [who, r] of people) codes.set(who, await there(who, r));
    for (const [a, mine] of people) for (const [b, theirs] of people) if (a !== b) kept(`${a}并入${b}`, mine, theirs);

    // Two exams still being sat, here and there: the one here goes on.
    const sitting = (at: number) => cleanRecords({ exams: [{ at, ids: [1, 2, 3], picks: { 1: 'A' } }] });
    kept('两边都在考', sitting(1.79e12), sitting(1.795e12));

    // What was ticked off before the labs were puzzles isn't taken for a puzzle solved.
    const before = fromFile(JSON.stringify({ version: 1, saved: [1], learn: { labs: { '1.terminals': { goals: [0, 1] } } } }));
    must(!!before && !Object.keys(before.records.learn.solved).length, '旧实验的任务算作了新实验的任务');

    // One digit wrong, whichever it is, and none of it is taken.
    const { name, digits } = pieceOf(codes.get('刚开始')![0])!;
    const wrong = await Promise.all([...digits].map((d, i) => fromCodes(name, [digits.slice(0, i) + ((Number(d) + 1) % 10) + digits.slice(i + 1)])));
    must(wrong.every(p => !p), `错了一位也收下了，第 ${wrong.findIndex(Boolean) + 1} 位`);
    for (const text of ['', 'https://example.com/', '10010000123456789', `${link}abc`, `1${'002'}${'002'}${'0'.repeat(10)}55`]) must(!pieceOf(text), `「${text}」不是记录，却收下了`);
    for (const text of ['', '[]', '{"version":1}', '{"version":9,"saved":[1]}', '{"version":1,"answers":[{"n":999,"pick":"A","at":1}],"learn":{"done":{"__proto__":1}}}']) must(!fromFile(text), `「${text}」不是记录，却收下了`);

    let shots = 0;
    for (const who of ['一般', '很多']) {
        const value = [link, codes.get(who)![0]];
        const dark = squaresOf(value);
        for (const [how, shot] of Object.entries(SHOTS)) {
            must(readQr(photo(dark, shot)) === value.join(''), `${dark.length} 格的二维码，${how}，没有读对`);
            shots++;
        }
    }
    if (problems.length) {
        console.error(`${problems.length} 处问题：`);
        for (const p of problems) console.error(`  ${p}`);
        process.exit(1);
    }
    console.log(`记录的导出导入没有问题：${people.length} 份记录来回都一样，二维码最多 ${Math.max(...[...codes.values()].map(c => c.length))} 张，${shots} 张照片都读得出来`);
}
