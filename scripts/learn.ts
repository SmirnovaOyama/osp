/* Checks the learning module. Run by npm run check, before every build, or for
   some chapters: node scripts/learn.ts 3 4
   - every lesson, lab, exercise and card is whole, and points at things that
     are there;
   - every question has its answer among its options, once;
   - the words keep to one way of writing, and fit where they're put;
   - every level of a lab has its answer, with the reasons (labs/<name>.key.ts),
     and a way that leads there a step at a time (labs/<name>.guide.ts);
   - a chapter's own check.ts, and one beside a lab (labs/<name>.check.ts),
     work the numbers out again. */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { QUESTIONS } from '../src/data/index.ts';
import type { Block as Figure } from '../src/data/types.ts';
import { OUTLINE } from '../src/learn/outline.ts';
import { termsIn } from '../src/learn/terms.ts';
import { readTex, said, texFault } from '../src/lib/tex.ts';
import type { Ask, Block, ChapterData, Choice, Cloze, Count, Drawing, Flow, GuideStep, Judge, Key, Match, Order, Rush, Sort, Think } from '../src/learn/types.ts';

/** Notes a problem unless `ok`. */
export type Must = (ok: boolean, says: string) => void;

const root = new URL('../', import.meta.url);
const problems: string[] = [];
const gaps: string[] = [];

/* ── words ── */

/** Words that may not appear, one a line, as expressions; kept out of the repository. */
const NEVER = ['local/words.txt', 'local/learn/never.txt']
    .filter(f => existsSync(new URL(f, root)))
    .flatMap(f => readFileSync(new URL(f, root), 'utf8').split('\n'))
    .map(w => w.trim())
    .filter(Boolean)
    .map(w => new RegExp(w, 'i'));

const HAN = '[\\u4e00-\\u9fff]';
const HALF = new RegExp(`${HAN}\\s?[,;:?!](?!\\d)|[,;:?!]${HAN}|${HAN}\\(|\\)${HAN}|\\(${HAN}|${HAN}\\)`);
const TIGHT = new RegExp(`${HAN}[A-Za-z0-9]|[A-Za-z0-9%]${HAN}`);

