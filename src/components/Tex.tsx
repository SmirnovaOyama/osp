import { Fragment, type ReactNode } from 'react';
import { readTex, said, type Tex as Tree } from '../lib/tex';

/* A formula (lib/tex.ts), set as LaTeX sets it: letters leaning, fractions on
   the axis of the signs, limits over and under a sum. Plain boxes, so it's the
   same in every browser. */

/** Sides as tall as what's between them, drawn in a box 10 by 100. */
const SIDES: Record<string, string> = {
    '(': 'M8.5 1C1 22 1 78 8.5 99',
    ')': 'M1.5 1C9 22 9 78 1.5 99',
    '[': 'M9 1H3V99H9',
    ']': 'M1 1H7V99H1',
    '⌈': 'M9 1H3V99',
    '⌉': 'M1 1H7V99',
    '⌊': 'M3 1V99H9',
    '⌋': 'M7 1V99H1',
    '⟨': 'M8 1L2 50L8 99',
    '⟩': 'M2 1L8 50L2 99',
    '|': 'M5 1V99',
    '√': 'M0 62L2.5 56L6 98L10 0.5',
    '{': 'M9 1C3.5 1 5.5 14 5.5 34C5.5 45 4.5 49 1 50C4.5 51 5.5 55 5.5 66C5.5 86 3.5 99 9 99',
    '}': 'M1 1C6.5 1 4.5 14 4.5 34C4.5 45 5.5 49 9 50C5.5 51 4.5 55 4.5 66C4.5 86 6.5 99 1 99',
};
const Side = ({ of }: { of: string }) =>
    of ? (
        <span className="tex-side">
            <svg viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true">
                <path d={SIDES[of]} vectorEffect="non-scaling-stroke" />
            </svg>
        </span>
    ) : null;

/** Taller than a line of letters. */
const tall = (t: Tree): boolean =>
    t.is === 'frac' || t.is === 'lines' || (t.is === 'big' && !!(t.up || t.down)) || (t.is === 'row' && t.of.some(tall)) || (t.is === 'script' && tall(t.base)) || ((t.is === 'fence' || t.is === 'root' || t.is === 'bar') && tall(t.of));

interface Style {
    /** On a line of its own, with room for limits. */
    block: boolean;
    /** Small, up or down beside something: signs stand close. */
    small?: boolean;
    /** At the top of the formula, where a line may break. */
    top?: boolean;
}

function draw(t: Tree, s: Style): ReactNode {
    const within = { ...s, top: false };
    const small = { ...within, small: true };
    switch (t.is) {
        case 'sym':
            return t.font === 'it' ? <i>{t.text}</i> : t.font === 'bf' ? <b>{t.text}</b> : t.font === 'text' ? <span className="tex-text">{t.text}</span> : t.text;
        case 'op':
            return <span className={`tex-${t.as}`}>{t.text}</span>;
        case 'gap':
            return <span style={{ marginInlineEnd: `${t.em}em` }} />;
        case 'row':
            return t.of.map((x, i) => {
                // A sign with nothing before it is part of the number after it.
                const before = t.of[i - 1];
                const lone = x.is === 'op' && x.as === 'bin' && (!before || (before.is === 'op' && before.as !== 'fn'));
                if (lone) return <Fragment key={i}>{x.text}</Fragment>;
                const sign = x.is === 'op' && (x.as === 'rel' || x.as === 'bin');
                return (
                    <Fragment key={i}>
                        {s.top && s.block && x.is === 'op' && x.as === 'rel' && i > 0 && <wbr />}
                        {/* One that opens the formula has only the words before it: their space is enough. */}
                        {s.top && i === 0 && sign ? <span className={`tex-${x.as} !ms-0`}>{x.text}</span> : draw(x, x.is === 'fence' ? s : within)}
                        {s.top && !s.block && (sign || (x.is === 'op' && x.as === 'punct')) && <wbr />}
                    </Fragment>
                );
            });
        case 'frac':
            return (
                <span className="tex-frac">
                    <span>{draw(t.up, within)}</span>
                    <span className="tex-rule" />
                    <span>{draw(t.down, within)}</span>
                </span>
            );
        case 'script':
            return (
                <span className="tex-script">
                    {draw(t.base, within)}
                    {t.up && t.down ? (
                        <span className="tex-both">
                            <span>{draw(t.up, small)}</span>
                            <span>{draw(t.down, small)}</span>
                        </span>
                    ) : t.up ? (
                        <span className="tex-up" data-tall={tall(t.base) || undefined}>
                            {draw(t.up, small)}
                        </span>
                    ) : (
                        <span className="tex-down">{draw(t.down!, small)}</span>
                    )}
                </span>
            );
        case 'big':
            return s.block && !s.small && (t.up || t.down) ? (
                <span className="tex-big tex-limits">
                    <span>{t.up && draw(t.up, small)}</span>
                    <span className="tex-sum">{t.text}</span>
                    <span>{t.down && draw(t.down, small)}</span>
                </span>
            ) : (
                <span className="tex-big">
                    <span className="tex-sum">{t.text}</span>
                    {(t.up || t.down) && (
                        <span className="tex-both">
                            <span>{t.up && draw(t.up, small)}</span>
                            <span>{t.down && draw(t.down, small)}</span>
                        </span>
                    )}
                </span>
            );
        case 'fence':
            if (!tall(t.of))
                return (
                    <>
                        {t.open}
                        {draw(t.of, t.of.is === 'row' ? s : within)}
                        {t.close}
                    </>
                );
            return (
                <span className="tex-fence">
                    <Side of={t.open} />
                    <span>{draw(t.of, within)}</span>
                    <Side of={t.close} />
                </span>
            );
        case 'root':
            return (
                <span className="tex-root">
                    <Side of="√" />
                    <span>{draw(t.of, within)}</span>
                </span>
            );
        case 'bar':
            return <span className="tex-bar">{draw(t.of, within)}</span>;
        case 'lines': {
            const wide = Math.max(...t.rows.map(r => r.length));
            const grid = (
                <span className="tex-lines" data-cases={t.cases || undefined} style={{ gridTemplateColumns: `repeat(${wide}, auto)` }}>
                    {t.rows.flatMap((r, i) => Array.from({ length: wide }, (_, k) => <span key={`${i}.${k}`}>{r[k] && draw(r[k], within)}</span>))}
                </span>
            );
            return t.cases ? (
                <span className="tex-fence">
                    <Side of="{" />
                    {grid}
                </span>
            ) : (
                grid
            );
        }
    }
}

/** In a line of words, or with `block` on a line of its own. */
export function Tex({ src, block = false }: { src: string; block?: boolean }) {
    let tree: Tree;
    try {
        tree = readTex(src);
    } catch {
        return <code>{src}</code>;
    }
    const drawn = (
        <span className="tex" role="math" aria-label={said(tree).replace(/\s+/g, ' ').trim()}>
            <span aria-hidden="true">{draw(tree, { block, top: true })}</span>
        </span>
    );
    return block ? <span className="tex-line">{drawn}</span> : drawn;
}