const MARKS = /`([^`]+)`|\*\*([^*]+)\*\*|\^\{([^}]+)\}|_\{([^}]+)\}|\[\[([^|\]]+)\|((?:[^\]]|\](?!\]))+)\]\]/g;
const FORMULA = /\$\$?([^$]+)\$\$?/g;
/** The words as they're read: marks taken off, code made a plain word. */
const read = (t: string) => t.replace(FORMULA, 'x').replace(MARKS, (_, code, bold, up, down, term) => (code !== undefined ? '`' : (bold ?? up ?? down ?? term)));
/** How wide it is set: one for a Chinese character, about half for a letter. */
export const wide = (t: string) => [...read(t.replace(/`([^`]+)`/g, '$1').replace(FORMULA, (_, f: string) => (texFault(f) ? f : said(readTex(f)))))].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0);

function words(at: string, text: string, { terms = false, code = false } = {}) {
    const must: Must = (ok, says) => void (ok || problems.push(`${at}：${says}`));
    must(typeof text === 'string' && !!text.trim(), '是空的');
    if (typeof text !== 'string') return;
    for (const w of NEVER) {
        const m = text.match(w);
        must(!m, `有不能出现的字「${m?.[0]}」：${around(text, m?.index)}`);
    }
    if (code) return;
    const outside = text.replace(/`[^`]+`/g, '');
    for (const [, f] of outside.matchAll(FORMULA)) must(!texFault(f), `公式：${texFault(f)}`);
    const loose = outside.replace(FORMULA, '');
    must(!/\$/.test(loose), `$ 没配对：${text.slice(0, 40)}`);
    must(!/[\^_]\{/.test(loose), `上下标写进公式 $…$：${around(loose, loose.search(/[\^_]\{/))}`);
    const sum = loose.match(/[\d)](?: ?[=≤≥≈] ?| [×÷] )[\d(]/);
    must(!sum, `算式写进公式 $…$：${around(loose, sum?.index)}`);
    const own = [...text.matchAll(MARKS)];
    if (!terms) must(!own.some(m => m[5] !== undefined), `术语 [[…]] 只能放在课文的段落、要点里：${around(text, text.indexOf('[['))}`);
    const said = [text.replace(MARKS, ''), ...own.map(m => m[2] ?? m[5] ?? ''), ...own.map(m => m[6] ?? '')].filter(Boolean);
    must(!/`|\*\*|\[\[|\]\]|\^\{|_\{/.test(said[0] ?? ''), `记号没配对：${text.slice(0, 40)}`);
    for (const s of [read(text), ...own.map(m => m[6] ?? '').filter(Boolean)]) {
        const half = s.match(HALF);
        must(!half, `半角标点：${around(s, half?.index)}`);
        const tight = s.match(TIGHT);
        must(!tight, `中文和英文、数字之间缺空格：${around(s, tight?.index)}`);
        must(!/！|!$/.test(s), `有感叹号：${around(s, s.search(/！|!$/))}`);
        must(!/\p{Extended_Pictographic}/u.test(s), `有表情符号：${s.slice(0, 30)}`);
        must(!/^\s*(#|- |\d+\. )/.test(s), `像 Markdown：${s.slice(0, 30)}`);
        must(!/\s$|^\s| {2}/.test(s), `多了空格：${s.slice(0, 30)}`);
    }
}
const around = (t: string, i = 0) => `…${t.slice(Math.max(0, i - 10), i + 14)}…`;

/** The answer isn't told in the question's own words. */
const long = (at: string, name: string, text: string, most: number) => {
    if (wide(text) > most) problems.push(`${at}：${name}太长（${Math.ceil(wide(text))}，最多 ${most}）：${text}`);
};
const once = (list: readonly string[]) => new Set(list.map(x => x.replace(/\s/g, ''))).size === list.length;

/* ── blocks ── */

const PLAY = ['lab', 'flow', 'pick', 'judge', 'count', 'sort', 'order', 'match', 'cloze', 'think'];
export const isPlay = (b: Block) => typeof b === 'object' && PLAY.some(k => k in b);

const WAYS = {
    pick(at: string, q: Choice) {
        words(`${at} 问题`, q.ask);
        q.options.forEach((o, i) => words(`${at} 选项 ${i + 1}`, o));
        const right = [q.answer].flat();
        say(at, q.options.length >= 2 && q.options.length <= 7, `有 ${q.options.length} 个选项`);
        say(at, once(q.options), '有重复的选项');
        say(at, right.length > 0 && right.every(a => Number.isInteger(a) && a >= 0 && a < q.options.length) && new Set(right).size === right.length, `答案 ${JSON.stringify(q.answer)} 不在选项里`);
        why(at, q.why);
    },
    judge(at: string, q: Judge) {
        words(`${at} 陈述`, q.ask);
        say(at, typeof q.holds === 'boolean', '没说对不对');
        why(at, q.why);
    },
    count(at: string, q: Count) {
        words(`${at} 问题`, q.ask);
        say(at, q.fields.length > 0 && q.fields.length <= 8, `有 ${q.fields.length} 个空`);
        say(at, once(q.fields.map(f => f.name)), '有两个空同名');
        for (const f of q.fields) {
            words(`${at} 空的名字`, f.name);
            long(at, '空的名字', f.name, 18);
            say(at, Number.isFinite(f.answer), `「${f.name}」的答案不是数`);
            say(at, f.near === undefined || (f.near > 0 && f.near < Math.max(1, Math.abs(f.answer))), `「${f.name}」的误差范围不对`);
        }
        why(at, q.why);
    },
    sort(at: string, q: Sort) {
        words(`${at} 问题`, q.ask);
        bins(at, q.bins, q.items, 4, 14, 16);
        for (const i of q.items) if (i[2]) words(`${at} 「${i[0]}」的理由`, i[2]);
    },
    order(at: string, q: Order) {
        words(`${at} 问题`, q.ask);
        say(at, q.steps.length >= 3 && q.steps.length <= 9, `有 ${q.steps.length} 步`);
        say(at, once(q.steps), '有重复的步骤');
        q.steps.forEach(s => (words(`${at} 步骤`, s), long(at, '步骤', s, 40)));
        if (q.why) words(`${at} 理由`, q.why);
    },
    match(at: string, q: Match) {
        words(`${at} 问题`, q.ask);
        say(at, q.pairs.length >= 3 && q.pairs.length <= 7, `有 ${q.pairs.length} 对`);
        say(at, once(q.pairs.map(p => p[0])) && once(q.pairs.map(p => p[1])), '左边或右边有重复');
        q.pairs.flat().forEach(s => (words(`${at} 一头`, s), long(at, '一头', s, 20)));
        if (q.why) words(`${at} 理由`, q.why);
    },
    cloze(at: string, q: Cloze) {
        words(`${at} 问题`, q.ask);
        const gaps = [...q.code.matchAll(/\{\{(.*?)\}\}/g)].map(m => m[1].split('|').map(x => x.trim()));
        say(at, gaps.length > 0 && gaps.length <= 12, `有 ${gaps.length} 个空`);
        say(at, gaps.every(g => g.every(Boolean)), '有个空里是空的（空里不能有 ||）');
        say(at, !/\{\{|\}\}/.test(q.code.replace(/\{\{.*?\}\}/g, '')), '花括号没配对');
        say(at, !(q.also ?? []).some(a => gaps.some(g => g.includes(a.trim()))), `干扰项里有正确答案：${q.also}`);
        for (const l of q.code.split('\n')) if (wide(l.replace(/\{\{|\}\}/g, '')) / 0.55 > 46) problems.push(`${at}：这一行太长，手机放不下：${l}`);
        words(`${at} 代码`, q.code, { code: true });
        if (q.why) why(at, q.why);
    },
    think(at: string, q: Think) {
        words(`${at} 问题`, q.ask);
        why(at, q.say);
    },
    flow(at: string, f: Flow) {
        words(`${at} 名字`, f.name);
        const ids = f.nodes.map(n => n.id);
        const has = (id: string) => ids.includes(id);
        say(at, once(ids), '框的 id 重复');
        say(at, f.h >= 100 && f.h <= 400, `高 ${f.h}`);
        say(at, f.steps.length >= 2 && f.steps.length <= 16, `有 ${f.steps.length} 步`);
        for (const n of f.nodes) {
            words(`${at} 框 ${n.id}`, n.name);
            say(at, n.x >= 0 && n.x <= 100 && n.y >= 0 && n.y <= f.h, `框 ${n.id} 在图外（${n.x}, ${n.y}）`);
            say(at, wide(n.name) <= (n.w ? n.w / 13 : 7), `框 ${n.id} 的名字「${n.name}」放不下，写短一点或给 w`);
        }
        for (const [a, b] of f.edges ?? []) say(at, has(a) && has(b), `连线 ${a}→${b} 的一头不存在`);
        f.steps.forEach((s, i) => {
            words(`${at} 第 ${i + 1} 步`, s.say);
            if (s.carry) long(at, `第 ${i + 1} 步带的话`, s.carry, 12);
            for (const id of [...(s.go ?? []), ...(s.on ?? []), ...Object.keys(s.set ?? {})]) say(at, has(id), `第 ${i + 1} 步提到的框 ${id} 不存在`);
            say(at, !s.go || s.go[0] !== s.go[1], `第 ${i + 1} 步从 ${s.go?.[0]} 走到它自己`);
        });
    },
};

const say = (at: string, ok: boolean, says: string) => void (ok || problems.push(`${at}：${says}`));
/** Not wrong, only not written yet: told, but nothing fails for it. */
const later = (at: string, ok: boolean, says: string) => void (ok || gaps.push(`${at}：${says}`));

function bins(at: string, names: string[], items: [string, number, string?][], few: number, many: number, most: number) {
    say(at, names.length >= 2 && names.length <= 4, `有 ${names.length} 类`);
    say(at, once(names), '两类同名');
    names.forEach(b => (words(`${at} 类名`, b), long(at, '类名', b, 12)));
    say(at, items.length >= few && items.length <= many, `有 ${items.length} 件（${few}–${many}）`);
    say(at, once(items.map(i => i[0])), '有重复的一件');
    names.forEach((b, i) => say(at, items.some(x => x[1] === i), `「${b}」一件也没有`));
    for (const [thing, bin] of items) {
        words(`${at} 一件`, thing);
        long(at, '一件', thing, most);
        say(at, Number.isInteger(bin) && bin >= 0 && bin < names.length, `「${thing}」归的类 ${bin} 不存在`);
    }
}

function why(at: string, w: Block[] | string) {
    say(at, w.length > 0, '没有讲解');
    for (const b of typeof w === 'string' ? [w] : w) block(`${at} 讲解`, b);
}

function figure(at: string, b: Exclude<Figure, string>) {
    const caption = Object.values(b).find((v): v is { caption: string } => typeof v === 'object' && !!v && 'caption' in v)?.caption;
    if (caption) words(`${at} 图注`, caption);
    if ('list' in b) b.list.forEach(([m, t]) => (words(`${at} 列表`, t), say(at, wide(m) <= 8, `列表的「${m}」太长`)));
    if ('code' in b) words(`${at} 代码`, b.code, { code: true });
    if ('codes' in b) b.codes.forEach(c => words(`${at} 代码`, c.code, { code: true }));
    if ('table' in b) {
        say(at, b.table.rows.length > 0 && b.table.rows.every(r => r.length === b.table.head.length), '表格有一行列数不对');
        say(at, once(b.table.head), '表头有重复');
        for (const c of [...b.table.head, ...b.table.rows.flat()]) if (typeof c === 'string' && c.trim()) words(`${at} 表格`, c);
        say(at, (b.table.mark ?? []).every(m => m >= 0 && m < b.table.rows.length), '表格要标的行不存在');
    }
    if ('gantt' in b)
        for (const l of b.gantt.lanes) {
            let t = 0;
            for (const [from, to] of [...l.bars].sort((x, y) => x[0] - y[0])) {
                say(at, from >= t && to > from && to <= b.gantt.end, `甘特图 ${l.name} 在 ${from}–${to} 有重叠或越界`);
                t = to;
            }
        }
    if ('disk' in b) say(at, b.disk.path.length > 1 && b.disk.path.every(p => p >= 0 && p <= b.disk.max), '磁头走出了磁盘');
    if ('frames' in b) {
        const { refs, frames, fault, swap } = b.frames;
        say(at, frames.length === refs.length && fault.length === refs.length && (!swap || swap.length === refs.length), '页框图长度不对');
        frames.forEach((f, i) => say(at, f.includes(refs[i]), `页框图第 ${i + 1} 步没有所访问的页`));
        // A page that was there doesn't fault, and one that wasn't does.
        refs.forEach((r, i) => say(at, fault[i] === !(i > 0 && frames[i - 1].includes(r)), `页框图第 ${i + 1} 步的缺页标错了`));
    }
    if ('bits' in b) say(at, b.bits.fields.length > 0, '位段图是空的');
}

function drawing(at: string, g: Drawing) {
    const ids = g.nodes.map(n => n.id);
    say(at, g.nodes.length > 1 && once(ids), '图里的框不够，或 id 重复');
    say(at, g.h >= 60 && g.h <= 400, `图高 ${g.h}`);
    for (const n of g.nodes) {
        if (n.name) words(`${at} 框 ${n.id}`, n.name);
        say(at, n.x >= 4 && n.x <= 96 && n.y >= 14 && n.y <= g.h - 14, `框 ${n.id} 出了图（${n.x}, ${n.y}）`);
        say(at, wide(n.name ?? n.id) * 14 <= (n.w ?? (n.round ? 40 : 56)), `框 ${n.id} 的名字放不下，写短一点或给 w`);
    }
    for (const [a, b, name] of g.edges) {
        say(at, ids.includes(a) && ids.includes(b) && a !== b, `连线 ${a}→${b} 的一头不存在`);
        if (name) long(at, '连线的字', name, 6);
    }
}

let chapter: ChapterData;
const labsShown = new Set<string>();

function block(at: string, b: Block, terms = false) {
    if (typeof b === 'string') {
        words(at, b, { terms });
        if (wide(b) > 230) problems.push(`${at}：这一段太长（${Math.ceil(wide(b))} 字），拆开：${b.slice(0, 20)}…`);
    } else if ('h' in b) words(`${at} 小标题`, b.h);
    else if ('points' in b) b.points.forEach(p => words(`${at} 要点`, p, { terms }));
    else if ('key' in b) words(`${at} 重点`, b.key, { terms });
    else if ('lab' in b) {
        labsShown.add(b.lab);
        say(at, chapter.labs.some(l => l.id === b.lab), `实验 ${b.lab} 在 labs.ts 里没有`);
    } else {
        const kind = (Object.keys(WAYS) as (keyof typeof WAYS)[]).find(k => k in b);
        if (kind) (WAYS[kind] as (at: string, q: unknown) => void)(`${at} ${kind}`, (b as Record<string, unknown>)[kind]);
        else if ('graph' in b) drawing(`${at} 图`, b.graph);
        else if (['list', 'code', 'codes', 'table', 'gantt', 'disk', 'frames', 'bits'].some(k => k in b)) figure(at, b as Exclude<Figure, string>);
        else problems.push(`${at}：不认识的内容 ${Object.keys(b)}`);
    }
}

const textOf = (b: Block): string => (typeof b === 'string' ? b : 'points' in b ? b.points.join('') : 'key' in b ? b.key : 'h' in b ? b.h : 'list' in b ? b.list.flat().join('') : '');

/** The way to a level's answer. What a step waits for mustn't be there before
 *  the reader has done anything, nor after the level or the step before; it must
 *  be there once they have done it, and still be there when the level is solved. */
function guide(at: string, steps: GuideStep[], before: Readonly<Record<string, string>>, answer: Readonly<Record<string, string>>, known: Set<string>) {
    say(at, steps.length >= 2 && steps.length <= 7, `有 ${steps.length} 步（2–7）`);
    say(at, once(steps.map(s => s.note)) && once(steps.map(s => s.say)), '有两步说的是同一件事');
    let laid: Readonly<Record<string, string>> = before;
    const holds = (s: GuideStep, d: Readonly<Record<string, string>>, when: string) => {
        try {
            return !!s.done!(d);
        } catch (e) {
            return void problems.push(`${at}：${when}判断不出是否做到：${e instanceof Error ? e.message : e}`);
        }
    };
    steps.forEach((s, i) => {
        const spot = `${at} 第 ${i + 1} 步`;
        const last = i === steps.length - 1;
        words(spot, s.say, { terms: true });
        long(spot, '这一步', s.say, 60);
        const terms = termsIn(s.say);
        say(spot, terms.length <= 2, `解释了 ${terms.length} 个名词（至多两个）`);
        for (const [name, means] of terms) {
            say(spot, !known.has(name), `「${name}」在这个实验中已经解释过`);
            known.add(name);
            long(spot, `「${name}」的解释`, means, 44);
            say(spot, /。$/.test(means), `「${name}」的解释应当是完整的句子，以句号结尾`);
        }
        words(`${spot} 结论`, s.note);
        long(spot, '结论', s.note, 20);
        say(spot, !/。$/.test(s.note), '结论末尾不写句号');
        if (s.help) (words(`${spot} 提示`, s.help), long(spot, '提示', s.help, 70));
        say(spot, last ? !s.pick && !s.run && !s.done : !!s.pick !== !!(s.run || s.done), last ? '最后一步就是这一关本身，没有别的条件' : '要么回答，要么在实验中做到');
        if (s.pick) {
            say(spot, s.pick.length >= 2 && s.pick.length <= 4 && once(s.pick.map(p => p[0])), `有 ${s.pick.length} 个选项，或者选项重复`);
            say(spot, s.pick.filter(p => p[1] === undefined).length === 1, '只有正确的选项不带说明');
            for (const [option, why] of s.pick) {
                words(`${spot} 选项`, option);
                long(spot, '选项', option, 14);
                if (why !== undefined) (words(`${spot} 「${option}」的说明`, why), long(spot, `「${option}」的说明`, why, 40));
            }
        }
        if (!s.done) return;
        // What lies there already may be the very thing to be tried: then it's the attempt that is waited for.
        if (!s.run) {
            say(spot, holds(s, {}, '读者尚未动手时，') === false, '读者尚未动手，这一步便已做到');
            say(spot, holds(s, laid, '前一步做到之后，') === false, '前一步做到以后，或者前一关的答案摆好以后，这一步便已做到');
        }
        say(spot, !!s.such, '没有写出做到这一步的例子（such）');
        laid = { ...laid, ...s.such };
        const t = performance.now();
        say(spot, holds(s, laid, '做到这一步之后，') === true, '例子（such）没有做到这一步');
        say(spot, holds(s, { ...before, ...answer }, '通过这一关之后，') === true, '通过这一关的答案没有做到这一步');
        const took = (performance.now() - t) / 2;
        say(spot, took < 60, `判断一次用去 ${took.toFixed(0)} 毫秒，读者每改动一处都要判断一次`);
    });
}

/* ── a chapter ── */

/** How a lab's file begins while it's only a place kept for it. */
const TO_COME = '/* to come */';

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KINDS = ['简答', '计算', '应用', '选择', '判断', '填空'];
const totals = { lessons: 0, parts: 0, asks: 0, labs: 0, exercises: 0, terms: 0, cards: 0 };

async function one(id: number) {
    const own = OUTLINE.find(c => c.id === id)!;
    const home = new URL(`src/learn/ch${id}/`, root);
    chapter = (await import(new URL('index.ts', home).href)).default;
    labsShown.clear();
    const { lessons, labs, exercises, rush } = chapter;
    const at = `第 ${id} 章`;

    /** In the outline, though it may not be written yet. */
    const planned = (n: number) => n >= 1 && n <= own.lessons.length;
    say(at, lessons.length <= own.lessons.length, `有 ${lessons.length} 节，大纲里只有 ${own.lessons.length} 节`);
    later(at, lessons.length >= own.lessons.length, `还有 ${own.lessons.length - lessons.length} 节课文没写`);
    const terms = new Map<string, string>();
    lessons.forEach((l, i) => {
        const here = `${id}.${i + 1}`;
        say(here, l.title === own.lessons[i], `节名是「${l.title}」，应为「${own.lessons[i]}」`);
        words(`${here} 简介`, l.about);
        long(here, '简介', l.about, 36);
        say(here, l.parts.length >= 4 && l.parts.length <= 14, `有 ${l.parts.length} 段（5–10 为宜）`);
        say(here, once(l.parts.map(p => p.id)), '两段的 id 一样');
        for (const n of l.related ?? []) say(here, QUESTIONS.some(q => q.n === n), `相关单选题 ${n} 不存在`);
        say(here, new Set(l.related).size === (l.related ?? []).length, '相关单选题有重复');
        for (const p of l.parts) {
            const spot = `${here} ${p.id}`;
            say(spot, ID.test(p.id), 'id 只能用小写字母、数字、连字符');
            words(`${spot} 标题`, p.title);
            long(spot, '标题', p.title, 20);
            say(spot, p.body.some(isPlay), '没有能动手的东西');
            const text = wide(p.body.map(textOf).join(''));
            say(spot, text <= 900, `文字太多（${Math.ceil(text)} 字）`);
            p.body.forEach(b => block(spot, b, true));
            totals.asks += p.body.filter(isPlay).length;
            for (const [, name, means] of p.body.map(textOf).join('\n').matchAll(/\[\[([^|\]]+)\|([^\]]+)\]\]/g)) {
                say(spot, wide(means) >= 8 && wide(means) <= 110, `术语「${name}」的解释 ${Math.ceil(wide(means))} 字（30–80 为宜）`);
                say(spot, !terms.has(name) || terms.get(name) === means, `术语「${name}」解释了两遍，说法不同`);
                terms.set(name, means);
            }
        }
        totals.parts += l.parts.length;
    });

    say(at, once(labs.map(l => l.id)), '两个实验的 id 一样');
    later(at, labs.length > 0, '还没有实验');
    const unbuilt = new Set<string>();
    const unsaid = new Set<string>();
    const unled = new Set<string>();
    for (const l of labs) {
        const spot = `${at}实验 ${l.id}`;
        say(spot, ID.test(l.id), 'id 只能用小写字母、数字、连字符');
        words(`${spot} 名字`, l.name);
        long(spot, '名字', l.name, 10);
        words(`${spot} 简介`, l.about);
        long(spot, '简介', l.about, 22);
        say(spot, planned(l.lesson), `属于第 ${l.lesson} 节，没有这一节`);
        say(spot, !!l.goals?.length && l.goals.length <= 4 && once(l.goals), '任务要有 1–4 个，不重复');
        for (const g of l.goals ?? []) (words(`${spot} 任务`, g), long(spot, '任务', g, 34));
        say(spot, labsShown.has(l.id) || l.lesson > lessons.length, '课文里没用到');
        const view = new URL(`labs/${l.id}.tsx`, home);
        const code = existsSync(view) ? readFileSync(view, 'utf8') : TO_COME;
        if (code.startsWith(TO_COME)) unbuilt.add(l.id);
        // Whoever can't read code puts it together from pieces, and those have to be called something.
        else say(spot, !code.includes('<CodePad') || code.includes('speech='), '代码没有写出积木的读法（CodePad 的 speech）');
        if (unbuilt.has(l.id)) continue;
        if (!existsSync(new URL(`labs/${l.id}.key.ts`, home))) unsaid.add(l.id);
        else {
            const keys = (await import(new URL(`labs/${l.id}.key.ts`, home).href)).default as Key[];
            say(spot, keys.length === l.goals?.length, `有 ${l.goals?.length} 关，答案却有 ${keys.length} 份`);
            keys.forEach((k, i) => {
                const place = `${spot} 第 ${i + 1} 关的答案`;
                say(place, !!k.lay && Object.values(k.lay).some(Boolean) && Object.values(k.lay).every(v => typeof v === 'string' && v.length <= 3000), '没有摆出任何内容，或者内容过长');
                say(place, k.why.length >= 2 && k.why.length <= 5 && once(k.why), '解析要有 2–5 段');
                k.why.forEach((w, j) => (words(`${place} 第 ${j + 1} 段`, w), long(place, `第 ${j + 1} 段`, w, 130)));
            });
            if (existsSync(new URL(`labs/${l.id}.guide.ts`, home))) {
                const levels = (await import(new URL(`labs/${l.id}.guide.ts`, home).href)).default as GuideStep[][];
                say(spot, levels.length === l.goals?.length, `有 ${l.goals?.length} 关，引导却有 ${levels.length} 份`);
                const known = new Set<string>();
                levels.forEach((steps, i) => guide(`${spot} 第 ${i + 1} 关的引导`, steps, Object.assign({}, ...keys.slice(0, i).map(k => k.lay)), keys[i]?.lay ?? {}, known));
            } else unled.add(l.id);
        }
    }
    later(at, !unbuilt.size, `还有 ${unbuilt.size} 个实验没做：${[...unbuilt].join('、')}`);
    later(at, !unsaid.size, `还有 ${unsaid.size} 个实验没有答案：${[...unsaid].join('、')}`);
    later(at, !unled.size, `还有 ${unled.size} 个实验没有引导：${[...unled].join('、')}`);
    for (const f of existsSync(new URL('labs', home)) ? readdirSync(new URL('labs', home)) : [])
        if (/^[a-z0-9-]+\.tsx$/.test(f)) say(at, labs.some(l => `${l.id}.tsx` === f), `labs/${f} 在 labs.ts 里没有`);

    later(at, exercises.length >= 15, `只有 ${exercises.length} 道习题`);
    exercises.forEach((x, i) => {
        const spot = `${id} 习题 ${i + 1}`;
        say(spot, KINDS.includes(x.kind), `题型 ${x.kind}`);
        words(`${spot} 考点`, x.topic);
        long(spot, '考点', x.topic, 14);
        say(spot, x.stem.length > 0 && x.ask.length > 0 && x.why.length > 0, '缺题干、问题或答案');
        x.stem.forEach(b => block(`${spot} 题干`, b));
        x.why.forEach(b => block(`${spot} 答案`, b));
        x.ask.forEach((a, k) => ask(`${spot} 第 ${k + 1} 问`, a));
        const lesson = lessons[x.at[0] - 1];
        say(spot, planned(x.at[0]), `出自第 ${x.at[0]} 节，没有这一节`);
        say(spot, !lesson || x.at[1] === undefined || lesson.parts.some(p => p.id === x.at[1]), `出自的段 ${x.at[1]} 不在 ${id}.${x.at[0]} 里`);
    });

    if (rush.items.length) quick(`${id} 快速分类`, rush);
    else later(at, false, '还没有快速分类');

    const checks = [new URL('check.ts', home), ...(existsSync(new URL('labs', home)) ? readdirSync(new URL('labs', home)).filter(f => f.endsWith('.check.ts')).map(f => new URL(`labs/${f}`, home)) : [])];
    let done = 0;
    for (const c of checks) {
        if (!existsSync(c)) continue;
        const name = c.href.slice(home.href.length);
        try {
            await (await import(c.href)).default((ok: boolean, says: string) => {
                done++;
                say(`${at} ${name}`, ok, says);
            });
        } catch (e) {
            problems.push(`${at} ${name}：跑不起来，${e instanceof Error ? e.message : e}`);
        }
    }

    totals.lessons += lessons.length;
    totals.labs += labs.length - unbuilt.size;
    totals.exercises += exercises.length;
    totals.terms += terms.size;
    totals.cards += rush.items.length;
    console.log(`${at}：${lessons.length} 节 ${lessons.reduce((n, l) => n + l.parts.length, 0)} 段，${labs.length - unbuilt.size} 个实验，${exercises.length} 道习题，${terms.size} 个术语，${rush.items.length} 张卡片，重算 ${done} 处`);
}

function ask(at: string, a: Ask) {
    if ('points' in a) {
        say(at, a.points.length >= 1 && a.points.length <= 9 && once(a.points), '要点要有 1–9 条，不重复');
        a.points.forEach(p => words(`${at} 要点`, p));
    } else block(at, a);
}

function quick(at: string, r: Rush) {
    words(`${at} 问题`, r.ask);
    bins(at, r.bins, r.items, 18, 48, 20);
    for (const [thing, , w] of r.items) words(`${at} 「${thing}」的理由`, w);
}

/* ── run ── */

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
    const asked = process.argv.slice(2).map(Number).filter(Boolean);
    // `2/fork-tree` is that lab's own check and nothing else.
    const labs = process.argv.slice(2).filter(a => a.includes('/'));
    const run = async (name: string, file: string) => {
        let done = 0;
        await (await import(new URL(`../src/learn/${file}.check.ts`, import.meta.url).href)).default((ok: boolean, says: string) => {
            done++;
            if (!ok) problems.push(`${name}：${says}`);
        });
        console.log(`${name}：重算 ${done} 处`);
    };
    for (const l of labs) await run(l, `ch${l.replace('/', '/labs/')}`);
    // What all the labs stand on: the editor's keys, and the small language.
    if (process.argv.includes('kit') || process.argv.length === 2) await Promise.all([run('零件', 'kit/kit'), run('语言', 'lang/lang'), run('积木', 'lang/pieces'), run('文件系统', 'lang/unix')]);
    for (const c of OUTLINE) if (asked.includes(c.id) || (!asked.length && !labs.length && !process.argv.includes('kit'))) await one(c.id);
    if (gaps.length) console.log(`还没写完：\n${gaps.map(g => `  ${g}`).join('\n')}`);
    if (problems.length) {
        console.error(`${problems.length} 处问题：`);
        for (const p of problems) console.error(`  ${p}`);
        process.exit(1);
    }
    if (totals.lessons) console.log(`学习模块没有问题：${totals.lessons} 节 ${totals.parts} 段，${totals.asks} 处互动，${totals.labs} 个实验，${totals.exercises} 道习题，${totals.terms} 个术语，${totals.cards} 张卡片`);
}
